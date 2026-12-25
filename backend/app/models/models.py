import uuid
from datetime import datetime, timezone
from sqlalchemy import (
    Column, String, Boolean, DateTime, Integer, ForeignKey, Text, UniqueConstraint, CheckConstraint, Index
)
from sqlalchemy.dialects.postgresql import UUID as PG_UUID, JSONB
from sqlalchemy.types import TypeDecorator, CHAR, JSON
from app.core.database import Base

class GUID(TypeDecorator):
    impl = CHAR(36)
    cache_ok = True

    def load_dialect_impl(self, dialect):
        if dialect.name == "postgresql":
            return dialect.type_descriptor(PG_UUID(as_uuid=True))
        return dialect.type_descriptor(CHAR(36))

    def process_bind_param(self, value, dialect):
        if value is None:
            return value
        elif dialect.name == "postgresql":
            return str(value)
        return str(value)

    def process_result_value(self, value, dialect):
        if value is None:
            return value
        return str(value)

class CompatibleJSON(TypeDecorator):
    impl = JSON
    cache_ok = True

    def load_dialect_impl(self, dialect):
        if dialect.name == "postgresql":
            return dialect.type_descriptor(JSONB())
        return dialect.type_descriptor(JSON())

def utc_now():
    return datetime.now(timezone.utc)

def gen_uuid():
    return str(uuid.uuid4())

class User(Base):
    __tablename__ = "users"

    id = Column(GUID(), primary_key=True, default=gen_uuid)
    name = Column(String(255), nullable=False)
    email = Column(String(255), unique=True, nullable=False, index=True)
    password_hash = Column(String(255), nullable=True)
    firebase_uid = Column(String(128), unique=True, nullable=True, index=True)
    email_verified = Column(Boolean, default=False, nullable=False)
    avatar_url = Column(Text, nullable=True)
    last_login_at = Column(DateTime(timezone=True), nullable=True)
    is_active = Column(Boolean, default=True, nullable=False)
    created_at = Column(DateTime(timezone=True), default=utc_now, nullable=False)

    __table_args__ = (
        CheckConstraint("password_hash IS NOT NULL OR firebase_uid IS NOT NULL", name="chk_user_auth_method"),
    )

