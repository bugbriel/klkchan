from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app import schemas as s
from app.api.deps import get_current_user, get_db
from app.api.rate_limits import by_user
from app.models import User
from app.services import chat

router = APIRouter(prefix="/chat", tags=["chat"])


@router.get("", response_model=list[s.ConversationOut])
def conversations(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return chat.conversations(db, user)


# Con guion no choca con ningún nombre de usuario.
@router.get("/unread-count")
def unread_count(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return {"count": chat.unread_count(db, user)}


@router.get("/{username}", response_model=s.ThreadOut)
def thread(username: str, after: int | None = None, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return chat.thread(db, user, username, after)


@router.post("/{username}", response_model=s.MessageOut, status_code=201, dependencies=[Depends(by_user("chat", 30, 60))])
def send(username: str, data: s.MessageIn, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return chat.send(db, user, username, data.body)


@router.put("/{username}/block", status_code=204)
def block(username: str, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    chat.set_block(db, user, username, True)


@router.delete("/{username}/block", status_code=204)
def unblock(username: str, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    chat.set_block(db, user, username, False)
