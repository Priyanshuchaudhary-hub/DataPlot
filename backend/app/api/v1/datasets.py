import os
import uuid
import pandas as pd
from typing import List, Optional
from fastapi import APIRouter, Depends, UploadFile, File, Form, Query, status
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, desc
from app.core.database import get_db
from app.core.deps import get_current_user, require_workspace_role
from app.core.errors import NotFoundError, ValidationError
from app.data_engine.storage import get_storage
from app.data_engine.parquet_io import dataframe_to_parquet_bytes, read_dataframe_from_parquet
from app.data_engine.ingestion import validate_and_parse_file
from app.data_engine.profiling import profile_dataframe
from app.data_engine.cleaning import preview_cleaning, apply_cleaning_operations
from app.models.models import User, Dataset, DatasetVersion, WorkspaceMember, AuditLog, UsageEvent
from app.schemas.common import ApiResponse
from app.schemas.datasets import (
    DatasetResponse, DatasetVersionResponse, DatasetPreviewResponse,
    DatasetProfileResponse, DataCleanRequest, CleanPreviewResponse
)

router = APIRouter(prefix="/datasets", tags=["datasets"])

@router.post("/upload", response_model=ApiResponse[DatasetResponse], status_code=status.HTTP_201_CREATED)
async def upload_dataset(
    file: UploadFile = File(...),
    sheet_name: Optional[str] = Form(None),
    current_user: User = Depends(get_current_user),
    membership: WorkspaceMember = Depends(require_workspace_role("analyst")),
    db: AsyncSession = Depends(get_db)
):
    raw_bytes = await file.read()
    if not raw_bytes:
        raise ValidationError("Uploaded file is empty.")

    # Ingestion validation: magic bytes, zip-bomb checks, snake_case normalization
    df, schema_json = validate_and_parse_file(file.filename, raw_bytes, sheet_name=sheet_name)

    storage = get_storage()
    dataset_id = str(uuid.uuid4())
    version_id = str(uuid.uuid4())

    # 1. Save original raw file untouched
    raw_storage_key = f"workspaces/{membership.workspace_id}/raw/{dataset_id}_{file.filename}"
    storage.save(raw_storage_key, raw_bytes)

    # 2. Save immutable v1 Parquet artifact
    parquet_storage_key = f"workspaces/{membership.workspace_id}/parquet/{dataset_id}_v1.parquet"
    parquet_bytes = dataframe_to_parquet_bytes(df)
    storage.save(parquet_storage_key, parquet_bytes)

    # 3. Compute statistical profile
    profile = profile_dataframe(df)

    dataset_name = os.path.splitext(file.filename)[0].replace("_", " ").title()

    new_dataset = Dataset(
        id=dataset_id,
        workspace_id=membership.workspace_id,
        uploaded_by=current_user.id,
        name=dataset_name,
        original_filename=file.filename,
        storage_path=raw_storage_key,
        status="ready"
    )
    db.add(new_dataset)
    await db.flush()

    new_version = DatasetVersion(
        id=version_id,
        dataset_id=new_dataset.id,
        version=1,
        parent_version_id=None,
        parquet_path=storage.get_local_path(parquet_storage_key),
        schema_json=schema_json,
        profile_json=profile.model_dump(),
        row_count=len(df),
        transform_json={"action": "initial_upload"},
        created_by=current_user.id
    )
    db.add(new_version)

    # Audit & Usage
    audit = AuditLog(
        workspace_id=membership.workspace_id,
        user_id=current_user.id,
        action="upload",
        resource_type="dataset",
        resource_id=new_dataset.id,
        metadata_json={"filename": file.filename, "rows": len(df)}
    )
    usage = UsageEvent(
        workspace_id=membership.workspace_id,
        user_id=current_user.id,
        event_type="upload",
        quantity=1
    )
    db.add(audit)
    db.add(usage)
    await db.commit()
    await db.refresh(new_dataset)

    return ApiResponse(
        data=DatasetResponse(
            id=new_dataset.id,
            workspace_id=new_dataset.workspace_id,
            name=new_dataset.name,
            original_filename=new_dataset.original_filename,
            status=new_dataset.status,
            created_at=new_dataset.created_at,
            current_version=1,
            row_count=len(df)
        )
    )

