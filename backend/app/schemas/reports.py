from typing import Optional, List, Dict, Any
from datetime import datetime
from pydantic import BaseModel, Field

class ReportGenerateRequest(BaseModel):
    dataset_id: str
    title: str = Field(..., min_length=1, max_length=255)
    include_summary: bool = True
    include_quality: bool = True
    chart_ids: Optional[List[str]] = []
    query_history_ids: Optional[List[str]] = []
    include_forecast: bool = False
    include_anomalies: bool = False

class ReportResponse(BaseModel):
    id: str
    workspace_id: str
    dataset_id: str
    title: str
    status: str # 'generating', 'ready', 'failed'
    file_path: Optional[str] = None
    created_at: datetime
    expires_at: Optional[datetime] = None
    download_url: Optional[str] = None

    class Config:
        from_attributes = True
