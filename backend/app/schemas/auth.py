from typing import Optional, List
from datetime import datetime
from pydantic import BaseModel, EmailStr, Field

class UserRegisterRequest(BaseModel):
    name: str = Field(..., min_length=2, max_length=100)
    email: EmailStr
    password: str = Field(..., min_length=8, max_length=128)

class UserLoginRequest(BaseModel):
    email: EmailStr
    password: str

class GoogleAuthRequest(BaseModel):
    id_token: str = Field(..., min_length=10)

class GoogleLinkRequest(BaseModel):
    id_token: str = Field(..., min_length=10)

class GoogleUnlinkRequest(BaseModel):
    id_token: Optional[str] = None

class SetPasswordRequest(BaseModel):
    id_token: str = Field(..., min_length=10)
    password: str = Field(..., min_length=8, max_length=128)

class UserResponse(BaseModel):
    id: str
    name: str
    email: str
    is_active: bool
    email_verified: bool = False
    avatar_url: Optional[str] = None
    created_at: datetime

    class Config:
        from_attributes = True

class MeResponse(BaseModel):
    user: UserResponse
    active_workspace_id: Optional[str] = None
    role: Optional[str] = None
    avatar_url: Optional[str] = None
    email_verified: bool = False
    providers: List[str] = Field(default_factory=list)

class GoogleAuthResponse(BaseModel):
    user: UserResponse
    active_workspace_id: Optional[str] = None
    role: Optional[str] = None
    is_new_user: bool = False
    avatar_url: Optional[str] = None
    providers: List[str] = Field(default_factory=list)

class CSRFResponse(BaseModel):
    csrf_token: str

class AuthProvidersResponse(BaseModel):
    password: bool = True
    google: bool = False
    firebase_project_id: Optional[str] = None
