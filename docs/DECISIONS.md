# Architecture and Implementation Decisions

## 1. Storage Abstraction
- **Decision**: Implement a `StorageProvider` interface with a `MinioStorageProvider` (boto3) and a `LocalStorageProvider` fallback for lightweight local dev/testing environments without external MinIO dependencies.
- **Rationale**: Guarantees zero friction when testing or running standalone integration test suites while strictly adhering to S3 object storage APIs in containerized/production runs.

## 2. DuckDB Isolation and Hardening
- **Decision**: Every analytical query instantiates a per-request ephemeral DuckDB in-memory database (`duckdb.connect(":memory:")`), creates a view `data` pointing to the Parquet artifact, configures strict security settings (`enable_external_access=false`, `memory_limit='512MB'`, `threads=2`, `lock_configuration=true`), and executes the query with timeout enforcement.
- **Rationale**: DuckDB is an in-process analytical engine with no multi-user role system. A read-only sandbox view with external access completely blocked prevents any arbitrary filesystem or network escape.

## 3. SQL Safety Validation (SQLGlot)
- **Decision**: All NL2SQL generated queries and user-entered custom queries are validated using SQLGlot parsing in the DuckDB dialect.
- **Rules**:
  1. Exactly one root `Select` AST statement.
  2. CTEs (`With`) allowed only if resolving to a single `Select`.
  3. No DDL/DML, PRAGMA, COPY, ATTACH, LOAD, INSTALL, or file functions (`read_csv`, `read_parquet`, `glob`, etc.).
  4. Only allowlisted scalar and aggregate functions.
  5. Only table `data` allowed; all column references must exist in the version schema.
  6. Automatic `LIMIT <= 1000` enforcement (injected if omitted).

## 4. Tenant Isolation and Security Posture
- **Decision**: Resources outside the authenticated user's workspace return `404 Not Found` (never `403 Forbidden`).
- **Rationale**: Returning 403 leaks whether a resource UUID exists in another tenant's workspace. 404 preserves complete tenant privacy and prevents IDOR enumeration.

## 5. Job Pattern and Idempotency
- **Decision**: All heavy asynchronous workloads (profiling, cleaning apply, forecasting, anomaly detection, report rendering) return HTTP 202 with `job_id` and poll status URL. Idempotent key is generated as `sha256(dataset_version_id + operation + sorted_parameters)`.
