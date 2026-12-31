from pydantic import BaseModel, EmailStr, Field

from app.schemas.common import ORM, UtcDatetime

USERNAME_RE = r"^[a-zA-Z0-9_]{3,24}$"


class UserCreate(BaseModel):
    username: str = Field(pattern=USERNAME_RE)
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)


class UserUpdate(BaseModel):
    display_name: str | None = Field(default=None, max_length=50)
    bio: str | None = Field(default=None, max_length=300)
    avatar_url: str | None = Field(default=None, max_length=500)


class AccountDelete(BaseModel):
    username: str = Field(max_length=24)  # escrito a mano, para confirmar
    password: str | None = Field(default=None, max_length=128)


class UserOut(ORM):
    id: int
    username: str
    display_name: str | None = None
    bio: str | None = None
    avatar_url: str | None = None
    created_at: UtcDatetime
    is_verified: bool = False
    is_admin: bool = False


class UserProfile(UserOut):
    karma: int = 0
    post_count: int = 0
    comment_count: int = 0
    level: str = "Novato"
    badges: list[str] = []
    is_moderator: bool = False  # modera al menos una comunidad


class UserMe(UserProfile):
    email: str
    has_password: bool = True


class Token(BaseModel):
    access_token: str
    token_type: str = "bearer"
