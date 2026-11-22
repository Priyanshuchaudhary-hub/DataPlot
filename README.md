# DataPilot AI — AI-Powered Business Intelligence SaaS

[![CI](https://github.com/datapilot/datapilot-ai/actions/workflows/ci.yml/badge.svg)](https://github.com/datapilot/datapilot-ai/actions)
[![License: MIT](https://img.shields.io/badge/License-MIT-emerald.svg)](LICENSE)
[![Python: 3.12](https://img.shields.io/badge/Python-3.12-blue.svg)](https://python.org)
[![Next.js: 14](https://img.shields.io/badge/Next.js-14-black.svg)](https://nextjs.org)

> **Upload CSV/XLSX → Understand & Clean → Ask Questions in Plain English (Safe SQL) → Forecast & Detect Anomalies → Export Executive Reports.**

---

## 🚀 One-Line Pitch & Flagship Capabilities
DataPilot AI is an enterprise-grade AI Business Intelligence SaaS that translates natural language questions into AST-validated, read-only DuckDB SQL queries over versioned immutable Parquet artifacts.

- 📊 **Automated Statistical Profiling**: Sniffs CSV delimiters, detects outliers (IQR/MAD), identifies duplicate rows, and scores dataset completeness.
- 🧹 **Deterministic Data Cleaning Workbench**: Trim whitespace, impute nulls (mean/median/mode/constant/ffill), drop missing rows, and cap outliers with preview diffs and immutable versioning.
- 🛡️ **Hardened Sandboxed NL2SQL**: SQLGlot validation against DuckDB dialect ensuring single SELECT queries over registered `data` view with strict memory limits (`512MB`), external access disabled, and timeout enforcement.
- 📈 **No-Leakage Forecasting**: Chronological backtesting comparing Exponential Smoothing (ETS) and moving average baselines, with 95% confidence intervals and honest limitations reporting.
- 🎯 **Multivariate Anomaly Detection**: Unsupervised Isolation Forest and robust Z-Scores with ethical disclaimers.
- 📑 **Publication-Ready Executive Reports**: ReportLab PDF builder with full data lineage provenance and CSV exports.

---

## 🛠️ Tech Stack

| Layer | Technology |
| :--- | :--- |
| **Frontend** | Next.js 14 (App Router), TypeScript, Tailwind CSS, shadcn/ui, TanStack Query, Plotly.js |
| **Backend** | Python 3.12, FastAPI, Pydantic v2, SQLAlchemy 2.0, Alembic |
| **Security & Auth** | Argon2id password hashing, rotating JWT refresh tokens in HttpOnly SameSite=Lax cookies, CSRF protection |
| **Data Engine** | Pandas, DuckDB in-memory sandbox, PyArrow (Parquet), SQLGlot |
| **Machine Learning** | Scikit-Learn (Isolation Forest), Statsmodels (Exponential Smoothing) |
| **Storage & Jobs** | PostgreSQL 16 (metadata), Redis + Celery (async jobs), MinIO / S3 storage provider |
| **Reports** | ReportLab PDF generator |

---

## 🏁 Quick Start with Docker Compose

Start the complete stack (Postgres, Redis, MinIO, Backend, Celery Worker, Frontend) in one command:

```bash
docker compose up --build
```

- **Frontend Application**: [http://localhost:3000](http://localhost:3000)
- **FastAPI Interactive Docs**: [http://localhost:8000/api/docs](http://localhost:8000/api/docs)
- **MinIO Storage Console**: [http://localhost:9001](http://localhost:9001) (`minioadmin` / `minioadminpassword`)

---

## 🔒 Security Architecture
- **Tenant Isolation**: Reusable `require_workspace_role(min_role)` dependency enforced on every read, write, download, and Celery task.
- **Privacy via 404**: Unauthorized requests return `404 Not Found` (never `403 Forbidden`) to eliminate IDOR resource enumeration.
- **DuckDB Sandbox**: Ephemeral per-request connections with `enable_external_access=false`, `lock_configuration=true`, `memory_limit='512MB'`, and strict 10s execution timeout.
- **Upload Hardening**: Magic byte verification, 200MB decompression bomb guards, macro-workbook rejection, and header normalization to snake_case.

---

## 🧪 Testing & Verification

Run the comprehensive test suite:

```bash
# Backend test suite (SQL safety, tenant isolation, profiling, ML)
cd backend
pytest tests/ -v

# SQL Safety 40+ vector suite
pytest tests/security/test_sql_safety.py -v

# NL2SQL 50-Question Benchmark
python tests/benchmarks/run_benchmark.py
```

---

## 📚 Documentation Index
- [Product Requirements Document (PRD)](docs/PRD.md)
- [Software Requirements Specification (SRS)](docs/SRS.md)
- [System Architecture & Data Flow](docs/ARCHITECTURE.md)
- [Database Entity Relationship Diagram (ERD)](docs/ERD.md)
- [REST API Reference](docs/API.md)
- [Machine Learning Methodology](docs/ML_METHODOLOGY.md)
- [Architecture Decisions Log](docs/DECISIONS.md)
- [Production Deployment Guide](docs/DEPLOYMENT.md)
