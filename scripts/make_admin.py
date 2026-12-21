"""Da permisos de administrador a una cuenta existente.

Uso: python scripts/make_admin.py <usuario>
"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from sqlalchemy import func, select  # noqa: E402
from sqlalchemy.exc import SQLAlchemyError  # noqa: E402

from app import models as m  # noqa: E402
from app.core.database import SessionLocal  # noqa: E402


def main(argv: list[str]) -> int:
    if len(argv) != 1 or not argv[0].strip():
        print("Uso: python scripts/make_admin.py <usuario>", file=sys.stderr)
        return 2
    username = argv[0].strip()
    try:
        with SessionLocal() as db:
            user = db.scalar(
                select(m.User).where(func.lower(m.User.username) == username.lower())
            )
            if user is None:
                print(
                    f"Error: no existe el usuario «{username}». Regístralo primero en la web.",
                    file=sys.stderr,
                )
                return 1
            if user.is_admin:
                print(f"«{user.username}» ya es administrador.")
                return 0
            user.is_admin = True
            db.commit()
            print(f"Listo: «{user.username}» ahora es administrador.")
            return 0
    except SQLAlchemyError as exc:
        # Sin el mensaje original: puede incluir datos de la conexión.
        print(
            f"Error de base de datos ({type(exc).__name__}). Revisa DATABASE_URL y "
            "ejecuta antes scripts/release.py.",
            file=sys.stderr,
        )
        return 1


if __name__ == "__main__":
    raise SystemExit(main(sys.argv[1:]))
