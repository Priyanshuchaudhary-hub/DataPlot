# DataPilot AI — Software Requirements Specification (SRS)

## 1. Security & RBAC Permission Matrix

DataPilot AI enforces strict tenant isolation at both the application dependency level and database level. The RBAC hierarchy follows:
`Owner (4) > Admin (3) > Analyst (2) > Viewer (1)`

| Capability | Viewer | Analyst | Admin | Owner |
| :--- | :---: | :---: | :---: | :---: |
| View Datasets & Previews | ✅ | ✅ | ✅ | ✅ |
| Run NL2SQL & Query History | ✅ | ✅ | ✅ | ✅ |
| View Saved Dashboards & Charts | ✅ | ✅ | ✅ | ✅ |
| Download Generated Reports | ✅ | ✅ | ✅ | ✅ |
| Upload New Datasets (CSV/XLSX) | ❌ | ✅ | ✅ | ✅ |
| Apply Cleaning & New Versions | ❌ | ✅ | ✅ | ✅ |
| Run ML Forecasting & Anomaly Jobs | ❌ | ✅ | ✅ | ✅ |
| Save Charts to Dashboard | ❌ | ✅ | ✅ | ✅ |
| Generate Executive PDF Reports | ❌ | ✅ | ✅ | ✅ |
| Add / Remove Team Members | ❌ | ❌ | ✅ | ✅ |
| Change Member Roles | ❌ | ❌ | ⚠️ (Non-Owner) | ✅ |
| Update Workspace Retention | ❌ | ❌ | ✅ | ✅ |
| Delete Workspace | ❌ | ❌ | ❌ | ✅ |

### Tenant Isolation Rule
Any query or download attempt referencing a resource UUID belonging to a different workspace **MUST return HTTP 404 Not Found** (never HTTP 403 Forbidden). This prevents malicious actors from probing or enumerating foreign tenant IDs.

## 2. Ingestion Security Specification
- **Allowed Formats**: `.csv` and `.xlsx` only.
- **Size Cap**: 25 MB default (`MAX_UPLOAD_MB`).
- **Magic Bytes Validation**: `.xlsx` must start with `PK\x03\x04` (ZIP archive signature).
- **Decompression Bomb Guard**: Uncompressed size of `.xlsx` files must not exceed 200 MB.
- **Formula Execution Guard**: Openpyxl configured with `data_only=True`. Macro workbooks (`.xlsm` or containing `vbaProject.bin`) are rejected immediately.
- **Column & Row Caps**: Maximum 500 columns (`MAX_COLUMNS`) and 1,000,000 rows (`MAX_ROWS`).

## 3. Hardened DuckDB Sandbox Specification
Every query executes in an ephemeral in-memory DuckDB connection:
```sql
CREATE VIEW data AS SELECT * FROM read_parquet('artifact.parquet');
SET enable_external_access=false;
SET memory_limit='512MB';
SET threads=2;
SET lock_configuration=true;
```
Enforced execution timeout interrupts the connection after 10 seconds. Maximum 1,000 rows returned per query.
