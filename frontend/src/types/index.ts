export interface User {
  id: string;
  name: string;
  email: string;
  is_active: boolean;
  email_verified?: boolean;
  avatar_url?: string | null;
  providers?: string[];
  created_at: string;
}

export interface Workspace {
  id: string;
  name: string;
  owner_id: string;
  role: "owner" | "admin" | "analyst" | "viewer";
  retention_days: number;
  created_at: string;
  member_count?: number;
}

export interface WorkspaceMember {
  id: string;
  user_id: string;
  name: string;
  email: string;
  role: "owner" | "admin" | "analyst" | "viewer";
}

export interface Dataset {
  id: string;
  workspace_id: string;
  name: string;
  original_filename: string;
  status: "uploaded" | "processing" | "ready" | "failed" | "deleted";
  error_message?: string;
  created_at: string;
  current_version: number;
  row_count: number;
}

export interface DatasetVersion {
  id: string;
  dataset_id: string;
  version_number: number;
  version?: number;
  row_count: number;
  column_count: number;
  status: "uploaded" | "processing" | "ready" | "failed";
  profile_json?: DatasetProfile;
  schema_json?: Record<string, string>;
  created_at: string;
}

export interface ColumnProfile {
  name: string;
  dtype: string;
  missing_count: number;
  missing_pct: number;
  unique_count: number;
  is_unique: boolean;
  sample_values: any[];
  stats?: Record<string, any>;
  histogram?: Record<string, any>;
  top_values?: Record<string, number>;
  outlier_count?: number;
}

export interface DatasetProfile {
  row_count: number;
  column_count: number;
  completeness_score: number;
  duplicate_rows: number;
  columns: ColumnProfile[];
  correlations?: Record<string, Record<string, number>>;
  recommendations: string[];
}

export interface ChartSpec {
  type: "bar" | "line" | "pie" | "scatter" | "histogram" | "table";
  x?: string;
  y?: string;
  series?: string;
  title: string;
  layout?: Record<string, any>;
}

export interface QueryResult {
  question?: string;
  dataset_id: string;
  dataset_version: number;
  sql: string;
  columns: string[];
  rows: Record<string, any>[];
  row_count: number;
  truncated: boolean;
  chart_spec?: ChartSpec;
  explanation?: string;
  execution_ms: number;
  warnings: string[];
  status: "success" | "unsupported" | "ambiguous" | "rejected" | "error";
}

export interface QueryHistoryItem {
  id: string;
  dataset_id: string;
  question: string;
  generated_sql?: string;
  status: string;
  rejection_code?: string;
  row_count?: number;
  execution_ms?: number;
  created_at: string;
}

export interface ForecastPoint {
  date: string;
  forecast: number;
  lower_bound?: number;
  upper_bound?: number;
}

export interface ModelEvaluation {
  model_name: string;
  mae: number;
  rmse: number;
  mape?: number;
  is_best: boolean;
}

export interface ForecastResult {
  date_column: string;
  target_column: string;
  frequency: string;
  history_points: Record<string, any>[];
  forecast_points: ForecastPoint[];
  model_evaluations: ModelEvaluation[];
  best_model: string;
  limitations: string[];
}

export interface AnomalyResult {
  method: string;
  total_records: number;
  anomaly_count: number;
  anomaly_percentage: number;
  threshold_used: Record<string, any>;
  flagged_records: Record<string, any>[];
  summary: string;
  disclaimer: string;
}

export interface Job {
  id: string;
  job_type: string;
  status: "queued" | "running" | "succeeded" | "failed" | "cancelled";
  user_message?: string;
  failure_category?: string;
  result?: any;
  metrics?: any;
  created_at: string;
  started_at?: string;
  finished_at?: string;
}

export interface SavedChart {
  id: string;
  dashboard_id?: string;
  workspace_id: string;
  dataset_id: string;
  title: string;
  chart_type: string;
  config_json: any;
  source_sql?: string;
  created_at: string;
}

export interface Dashboard {
  id: string;
  workspace_id: string;
  title: string;
  layout_json?: any[];
  charts?: SavedChart[];
  created_at: string;
}

export interface Report {
  id: string;
  workspace_id: string;
  dataset_id: string;
  title: string;
  status: "generating" | "ready" | "failed";
  created_at: string;
  expires_at?: string;
  download_url?: string;
}
