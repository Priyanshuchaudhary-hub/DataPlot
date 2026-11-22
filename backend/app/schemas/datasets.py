from typing import Optional, List, Dict, Any
from datetime import datetime
from pydantic import BaseModel, Field

class DatasetResponse(BaseModel):
    id: str
    workspace_id: str
    name: str
    original_filename: str
    status: str
    error_message: Optional[str] = None
    created_at: datetime
    current_version: Optional[int] = 1
    row_count: Optional[int] = 0

    class Config:
        from_attributes = True

class DatasetVersionResponse(BaseModel):
    id: str
    dataset_id: str
    version: int
    parent_version_id: Optional[str] = None
    row_count: int
    created_at: datetime
    schema_json: Dict[str, Any]
    transform_json: Optional[Dict[str, Any]] = None

    class Config:
        from_attributes = True

class DatasetPreviewResponse(BaseModel):
    columns: List[str]
    rows: List[Dict[str, Any]]
    total_rows: int
    page: int
    page_size: int

class ColumnProfile(BaseModel):
    name: str
    dtype: str
    missing_count: int
    missing_pct: float
    unique_count: int
    is_unique: bool
    sample_values: List[Any]
    stats: Optional[Dict[str, Any]] = None
    histogram: Optional[Dict[str, Any]] = None
    top_values: Optional[Dict[str, int]] = None
    outlier_count: Optional[int] = 0

class DatasetProfileResponse(BaseModel):
    row_count: int
    column_count: int
    completeness_score: float
    duplicate_rows: int
    columns: List[ColumnProfile]
    correlations: Optional[Dict[str, Dict[str, float]]] = None
    recommendations: List[str] = []

class CleaningOperation(BaseModel):
    action: str = Field(..., pattern="^(fix_types|trim_whitespace|fill_nulls|drop_nulls|remove_duplicates|rename_column|parse_dates|cap_outliers)$")
    column: Optional[str] = None
    params: Optional[Dict[str, Any]] = None

class DataCleanRequest(BaseModel):
    mode: str = Field(..., pattern="^(preview|apply)$")
    operations: List[CleaningOperation]

class CleanPreviewResponse(BaseModel):
    rows_before: int
    rows_after: int
    changes_summary: Dict[str, Any]
    sample_before: List[Dict[str, Any]]
    sample_after: List[Dict[str, Any]]
