"""Prepara la base de datos en cada despliegue: migraciones y comunidades. Idempotente."""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from sqlalchemy.engine import make_url  # noqa: E402

from app.core.config import settings  # noqa: E402
from app.core.database import SessionLocal  # noqa: E402
from app.core.migrate import upgrade_to_head  # noqa: E402
from app.services.seed import seed_communities  # noqa: E402


def main() -> None:
    # Solo el host: la URL completa lleva credenciales.
    print(f"Base de datos: {make_url(settings.database_url).host or 'SQLite local'}")
    upgrade_to_head()
    with SessionLocal() as db:
        nuevas = seed_communities(db)
    print(f"Migraciones al día. Comunidades nuevas: {nuevas}")


if __name__ == "__main__":
    main()
