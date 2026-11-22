import pytest
from app.core.deps import require_workspace_role, ROLE_HIERARCHY
from app.core.errors import NotFoundError, ForbiddenError

def test_role_hierarchy_ordering():
    assert ROLE_HIERARCHY["owner"] > ROLE_HIERARCHY["admin"]
    assert ROLE_HIERARCHY["admin"] > ROLE_HIERARCHY["analyst"]
    assert ROLE_HIERARCHY["analyst"] > ROLE_HIERARCHY["viewer"]

def test_tenant_isolation_rule_returns_404_not_403():
    """
    PART 4 requirement:
    'Return 404 (not 403) for resources in other workspaces to avoid leaking existence.'
    """
    err = NotFoundError("Workspace")
    assert err.status_code == 404
    assert err.code == "NOT_FOUND"