@router.get("", response_model=ApiResponse[List[DatasetResponse]])
async def list_datasets(
    db: AsyncSession = Depends(get_db),
    membership: WorkspaceMember = Depends(require_workspace_role("viewer"))
):
    stmt = (
        select(Dataset)
        .where(Dataset.workspace_id == membership.workspace_id, Dataset.status != "deleted")
        .order_by(desc(Dataset.created_at))
    )
    datasets = (await db.execute(stmt)).scalars().all()

    result = []
    for d in datasets:
        v_stmt = (
            select(DatasetVersion)
            .where(DatasetVersion.dataset_id == d.id)
            .order_by(desc(DatasetVersion.version))
            .limit(1)
        )
        latest_v = (await db.execute(v_stmt)).scalar_one_or_none()
        result.append(
            DatasetResponse(
                id=d.id,
                workspace_id=d.workspace_id,
                name=d.name,
                original_filename=d.original_filename,
                status=d.status,
                error_message=d.error_message,
                created_at=d.created_at,
                current_version=latest_v.version if latest_v else 1,
                row_count=latest_v.row_count if latest_v else 0
            )
        )
    return ApiResponse(data=result)

@router.get("/{id}", response_model=ApiResponse[DatasetResponse])
async def get_dataset(
    id: str,
    db: AsyncSession = Depends(get_db),
    membership: WorkspaceMember = Depends(require_workspace_role("viewer"))
):
    d = (await db.execute(select(Dataset).where(Dataset.id == id, Dataset.workspace_id == membership.workspace_id, Dataset.status != "deleted"))).scalar_one_or_none()
    if not d:
        raise NotFoundError("Dataset")

    v_stmt = select(DatasetVersion).where(DatasetVersion.dataset_id == d.id).order_by(desc(DatasetVersion.version)).limit(1)
    latest_v = (await db.execute(v_stmt)).scalar_one_or_none()

    return ApiResponse(
        data=DatasetResponse(
            id=d.id,
            workspace_id=d.workspace_id,
            name=d.name,
            original_filename=d.original_filename,
            status=d.status,
            error_message=d.error_message,
            created_at=d.created_at,
            current_version=latest_v.version if latest_v else 1,
            row_count=latest_v.row_count if latest_v else 0
        )
    )

@router.delete("/{id}", response_model=ApiResponse[dict])
async def delete_dataset(
    id: str,
    db: AsyncSession = Depends(get_db),
    membership: WorkspaceMember = Depends(require_workspace_role("analyst"))
):
    d = (await db.execute(select(Dataset).where(Dataset.id == id, Dataset.workspace_id == membership.workspace_id))).scalar_one_or_none()
    if not d:
        raise NotFoundError("Dataset")

    d.status = "deleted"
    audit = AuditLog(
        workspace_id=membership.workspace_id,
        user_id=membership.user_id,
        action="delete_dataset",
        resource_type="dataset",
        resource_id=id
    )
    db.add(audit)
    await db.commit()

    return ApiResponse(data={"message": "Dataset deleted successfully"})

@router.get("/{id}/preview", response_model=ApiResponse[DatasetPreviewResponse])
async def preview_dataset(
    id: str,
    version: Optional[int] = Query(None),
    page: int = Query(1, ge=1),
    page_size: int = Query(25, ge=1, le=100),
    db: AsyncSession = Depends(get_db),
    membership: WorkspaceMember = Depends(require_workspace_role("viewer"))
):
    d = (await db.execute(select(Dataset).where(Dataset.id == id, Dataset.workspace_id == membership.workspace_id, Dataset.status != "deleted"))).scalar_one_or_none()
    if not d:
        raise NotFoundError("Dataset")

    v_query = select(DatasetVersion).where(DatasetVersion.dataset_id == id)
    if version:
        v_query = v_query.where(DatasetVersion.version == version)
    else:
        v_query = v_query.order_by(desc(DatasetVersion.version))

    v = (await db.execute(v_query.limit(1))).scalar_one_or_none()
    if not v:
        raise NotFoundError("Dataset version")

    # Read Parquet artifact
    df = read_dataframe_from_parquet(v.parquet_path)
    total_rows = len(df)
    start_idx = (page - 1) * page_size
    end_idx = start_idx + page_size

    slice_df = df.iloc[start_idx:end_idx].fillna("")
    rows = slice_df.to_dict(orient="records")

    return ApiResponse(
        data=DatasetPreviewResponse(
            columns=list(df.columns),
            rows=rows,
            total_rows=total_rows,
            page=page,
            page_size=page_size
        )
    )

