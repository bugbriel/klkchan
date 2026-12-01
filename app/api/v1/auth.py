from fastapi import APIRouter, Depends
from fastapi.security import OAuth2PasswordRequestForm
from sqlalchemy.orm import Session

from app import schemas as s
from app.api.deps import get_db
from app.api.rate_limits import by_ip
from app.core.security import create_access_token
from app.services import presenters, users

router = APIRouter(prefix="/auth", tags=["auth"])


@router.post(
    "/register",
    response_model=s.UserMe,
    status_code=201,
    dependencies=[Depends(by_ip("register", 5, 3600))],
)
def register(data: s.UserCreate, db: Session = Depends(get_db)):
    return presenters.user_me(db, users.register(db, data))


@router.post(
    "/token", response_model=s.Token, dependencies=[Depends(by_ip("login", 10, 60))]
)
def login(form: OAuth2PasswordRequestForm = Depends(), db: Session = Depends(get_db)):
    user = users.authenticate(db, form.username, form.password)
    return s.Token(access_token=create_access_token(user.id))
