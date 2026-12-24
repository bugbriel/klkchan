from pydantic import BaseModel, Field

from app.schemas.common import UtcDatetime


class ChatUserOut(BaseModel):
    username: str
    display_name: str | None = None
    avatar_url: str | None = None
    is_verified: bool = False


class MessageIn(BaseModel):
    body: str = Field(min_length=1, max_length=2000)


class MessageOut(BaseModel):
    id: int
    mine: bool
    body: str
    created_at: UtcDatetime


class ConversationOut(BaseModel):
    user: ChatUserOut
    last: MessageOut
    unread: int


class ThreadOut(BaseModel):
    user: ChatUserOut
    blocked: bool  # la bloqueé yo
    messages: list[MessageOut]
