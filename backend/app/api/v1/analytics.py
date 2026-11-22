from typing import List, Optional
from fastapi import APIRouter, Depends, Query
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, desc
import pandas as pd
from app.core.database import get_db
from app.core.deps import get_current_user, require_workspace_role
from app.core.errors import NotFoundError, ValidationError, AppError
from app.data_engine.duckdb_runner import DuckDBRunner
from app.ai.sql_validator import validate_and_sanitize_sql
from app.ai.llm_provider import get_llm_provider
from app.ai.chart_recommender import recommend_chart
from app.models.models import User, Dataset, DatasetVersion, QueryHistory, WorkspaceMember, AuditLog, UsageEvent
from app.schemas.common import ApiResponse
from app.schemas.analytics import (
    AskQuestionRequest, CustomQueryRequest, QueryResponse, QueryHistoryItem, SuggestionResponse
)

router = APIRouter(prefix="/analytics", tags=["analytics"])

@router.get("/suggestions", response_model=ApiResponse[SuggestionResponse])
async def get_suggestions(
    dataset_id: str,
    db: AsyncSession = Depends(get_db),
    membership: WorkspaceMember = Depends(require_workspace_role("viewer"))
):
    d = (await db.execute(select(Dataset).where(Dataset.id == dataset_id, Dataset.workspace_id == membership.workspace_id, Dataset.status != "deleted"))).scalar_one_or_none()
    if not d:
        raise NotFoundError("Dataset")

    v = (await db.execute(select(DatasetVersion).where(DatasetVersion.dataset_id == dataset_id).order_by(desc(DatasetVersion.version)).limit(1))).scalar_one_or_none()
    if not v:
        raise NotFoundError("Dataset version")

    columns = v.schema_json.get("columns", [])
    suggestions = [
        "What is the total revenue and overall order volume?",
        "Show revenue breakdown by product category sorted descending.",
        "Which geographic regions generate the highest sales?",
        "What are the top 5 highest spending customers?",
        "Show the daily revenue trend over time."
    ]
    return ApiResponse(data=SuggestionResponse(suggestions=suggestions))

@router.post("/ask", response_model=ApiResponse[QueryResponse])
async def ask_question(
    req: AskQuestionRequest,
    current_user: User = Depends(get_current_user),
    membership: WorkspaceMember = Depends(require_workspace_role("viewer")),
    db: AsyncSession = Depends(get_db)
):
    d = (await db.execute(select(Dataset).where(Dataset.id == req.dataset_id, Dataset.workspace_id == membership.workspace_id, Dataset.status != "deleted"))).scalar_one_or_none()
    if not d:
        raise NotFoundError("Dataset")

    v_stmt = select(DatasetVersion).where(DatasetVersion.dataset_id == req.dataset_id)
    if req.version:
        v_stmt = v_stmt.where(DatasetVersion.version == req.version)
    else:
        v_stmt = v_stmt.order_by(desc(DatasetVersion.version))

    v = (await db.execute(v_stmt.limit(1))).scalar_one_or_none()
    if not v:
        raise NotFoundError("Dataset version")

    allowed_columns = set(v.schema_json.get("columns", []))
    schema_context = f"Table 'data' with columns: {', '.join(allowed_columns)}"

    llm = get_llm_provider()
    generation = llm.generate_sql(schema_context, req.question)

    # Handle unanswerable refusals gracefully
    if generation.get("unanswerable"):
        qh = QueryHistory(
            workspace_id=membership.workspace_id,
            dataset_id=req.dataset_id,
            dataset_version_id=v.id,
            user_id=current_user.id,
            question=req.question,
            status="unsupported",
            rejection_code="UNANSWERABLE_FROM_DATASET"
        )
        db.add(qh)
        await db.commit()

        return ApiResponse(
            data=QueryResponse(
                question=req.question,
                dataset_id=req.dataset_id,
                dataset_version=v.version,
                sql="",
                columns=[],
                rows=[],
                row_count=0,
                truncated=False,
                explanation=generation.get("reason", "This question cannot be answered from the dataset."),
                execution_ms=0,
                warnings=[generation.get("reason", "Question unsupported by available schema")],
                status="unsupported"
            )
        )

    raw_sql = generation.get("sql", "")

    # SQLGlot AST validation
    sanitized_sql, rej_code, rej_msg = validate_and_sanitize_sql(raw_sql, allowed_columns)

    if rej_code:
        # Record rejected attempt in audit and history
        qh = QueryHistory(
            workspace_id=membership.workspace_id,
            dataset_id=req.dataset_id,
            dataset_version_id=v.id,
            user_id=current_user.id,
            question=req.question,
            generated_sql=raw_sql,
            status="rejected",
            rejection_code=rej_code
        )
        db.add(qh)
        await db.commit()

        return ApiResponse(
            data=QueryResponse(
                question=req.question,
                dataset_id=req.dataset_id,
                dataset_version=v.version,
                sql=raw_sql,
                columns=[],
                rows=[],
                row_count=0,
                truncated=False,
                explanation=rej_msg,
                execution_ms=0,
                warnings=[f"Safety rejection: {rej_code} - {rej_msg}"],
                status="rejected"
            )
        )

    # Execute inside hardened DuckDB sandbox
    columns, rows, total_count, truncated, execution_ms = DuckDBRunner.execute_query(
        parquet_path=v.parquet_path,
        sql=sanitized_sql
    )

    chart = recommend_chart(columns, rows, req.question)
    explanation = llm.explain_results(req.question, sanitized_sql, rows[:5])

    # Record successful query
    qh = QueryHistory(
        workspace_id=membership.workspace_id,
        dataset_id=req.dataset_id,
        dataset_version_id=v.id,
        user_id=current_user.id,
        question=req.question,
        generated_sql=sanitized_sql,
        status="success",
        row_count=total_count,
        execution_ms=execution_ms
    )
    usage = UsageEvent(
        workspace_id=membership.workspace_id,
        user_id=current_user.id,
        event_type="query",
        quantity=1
    )
    db.add(qh)
    db.add(usage)
    await db.commit()

    return ApiResponse(
        data=QueryResponse(
            question=req.question,
            dataset_id=req.dataset_id,
            dataset_version=v.version,
            sql=sanitized_sql,
            columns=columns,
            rows=rows,
            row_count=total_count,
            truncated=truncated,
            chart_spec=chart,
            explanation=explanation,
            execution_ms=execution_ms,
            warnings=["Results truncated to 1,000 rows"] if truncated else [],
            status="success"
        )
    )

