from typing import Optional, List, Dict, Any
from datetime import datetime
from pydantic import BaseModel, Field

class ForecastRequest(BaseModel):
    dataset_id: str
    version: Optional[int] = None
    date_column: str
    target_column: str
    frequency: Optional[str] = None # Auto-detected if None: 'D', 'W', 'M'
    horizon: int = Field(default=14, ge=1, le=365)
    aggregation: str = Field(default="sum", pattern="^(sum|mean)$")

class ForecastPoint(BaseModel):
    date: str
    forecast: float
    lower_bound: Optional[float] = None
    upper_bound: Optional[float] = None

class ModelEvaluation(BaseModel):
    model_name: str
    mae: float
    rmse: float
    mape: Optional[float] = None
    is_best: bool = False

class ForecastResult(BaseModel):
    date_column: str
    target_column: str
    frequency: str
    history_points: List[Dict[str, Any]]
    forecast_points: List[ForecastPoint]
    model_evaluations: List[ModelEvaluation]
    best_model: str
    limitations: List[str]

class AnomalyRequest(BaseModel):
    dataset_id: str
    version: Optional[int] = None
    method: str = Field(default="isolation_forest", pattern="^(zscore|iqr|isolation_forest|lof)$")
    columns: Optional[List[str]] = None
    contamination: float = Field(default=0.05, ge=0.01, le=0.5)

class AnomalyResult(BaseModel):
    method: str
    total_records: int
    anomaly_count: int
    anomaly_percentage: float
    threshold_used: Dict[str, Any]
    flagged_records: List[Dict[str, Any]]
    summary: str
    disclaimer: str = "An anomaly score is an indicator, not proof of fraud or error."

class JobResponse(BaseModel):
    id: str
    job_type: str
    status: str # 'queued', 'running', 'succeeded', 'failed', 'cancelled'
    user_message: Optional[str] = None
    failure_category: Optional[str] = None
    result: Optional[Dict[str, Any]] = None
    metrics: Optional[Dict[str, Any]] = None
    created_at: datetime
    started_at: Optional[datetime] = None
    finished_at: Optional[datetime] = None
