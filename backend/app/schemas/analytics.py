from typing import Optional, List, Dict, Any
from datetime import datetime
from pydantic import BaseModel, Field

class AskQuestionRequest(BaseModel):
    dataset_id: str
    version: Optional[int] = None
    question: str = Field(..., min_length=2, max_length=1000)

class CustomQueryRequest(BaseModel):
    dataset_id: str
    version: Optional[int] = None
    sql: str = Field(..., min_length=5, max_length=5000)

class ChartSpec(BaseModel):
    type: str = Field(..., pattern="^(bar|line|pie|scatter|histogram|table)$")
    x: Optional[str] = None
    y: Optional[str] = None
    series: Optional[str] = None
    title: str
    layout: Optional[Dict[str, Any]] = None

class QueryResponse(BaseModel):
    question: Optional[str] = None
    dataset_id: str
    dataset_version: int
    sql: str
    columns: List[str]
    rows: List[Dict[str, Any]]
    row_count: int
    truncated: bool
    chart_spec: Optional[ChartSpec] = None
    explanation: Optional[str] = None
    execution_ms: int
    warnings: List[str] = []
    status: str = Field(..., pattern="^(success|unsupported|ambiguous|rejected|error)$")

class QueryHistoryItem(BaseModel):
    id: str
    dataset_id: str
    dataset_version_id: Optional[str] = None
    question: str
    generated_sql: Optional[str] = None
    status: str
    rejection_code: Optional[str] = None
    row_count: Optional[int] = None
    execution_ms: Optional[int] = None
    created_at: datetime

    class Config:
        from_attributes = True

class SuggestionResponse(BaseModel):
    suggestions: List[str]
