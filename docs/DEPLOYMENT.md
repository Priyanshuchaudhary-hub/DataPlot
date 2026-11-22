# DataPilot AI — Deployment Guide

## 1. Local Development (Docker Compose)

Start the entire stack (PostgreSQL, Redis, MinIO, Backend, Worker, Frontend) with a single command:
```bash
docker compose up --build
```
- Frontend UI: `http://localhost:3000`
- Backend API Docs: `http://localhost:8000/api/docs`
- MinIO S3 Console: `http://localhost:9001` (User: `minioadmin`, Pass: `minioadminpassword`)

---

## 2. Production Architecture (Vercel + Render / Railway)

### Component Topology
- **Frontend**: Next.js 14 App Router deployed to **Vercel**.
- **Backend API & Celery Workers**: FastAPI container deployed to **Render** or **Railway**.
- **Database**: Managed **PostgreSQL 16** (Supabase, Neon, AWS RDS, or Render Postgres).
- **Cache & Message Broker**: Managed **Redis** (Upstash, AWS ElastiCache, or Render Redis).
- **Object Storage**: S3-compatible bucket (AWS S3, Cloudflare R2, or MinIO).

### Production Environment Variables

#### Backend (`Render` / `Railway`)
```env
APP_ENV=production
APP_SECRET_KEY=<generate-64-character-random-hex>
ACCESS_TOKEN_MINUTES=15
REFRESH_TOKEN_DAYS=7
DATABASE_URL=postgresql+psycopg://user:pass@db-host:5432/datapilot
REDIS_URL=redis://default:pass@redis-host:6379/0
OBJECT_STORAGE_BACKEND=minio
OBJECT_STORAGE_ENDPOINT=https://s3.us-east-1.amazonaws.com
OBJECT_STORAGE_BUCKET=datapilot-production
OBJECT_STORAGE_ACCESS_KEY=<aws-access-key>
OBJECT_STORAGE_SECRET_KEY=<aws-secret-key>
LLM_PROVIDER=gemini
LLM_API_KEY=<google-gemini-api-key>
LLM_MODEL=gemini-1.5-flash
MAX_UPLOAD_MB=25
MAX_ROWS=1000000
MAX_COLUMNS=500
SQL_TIMEOUT_SECONDS=10
SQL_MAX_ROWS=1000
CORS_ORIGINS=https://app.datapilot.ai
```

#### Frontend (`Vercel`)
```env
NEXT_PUBLIC_API_BASE_URL=https://api.datapilot.ai/api/v1
```

### Database Migrations
Execute Alembic migrations before starting web services:
```bash
alembic upgrade head
```

### Rollback Strategy
If an incident occurs during deployment:
1. **Backend**: Trigger roll-back to previous container image in Render/Railway dashboard.
2. **Database**: If a migration fails, run `alembic downgrade -1`.
3. **Frontend**: Instant redeploy of previous deployment hash in Vercel dashboard.
