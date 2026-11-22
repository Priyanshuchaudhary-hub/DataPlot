from typing import Optional, List
from datetime import datetime
from pydantic import BaseModel, Field, EmailStr

class WorkspaceCreateRequest(BaseModel):
    name: str = Field(..., min_length=2, max_length=100)

class WorkspaceUpdateRequest(BaseModel):
    name: Optional[str] = Field(None, min_length=2, max_length=100)
    retention_days: Optional[int] = Field(None, ge=1, le=365)

class WorkspaceMemberResponse(BaseModel):
    id: str
    user_id: str
    name: str
    email: str
    role: str

    class Config:
        from_attributes = True

class WorkspaceResponse(BaseModel):
    id: str
    name: str
    owner_id: str
    role: str
    retention_days: int
    created_at: datetime
    member_count: Optional[int] = 1

    class Config:
        from_attributes = True

class AddMemberRequest(BaseModel):
    email: EmailStr
    role: str = Field(..., pattern="^(admin|analyst|viewer)$")

class UpdateMemberRoleRequest(BaseModel):
    role: str = Field(..., pattern="^(owner|admin|analyst|viewer)$")
