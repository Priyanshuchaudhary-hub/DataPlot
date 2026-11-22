# DataPilot AI — Product Requirements Document (PRD)

## 1. Executive Summary
DataPilot AI is an enterprise-grade AI-powered Business Intelligence SaaS platform that empowers business owners, financial analysts, operations leaders, and researchers to transform raw, unstructured tabular spreadsheets (CSV/XLSX) into verified analytical insights, interactive visualizations, and executive reports without writing code or raw SQL queries.

## 2. Target Personas
- **Business Owners & Operators**: Need instant clarity on revenue trends, customer spending, and payment distribution without waiting for data engineering teams.
- **Financial & Data Analysts**: Need automated data quality audits, outlier flagging, deterministic cleaning transformations, and verifiable SQL generation.
- **Startup Founders & Growth Teams**: Require rapid forecasting of KPIs and anomaly detection with zero statistical data leakage.

## 3. Flagship MVP Capabilities
1. **Automated Profiling & Cleaning Engine**: Sniffs CSV delimiters/encodings, checks magic bytes, normalizes columns to snake_case, detects IQR/MAD outliers, computes completeness score, and commits immutable Parquet versions.
2. **Safe Conversational NL2SQL**: Translates natural language questions into single-statement SELECT queries validated with SQLGlot against a hardened in-memory DuckDB sandbox.
3. **Forecasting & Anomaly Intelligence**: Rolling-origin chronological backtesting comparing Exponential Smoothing (ETS) and moving average baselines, coupled with Multivariate Isolation Forest anomaly detection.
4. **Interactive Dashboards & Executive Reports**: Interactive Plotly visualizations and pixel-perfect PDF report compilation with full data lineage provenance.

## 4. Out of Scope
- Direct live database connectors (Postgres/Snowflake ETL).
- Multi-party live Google Docs style cursor collaboration.
- Autonomous agent writeback loops into production databases.
- Enterprise SAML/SSO (MVP focuses on robust JWT + Argon2id multi-tenant RBAC).
