# DataPilot AI — REST API Reference (v1)

Base URL: `/api/v1`

All responses follow the standard envelope format:
- **Success**: `{"data": ..., "meta": {...}}`
- **Error**: `{"error": {"code": "STRING_CODE", "message": "human-safe text", "details": {...}}}`

---

## 1. Authentication (`/auth`)

### `POST /auth/register`
Creates a new user account, creates an initial Personal workspace, and sets secure HttpOnly session cookies.
- **Request Body**:
  ```json
  {
    "name": "Jane Doe",
    "email": "jane@company.com",
    "password": "SecurePassword123"
  }
  ```
- **Response**: `201 Created` with `MeResponse` and cookies `access_token`, `refresh_token`, `csrf_token`.

### `POST /auth/login`
Authenticates with Argon2id hash verification and sets cookies.
- **Request Body**: `{"email": "jane@company.com", "password": "SecurePassword123"}`
- **Response**: `200 OK` with `MeResponse`.

### `POST /auth/refresh`
Performs token rotation. Revokes the presented refresh token and issues a fresh access & refresh token pair.

### `POST /auth/logout`
Revokes active refresh token and clears session cookies.

### `GET /auth/me`
Returns currently authenticated user profile and active workspace role.

### `GET /auth/csrf`
Initializes CSRF protection cookie and returns token string.

---

## 2. Workspaces (`/workspaces`)

### `GET /workspaces`
Lists all workspaces the authenticated user belongs to.

### `POST /workspaces`
Creates a new isolated workspace with caller as `owner`.

### `GET /workspaces/{id}`
Returns details of a specific workspace (returns 404 if not found or unauthorized).

### `PATCH /workspaces/{id}`
Updates workspace name or data retention days (requires `admin` or `owner`).

### `DELETE /workspaces/{id}`
Permanently deletes workspace and all child assets (requires `owner`).

### `GET /workspaces/{id}/members`
Lists workspace members.

### `POST /workspaces/{id}/members`
Invites/adds a member by email with specified role (`admin`, `analyst`, `viewer`).

### `PATCH /workspaces/{id}/members/{user_id}`
Updates member role.

### `DELETE /workspaces/{id}/members/{user_id}`
Removes member from workspace.

---

## 3. Datasets (`/datasets`)

### `POST /datasets/upload`
Multipart upload for `.csv` or `.xlsx`. Validates magic bytes, enforces size/column caps, normalizes headers, profiles data, and generates immutable `v1.parquet`.
- **Form Fields**: `file` (binary), `sheet_name` (optional, for multi-sheet XLSX).

### `GET /datasets`
Lists datasets in active workspace.

### `GET /datasets/{id}`
Retrieves dataset metadata.

### `DELETE /datasets/{id}`
Deletes dataset, all version records, and underlying storage artifacts.

### `GET /datasets/{id}/preview`
Returns paginated rows preview (query params: `version`, `page`, `page_size`).

### `GET /datasets/{id}/profile`
Returns statistical profile JSON including completeness score, column histograms, and cleaning suggestions.

### `GET /datasets/{id}/versions`
Lists all version records for the dataset.

### `POST /datasets/{id}/clean`
Applies or previews data transformations. Mode `"preview"` returns before/after diff; mode `"apply"` commits an immutable new version `vN`.

---

## 4. Analytics & NL2SQL (`/analytics`)

### `POST /analytics/ask`
Translates user English question into DuckDB SQL, validates AST with SQLGlot, executes inside hardened sandbox, and recommends optimal visualization.
- **Request Body**: `{"dataset_id": "UUID", "version": 1, "question": "Show revenue by region"}`
- **Response**: `QueryResponse` with sanitized SQL, execution ms, columns, rows, and `chart_spec`.

### `POST /analytics/query`
Direct custom SQL query execution for analysts with same AST validation and limits.

### `GET /analytics/history`
Retrieves query audit history for the workspace.

### `GET /analytics/suggestions?dataset_id={id}`
Returns smart questions generated from dataset schema context.

---

## 5. Machine Learning (`/ml`)

### `POST /ml/forecast`
Runs time-series forecasting pipeline with chronological train/test split, baseline comparisons (Naive, Moving Avg), and Exponential Smoothing (ETS).

### `POST /ml/anomaly`
Executes unsupervised multivariate Isolation Forest or robust Z-Score (MAD) anomaly detection.

---

## 6. Reports & Dashboards (`/reports`, `/dashboards`, `/charts`)
- `POST /reports/generate`: Compiles ReportLab executive PDF with data provenance.
- `GET /reports/{id}/download`: Streams authorized PDF download.
- CRUD on `/dashboards` and `/charts`.
