from typing import Optional, List, Dict, Any
from datetime import datetime
from pydantic import BaseModel, Field

class ChartCreateRequest(BaseModel):
    dashboard_id: Optional[str] = None
    dataset_id: str
    title: str = Field(..., min_length=1, max_length=200)
    chart_type: str = Field(..., pattern="^(bar|line|pie|scatter|histogram|table)$")
    config_json: Dict[str, Any]
    source_sql: Optional[str] = None

class ChartResponse(BaseModel):
    id: str
    dashboard_id: Optional[str] = None
    workspace_id: str
    dataset_id: str
    title: str
    chart_type: str
    config_json: Dict[str, Any]
    source_sql: Optional[str] = None
    created_at: datetime

    class Config:
        from_attributes = True

class DashboardCreateRequest(BaseModel):
    title: str = Field(..., min_length=1, max_length=200)
    layout_json: Optional[List[Dict[str, Any]]] = None

class DashboardUpdateRequest(BaseModel):
    title: Optional[str] = Field(None, min_length=1, max_length=200)
    layout_json: Optional[List[Dict[str, Any]]] = None

class DashboardResponse(BaseModel):
    id: str
    workspace_id: str
    user_id: Optional[str] = None
    title: str
    layout_json: Optional[List[Dict[str, Any]]] = []
    charts: Optional[List[ChartResponse]] = []
    created_at: datetime

    class Config:
        from_attributes = True
