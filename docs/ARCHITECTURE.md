# DataPilot AI — System Architecture

## Architectural Blueprint

```mermaid
flowchart TD
    subgraph Client["Next.js 14 Client Layer"]
        UI["Tailwind CSS + shadcn Shell"]
        TQ["TanStack Query Cache"]
        PL["Dynamic Plotly.js Engine"]
    end

    subgraph Gateway["API & Security Boundary"]
        FastAPI["FastAPI Modular Monolith"]
        CORS["CORS & CSRF Middleware"]
        AuthMid["Argon2id + JWT HttpOnly Cookie Auth"]
        DepGuard["require_workspace_role(min_role)"]
    end

    subgraph Storage["Storage Subsystem"]
        PG[("PostgreSQL 16 Metadata")]
        RedisBroker[("Redis Broker & Cache")]
        S3[("MinIO S3 / Local Storage")]
    end

    subgraph AnalyticalEngine["Hardened DuckDB Engine"]
        SandBox["Per-Request In-Memory Sandbox"]
        ParquetArtifact[("Immutable Parquet Artifact ('data')")]
    end

    subgraph AI["Conversational NL2SQL Pipeline"]
        LLM["LLM Provider (Gemini / Mock)"]
        Validator["SQLGlot AST Safety Validator"]
    end

    UI -->|"HTTPS + CSRF"| CORS
    CORS --> AuthMid
    AuthMid --> DepGuard
    DepGuard --> FastAPI

    FastAPI -->|"CRUD Metadata & Audit"| PG
    FastAPI -->|"Store Raw & Parquet"| S3
    FastAPI -->|"Generate SQL"| LLM
    LLM -->|"Raw SQL"| Validator
    Validator -->|"Validated SELECT"| SandBox
    SandBox -.->|"Read Parquet View"| ParquetArtifact
    FastAPI -->|"Async Jobs"| RedisBroker
```

## Data Lifecycle & Immutability Guarantee
1. **Raw Ingestion**: The original file uploaded by the user is stored unmodified in object storage under an unguessable generated UUID path (`workspaces/{ws_id}/raw/{dataset_id}_{filename}`).
2. **Normalized Parquet Artifact**: Cleaned headers and validated column types produce version 1 (`v1.parquet`).
3. **Cleaning Transforms**: Any applied transformation (e.g. deduplication, null imputation) generates a new immutable artifact (`v2.parquet`, `v3.parquet`). Historical versions are never overwritten, guaranteeing complete auditability.