class RefreshToken(Base):
    __tablename__ = "refresh_tokens"

    id = Column(GUID(), primary_key=True, default=gen_uuid)
    user_id = Column(GUID(), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    token_hash = Column(String(64), nullable=False, index=True)
    expires_at = Column(DateTime(timezone=True), nullable=False)
    revoked_at = Column(DateTime(timezone=True), nullable=True)
    created_at = Column(DateTime(timezone=True), default=utc_now, nullable=False)

class Workspace(Base):
    __tablename__ = "workspaces"

    id = Column(GUID(), primary_key=True, default=gen_uuid)
    name = Column(String(255), nullable=False)
    owner_id = Column(GUID(), ForeignKey("users.id", ondelete="RESTRICT"), nullable=False, index=True)
    retention_days = Column(Integer, default=90, nullable=False)
    created_at = Column(DateTime(timezone=True), default=utc_now, nullable=False)

class WorkspaceMember(Base):
    __tablename__ = "workspace_members"

    id = Column(GUID(), primary_key=True, default=gen_uuid)
    workspace_id = Column(GUID(), ForeignKey("workspaces.id", ondelete="CASCADE"), nullable=False, index=True)
    user_id = Column(GUID(), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    role = Column(String(20), nullable=False) # 'owner', 'admin', 'analyst', 'viewer'

    __table_args__ = (
        UniqueConstraint("workspace_id", "user_id", name="uq_workspace_member"),
        CheckConstraint("role IN ('owner', 'admin', 'analyst', 'viewer')", name="chk_member_role"),
    )

class Dataset(Base):
    __tablename__ = "datasets"

    id = Column(GUID(), primary_key=True, default=gen_uuid)
    workspace_id = Column(GUID(), ForeignKey("workspaces.id", ondelete="CASCADE"), nullable=False, index=True)
    uploaded_by = Column(GUID(), ForeignKey("users.id", ondelete="SET NULL"), nullable=True, index=True)
    name = Column(String(255), nullable=False)
    original_filename = Column(String(255), nullable=False)
    storage_path = Column(String(1024), nullable=False)
    status = Column(String(20), nullable=False, default="uploaded") # 'uploaded', 'processing', 'ready', 'failed', 'deleted'
    error_message = Column(Text, nullable=True)
    created_at = Column(DateTime(timezone=True), default=utc_now, nullable=False)

    __table_args__ = (
        CheckConstraint("status IN ('uploaded', 'processing', 'ready', 'failed', 'deleted')", name="chk_dataset_status"),
    )

class DatasetVersion(Base):
    __tablename__ = "dataset_versions"

    id = Column(GUID(), primary_key=True, default=gen_uuid)
    dataset_id = Column(GUID(), ForeignKey("datasets.id", ondelete="CASCADE"), nullable=False, index=True)
    version = Column(Integer, nullable=False)
    parent_version_id = Column(GUID(), ForeignKey("dataset_versions.id", ondelete="SET NULL"), nullable=True)
    parquet_path = Column(String(1024), nullable=False)
    schema_json = Column(CompatibleJSON(), nullable=False, default=dict)
    profile_json = Column(CompatibleJSON(), nullable=True)
    row_count = Column(Integer, nullable=False, default=0)
    transform_json = Column(CompatibleJSON(), nullable=True)
    created_by = Column(GUID(), ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    created_at = Column(DateTime(timezone=True), default=utc_now, nullable=False)

    __table_args__ = (
        UniqueConstraint("dataset_id", "version", name="uq_dataset_version"),
    )

class QueryHistory(Base):
    __tablename__ = "query_history"

    id = Column(GUID(), primary_key=True, default=gen_uuid)
    workspace_id = Column(GUID(), ForeignKey("workspaces.id", ondelete="CASCADE"), nullable=False, index=True)
    dataset_id = Column(GUID(), ForeignKey("datasets.id", ondelete="CASCADE"), nullable=False, index=True)
    dataset_version_id = Column(GUID(), ForeignKey("dataset_versions.id", ondelete="SET NULL"), nullable=True, index=True)
    user_id = Column(GUID(), ForeignKey("users.id", ondelete="SET NULL"), nullable=True, index=True)
    question = Column(Text, nullable=False)
    generated_sql = Column(Text, nullable=True)
    status = Column(String(50), nullable=False) # 'success', 'unsupported', 'ambiguous', 'rejected', 'error'
    rejection_code = Column(String(50), nullable=True)
    row_count = Column(Integer, nullable=True)
    execution_ms = Column(Integer, nullable=True)
    created_at = Column(DateTime(timezone=True), default=utc_now, nullable=False)

class Job(Base):
    __tablename__ = "jobs"

    id = Column(GUID(), primary_key=True, default=gen_uuid)
    workspace_id = Column(GUID(), ForeignKey("workspaces.id", ondelete="CASCADE"), nullable=False, index=True)
    dataset_id = Column(GUID(), ForeignKey("datasets.id", ondelete="CASCADE"), nullable=False, index=True)
    user_id = Column(GUID(), ForeignKey("users.id", ondelete="SET NULL"), nullable=True, index=True)
    job_type = Column(String(50), nullable=False) # 'profiling', 'cleaning', 'forecast', 'anomaly', 'report'
    job_key = Column(String(64), nullable=False, index=True)
    status = Column(String(20), nullable=False) # 'queued', 'running', 'succeeded', 'failed', 'cancelled'
    parameters_json = Column(CompatibleJSON(), nullable=True)
    result_json = Column(CompatibleJSON(), nullable=True)
    metrics_json = Column(CompatibleJSON(), nullable=True)
    failure_category = Column(String(50), nullable=True)
    user_message = Column(Text, nullable=True)
    started_at = Column(DateTime(timezone=True), nullable=True)
    finished_at = Column(DateTime(timezone=True), nullable=True)
    created_at = Column(DateTime(timezone=True), default=utc_now, nullable=False)

class Dashboard(Base):
    __tablename__ = "dashboards"

    id = Column(GUID(), primary_key=True, default=gen_uuid)
    workspace_id = Column(GUID(), ForeignKey("workspaces.id", ondelete="CASCADE"), nullable=False, index=True)
    user_id = Column(GUID(), ForeignKey("users.id", ondelete="SET NULL"), nullable=True, index=True)
    title = Column(String(255), nullable=False)
    layout_json = Column(CompatibleJSON(), nullable=True, default=list)
    created_at = Column(DateTime(timezone=True), default=utc_now, nullable=False)

class Chart(Base):
    __tablename__ = "charts"

    id = Column(GUID(), primary_key=True, default=gen_uuid)
    dashboard_id = Column(GUID(), ForeignKey("dashboards.id", ondelete="CASCADE"), nullable=True, index=True)
    workspace_id = Column(GUID(), ForeignKey("workspaces.id", ondelete="CASCADE"), nullable=False, index=True)
    dataset_id = Column(GUID(), ForeignKey("datasets.id", ondelete="CASCADE"), nullable=False, index=True)
    title = Column(String(255), nullable=False)
    chart_type = Column(String(50), nullable=False)
    config_json = Column(CompatibleJSON(), nullable=False)
    source_sql = Column(Text, nullable=True)
    created_at = Column(DateTime(timezone=True), default=utc_now, nullable=False)

class Report(Base):
    __tablename__ = "reports"

    id = Column(GUID(), primary_key=True, default=gen_uuid)
    workspace_id = Column(GUID(), ForeignKey("workspaces.id", ondelete="CASCADE"), nullable=False, index=True)
    dataset_id = Column(GUID(), ForeignKey("datasets.id", ondelete="CASCADE"), nullable=False, index=True)
    user_id = Column(GUID(), ForeignKey("users.id", ondelete="SET NULL"), nullable=True, index=True)
    title = Column(String(255), nullable=False)
    options_json = Column(CompatibleJSON(), nullable=True)
    file_path = Column(String(1024), nullable=True)
    status = Column(String(20), nullable=False) # 'generating', 'ready', 'failed'
    created_at = Column(DateTime(timezone=True), default=utc_now, nullable=False)
    expires_at = Column(DateTime(timezone=True), nullable=True)

class AuditLog(Base):
    __tablename__ = "audit_logs"

    id = Column(GUID(), primary_key=True, default=gen_uuid)
    workspace_id = Column(GUID(), ForeignKey("workspaces.id", ondelete="CASCADE"), nullable=False, index=True)
    user_id = Column(GUID(), ForeignKey("users.id", ondelete="SET NULL"), nullable=True, index=True)
    action = Column(String(50), nullable=False, index=True)
    resource_type = Column(String(50), nullable=False)
    resource_id = Column(String(255), nullable=True)
    metadata_json = Column(CompatibleJSON(), nullable=True)
    ip_hash = Column(String(64), nullable=True)
    created_at = Column(DateTime(timezone=True), default=utc_now, nullable=False)

class UsageEvent(Base):
    __tablename__ = "usage_events"

    id = Column(GUID(), primary_key=True, default=gen_uuid)
    workspace_id = Column(GUID(), ForeignKey("workspaces.id", ondelete="CASCADE"), nullable=False, index=True)
    user_id = Column(GUID(), ForeignKey("users.id", ondelete="SET NULL"), nullable=True, index=True)
    event_type = Column(String(50), nullable=False, index=True) # 'query', 'upload', 'ml_job', 'llm_tokens'
    quantity = Column(Integer, default=1, nullable=False)
    created_at = Column(DateTime(timezone=True), default=utc_now, nullable=False)