@router.get("/{id}/profile", response_model=ApiResponse[DatasetProfileResponse])
async def get_dataset_profile(
    id: str,
    version: Optional[int] = Query(None),
    db: AsyncSession = Depends(get_db),
    membership: WorkspaceMember = Depends(require_workspace_role("viewer"))
):
    d = (await db.execute(select(Dataset).where(Dataset.id == id, Dataset.workspace_id == membership.workspace_id, Dataset.status != "deleted"))).scalar_one_or_none()
    if not d:
        raise NotFoundError("Dataset")

    v_query = select(DatasetVersion).where(DatasetVersion.dataset_id == id)
    if version:
        v_query = v_query.where(DatasetVersion.version == version)
    else:
        v_query = v_query.order_by(desc(DatasetVersion.version))

    v = (await db.execute(v_query.limit(1))).scalar_one_or_none()
    if not v or not v.profile_json:
        raise NotFoundError("Dataset profile")

    return ApiResponse(data=DatasetProfileResponse.model_validate(v.profile_json))

@router.get("/{id}/versions", response_model=ApiResponse[List[DatasetVersionResponse]])
async def list_versions(
    id: str,
    db: AsyncSession = Depends(get_db),
    membership: WorkspaceMember = Depends(require_workspace_role("viewer"))
):
    d = (await db.execute(select(Dataset).where(Dataset.id == id, Dataset.workspace_id == membership.workspace_id, Dataset.status != "deleted"))).scalar_one_or_none()
    if not d:
        raise NotFoundError("Dataset")

    stmt = select(DatasetVersion).where(DatasetVersion.dataset_id == id).order_by(desc(DatasetVersion.version))
    versions = (await db.execute(stmt)).scalars().all()

    return ApiResponse(data=[DatasetVersionResponse.model_validate(v) for v in versions])

@router.post("/{id}/clean")
async def clean_dataset(
    id: str,
    req: DataCleanRequest,
    current_user: User = Depends(get_current_user),
    membership: WorkspaceMember = Depends(require_workspace_role("analyst")),
    db: AsyncSession = Depends(get_db)
):
    d = (await db.execute(select(Dataset).where(Dataset.id == id, Dataset.workspace_id == membership.workspace_id, Dataset.status != "deleted"))).scalar_one_or_none()
    if not d:
        raise NotFoundError("Dataset")

    latest_v = (await db.execute(select(DatasetVersion).where(DatasetVersion.dataset_id == id).order_by(desc(DatasetVersion.version)).limit(1))).scalar_one_or_none()
    if not latest_v:
        raise NotFoundError("Dataset version")

    df = read_dataframe_from_parquet(latest_v.parquet_path)

    if req.mode == "preview":
        preview = preview_cleaning(df, req.operations)
        return ApiResponse(data=preview)

    # Mode == apply: create new immutable version
    cleaned_df, summary = apply_cleaning_operations(df, req.operations)
    new_version_num = latest_v.version + 1
    new_version_id = str(uuid.uuid4())

    storage = get_storage()
    parquet_storage_key = f"workspaces/{membership.workspace_id}/parquet/{id}_v{new_version_num}.parquet"
    parquet_bytes = dataframe_to_parquet_bytes(cleaned_df)
    storage.save(parquet_storage_key, parquet_bytes)

    new_profile = profile_dataframe(cleaned_df)

    schema_json = {
        "columns": list(cleaned_df.columns),
        "dtypes": {col: str(cleaned_df[col].dtype) for col in cleaned_df.columns}
    }

    new_version = DatasetVersion(
        id=new_version_id,
        dataset_id=id,
        version=new_version_num,
        parent_version_id=latest_v.id,
        parquet_path=storage.get_local_path(parquet_storage_key),
        schema_json=schema_json,
        profile_json=new_profile.model_dump(),
        row_count=len(cleaned_df),
        transform_json={"operations": [op.model_dump() for op in req.operations], "summary": summary},
        created_by=current_user.id
    )
    db.add(new_version)

    audit = AuditLog(
        workspace_id=membership.workspace_id,
        user_id=current_user.id,
        action="clean_commit",
        resource_type="dataset_version",
        resource_id=new_version_id,
        metadata_json=summary
    )
    db.add(audit)
    await db.commit()

    return ApiResponse(
        data=DatasetVersionResponse.model_validate(new_version)
    )
