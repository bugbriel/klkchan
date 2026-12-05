from fastapi import APIRouter, Depends
from fastapi.security import OAuth2PasswordRequestForm
from sqlalchemy.orm import Session

from app import schemas as s
from app.api.deps import get_current_session, get_db
from app.api.rate_limits import by_ip
from app.models import User, UserSession
from app.services import presenters, sessions, users

router = APIRouter(prefix="/auth", tags=["auth"])

CurrentSession = tuple[User, UserSession]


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
    return s.Token(**vars(sessions.start(db, user)))


@router.post(
    "/refresh", response_model=s.Token, dependencies=[Depends(by_ip("refresh", 30, 60))]
)
def refresh(data: s.RefreshIn, db: Session = Depends(get_db)):
    """Cambia el token de renovación por un par nuevo. Cada token de renovación vale una vez."""
    return s.Token(**vars(sessions.refresh(db, data.refresh_token)))


@router.post("/logout", status_code=204)
def logout(current: CurrentSession = Depends(get_current_session), db: Session = Depends(get_db)):
    """Cierra solo esta sesión; las de otros dispositivos siguen abiertas."""
    sessions.revoke(db, current[1])


@router.post("/password", status_code=204)
def change_password(
    data: s.PasswordChange,
    current: CurrentSession = Depends(get_current_session),
    db: Session = Depends(get_db),
):
    """Cambia la contraseña y cierra las demás sesiones del usuario."""
    user, session = current
    sessions.change_password(db, user, session, data.current_password, data.new_password)
