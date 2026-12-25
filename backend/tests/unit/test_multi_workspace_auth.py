import sqlite3
import uuid

import pytest
import pytest_asyncio
from httpx import ASGITransport, AsyncClient
from sqlalchemy import event, func, select
from sqlalchemy.ext.asyncio import AsyncSession, create_async_engine
from sqlalchemy.orm import sessionmaker

from app.core.database import Base, _enable_sqlite_foreign_keys, get_db
from app.core.rate_limit import _memory_rate_limit
from app.main import app
from app.models.models import AuditLog, Workspace, WorkspaceMember


@pytest_asyncio.fixture
async def api_client(tmp_path):
    _memory_rate_limit.clear()
    db_path = tmp_path / "test.db"
    engine = create_async_engine(f"sqlite+aiosqlite:///{db_path}", echo=False)
    event.listen(engine.sync_engine, "connect", _enable_sqlite_foreign_keys)
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
    SessionLocal = sessionmaker(engine, class_=AsyncSession, expire_on_commit=False)

    async def override_get_db():
        async with SessionLocal() as session:
            yield session

    app.dependency_overrides[get_db] = override_get_db
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://testserver") as client:
        yield client, SessionLocal, db_path
    app.dependency_overrides.clear()
    await engine.dispose()


@pytest.mark.asyncio
async def test_auth_survives_multiple_workspaces_and_workspace_deletion(api_client):
    client, SessionLocal, db_path = api_client
    email = "two-workspaces@test.com"
    password = "Sup3rSecretPass!"

    registered = await client.post(
        "/api/v1/auth/register",
        json={"name": "Two Workspaces", "email": email, "password": password},
    )
    assert registered.status_code == 201
    register_data = registered.json()["data"]
    user_id = register_data["user"]["id"]
    primary_workspace_id = register_data["active_workspace_id"]

    second_workspace = await client.post("/api/v1/workspaces", json={"name": "Second Workspace"})
    assert second_workspace.status_code == 201
    second_workspace_id = second_workspace.json()["data"]["id"]

    async with SessionLocal() as session:
        membership_count = (
            await session.execute(
                select(func.count()).select_from(WorkspaceMember).where(WorkspaceMember.user_id == user_id)
            )
        ).scalar_one()
        assert membership_count == 2

    me_response = await client.get("/api/v1/auth/me")
    assert me_response.status_code == 200
    assert me_response.json()["data"]["active_workspace_id"] in {
        primary_workspace_id,
        second_workspace_id,
    }

    login_response = await client.post("/api/v1/auth/login", json={"email": email, "password": password})
    assert login_response.status_code == 200
    refresh_response = await client.post("/api/v1/auth/refresh")
    assert refresh_response.status_code == 200

    deleted = await client.delete(f"/api/v1/workspaces/{second_workspace_id}")
    assert deleted.status_code == 200

    async with SessionLocal() as session:
        remaining_members = (
            await session.execute(
                select(func.count())
                .select_from(WorkspaceMember)
                .where(WorkspaceMember.workspace_id == second_workspace_id)
            )
        ).scalar_one()
        remaining_audits = (
            await session.execute(
                select(func.count()).select_from(AuditLog).where(AuditLog.workspace_id == second_workspace_id)
            )
        ).scalar_one()
        workspace_row = (
            await session.execute(select(Workspace).where(Workspace.id == second_workspace_id))
        ).scalar_one_or_none()
        assert remaining_members == 0
        assert remaining_audits == 0
        assert workspace_row is None

    # Simulate a pre-existing orphan membership row (SQLite connection without FK enforcement)
    orphan_workspace_id = str(uuid.uuid4())
    raw_conn = sqlite3.connect(db_path)
    raw_conn.execute(
        "INSERT INTO workspace_members (id, workspace_id, user_id, role) VALUES (?, ?, ?, ?)",
        (str(uuid.uuid4()), orphan_workspace_id, user_id, "owner"),
    )
    raw_conn.commit()
    raw_conn.close()

    me_after = await client.get("/api/v1/auth/me")
    assert me_after.status_code == 200
    assert me_after.json()["data"]["active_workspace_id"] == primary_workspace_id

    login_after = await client.post("/api/v1/auth/login", json={"email": email, "password": password})
    assert login_after.status_code == 200
    assert login_after.json()["data"]["active_workspace_id"] == primary_workspace_id

    refresh_after = await client.post("/api/v1/auth/refresh")
    assert refresh_after.status_code == 200
    assert refresh_after.json()["data"]["active_workspace_id"] == primary_workspace_id
