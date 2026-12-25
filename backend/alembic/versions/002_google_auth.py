"""add google auth fields to users

Revision ID: 002_google_auth
Revises: 001_initial_schema
Create Date: 2026-11-29

"""
from alembic import op
import sqlalchemy as sa

revision = "002_google_auth"
down_revision = "001_initial_schema"
branch_labels = None
depends_on = None

def upgrade() -> None:
    # 1. make password_hash nullable
    op.alter_column("users", "password_hash", existing_type=sa.String(255), nullable=True)

    # 2. add firebase_uid, email_verified, avatar_url, last_login_at
    op.add_column("users", sa.Column("firebase_uid", sa.String(128), nullable=True))
    op.add_column("users", sa.Column("email_verified", sa.Boolean(), server_default=sa.text("false"), nullable=False))
    op.add_column("users", sa.Column("avatar_url", sa.Text(), nullable=True))
    op.add_column("users", sa.Column("last_login_at", sa.DateTime(timezone=True), nullable=True))

    # 3. create unique index on firebase_uid
    op.create_index("ix_users_firebase_uid", "users", ["firebase_uid"], unique=True)

    # 4. add check constraint
    op.create_check_constraint("chk_user_auth_method", "users", "password_hash IS NOT NULL OR firebase_uid IS NOT NULL")

def downgrade() -> None:
    op.drop_constraint("chk_user_auth_method", "users", type_="check")
    op.drop_index("ix_users_firebase_uid", table_name="users")
    op.drop_column("users", "last_login_at")
    op.drop_column("users", "avatar_url")
    op.drop_column("users", "email_verified")
    op.drop_column("users", "firebase_uid")
    op.alter_column("users", "password_hash", existing_type=sa.String(255), nullable=False)
