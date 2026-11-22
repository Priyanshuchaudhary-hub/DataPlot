# DataPilot AI — Entity Relationship Diagram (ERD)

```mermaid
erDiagram
    users ||--o{ refresh_tokens : has
    users ||--o{ workspace_members : belongs_to
    workspaces ||--o{ workspace_members : includes
    workspaces ||--o{ datasets : contains
    datasets ||--o{ dataset_versions : has
    workspaces ||--o{ query_history : logs
    workspaces ||--o{ jobs : executes
    workspaces ||--o{ dashboards : organizes
    dashboards ||--o{ charts : displays
    workspaces ||--o{ reports : generates
    workspaces ||--o{ audit_logs : records
    workspaces ||--o{ usage_events : tracks

    users {
        uuid id PK
        string name
        string email UK
        string password_hash
        boolean is_active
        timestamptz created_at
    }

    refresh_tokens {
        uuid id PK
        uuid user_id FK
        string token_hash
        timestamptz expires_at
        timestamptz revoked_at
        timestamptz created_at
    }

    workspaces {
        uuid id PK
        string name
        uuid owner_id FK
        integer retention_days
        timestamptz created_at
    }

    workspace_members {
        uuid id PK
        uuid workspace_id FK
        uuid user_id FK
        string role
    }

    datasets {
        uuid id PK
        uuid workspace_id FK
        uuid uploaded_by FK
        string name
        string original_filename
        string storage_path
        string status
        text error_message
        timestamptz created_at
    }

    dataset_versions {
        uuid id PK
        uuid dataset_id FK
        integer version
        uuid parent_version_id FK
        string parquet_path
        jsonb schema_json
        jsonb profile_json
        integer row_count
        jsonb transform_json
        uuid created_by FK
        timestamptz created_at
    }

    query_history {
        uuid id PK
        uuid workspace_id FK
        uuid dataset_id FK
        uuid dataset_version_id FK
        uuid user_id FK
        text question
        text generated_sql
        string status
        string rejection_code
        integer row_count
        integer execution_ms
        timestamptz created_at
    }

    jobs {
        uuid id PK
        uuid workspace_id FK
        uuid dataset_id FK
        uuid user_id FK
        string job_type
        string job_key UK
        string status
        jsonb parameters_json
        jsonb result_json
        jsonb metrics_json
        string failure_category
        text user_message
        timestamptz started_at
        timestamptz finished_at
        timestamptz created_at
    }

    dashboards {
        uuid id PK
        uuid workspace_id FK
        uuid user_id FK
        string title
        jsonb layout_json
        timestamptz created_at
    }

    charts {
        uuid id PK
        uuid dashboard_id FK
        uuid workspace_id FK
        uuid dataset_id FK
        string title
        string chart_type
        jsonb config_json
        text source_sql
        timestamptz created_at
    }

    reports {
        uuid id PK
        uuid workspace_id FK
        uuid dataset_id FK
        uuid user_id FK
        string title
        jsonb options_json
        string file_path
        string status
        timestamptz created_at
        timestamptz expires_at
    }

    audit_logs {
        uuid id PK
        uuid workspace_id FK
        uuid user_id FK
        string action
        string resource_type
        string resource_id
        jsonb metadata_json
        string ip_hash
        timestamptz created_at
    }

    usage_events {
        uuid id PK
        uuid workspace_id FK
        uuid user_id FK
        string event_type
        integer quantity
        timestamptz created_at
    }
```