@router.post("/query", response_model=ApiResponse[QueryResponse])
async def execute_custom_query(
    req: CustomQueryRequest,
    current_user: User = Depends(get_current_user),
    membership: WorkspaceMember = Depends(require_workspace_role("analyst")),
    db: AsyncSession = Depends(get_db)
):
    d = (await db.execute(select(Dataset).where(Dataset.id == req.dataset_id, Dataset.workspace_id == membership.workspace_id, Dataset.status != "deleted"))).scalar_one_or_none()
    if not d:
        raise NotFoundError("Dataset")

    v_stmt = select(DatasetVersion).where(DatasetVersion.dataset_id == req.dataset_id)
    if req.version:
        v_stmt = v_stmt.where(DatasetVersion.version == req.version)
    else:
        v_stmt = v_stmt.order_by(desc(DatasetVersion.version))

    v = (await db.execute(v_stmt.limit(1))).scalar_one_or_none()
    if not v:
        raise NotFoundError("Dataset version")

    allowed_columns = set(v.schema_json.get("columns", []))
    sanitized_sql, rej_code, rej_msg = validate_and_sanitize_sql(req.sql, allowed_columns)

    if rej_code:
        raise ValidationError(f"SQL Validation Error ({rej_code}): {rej_msg}")

    columns, rows, total_count, truncated, execution_ms = DuckDBRunner.execute_query(
        parquet_path=v.parquet_path,
        sql=sanitized_sql
    )

    chart = recommend_chart(columns, rows)

    qh = QueryHistory(
        workspace_id=membership.workspace_id,
        dataset_id=req.dataset_id,
        dataset_version_id=v.id,
        user_id=current_user.id,
        question="Custom SQL Query",
        generated_sql=sanitized_sql,
        status="success",
        row_count=total_count,
        execution_ms=execution_ms
    )
    db.add(qh)
    await db.commit()

    return ApiResponse(
        data=QueryResponse(
            question="Custom SQL Query",
            dataset_id=req.dataset_id,
            dataset_version=v.version,
            sql=sanitized_sql,
            columns=columns,
            rows=rows,
            row_count=total_count,
            truncated=truncated,
            chart_spec=chart,
            explanation=f"Custom query executed in {execution_ms}ms.",
            execution_ms=execution_ms,
            warnings=["Results truncated to 1,000 rows"] if truncated else [],
            status="success"
        )
    )

@router.get("/history", response_model=ApiResponse[List[QueryHistoryItem]])
async def get_query_history(
    dataset_id: Optional[str] = Query(None),
    db: AsyncSession = Depends(get_db),
    membership: WorkspaceMember = Depends(require_workspace_role("viewer"))
):
    stmt = select(QueryHistory).where(QueryHistory.workspace_id == membership.workspace_id)
    if dataset_id:
        stmt = stmt.where(QueryHistory.dataset_id == dataset_id)
    stmt = stmt.order_by(desc(QueryHistory.created_at)).limit(50)

    rows = (await db.execute(stmt)).scalars().all()
    return ApiResponse(data=[QueryHistoryItem.model_validate(r) for r in rows])
