"""Comunidades iniciales de KLKChan (c/slug). Idempotente."""
import unicodedata

from sqlalchemy import select
from sqlalchemy.orm import Session

from app import models as m


def slugify(text: str) -> str:
    text = unicodedata.normalize("NFKD", text).encode("ascii", "ignore").decode()
    return "-".join("".join(ch if ch.isalnum() else " " for ch in text.lower()).split())


TEMAS = [
    ("Política RD", "Gobierno, elecciones y debates"),
    ("El Desahogo", "Experiencias y opiniones"),
    ("Economía RD", "Precios, salarios e inversiones"),
    ("Tecnología RD", "Programación, IA y electrónica"),
    ("Dominicanos fuera", "Diáspora y migración"),
    ("La Universidad", "Estudios, becas y experiencias"),
    ("El Coro", "Humor, memes y cultura"),
    ("KLK con mi barrio", "Denuncias y asuntos comunitarios"),
    ("Busco trabajo", "Empleos y oportunidades"),
    ("Deportes RD", "Pelota, baloncesto y más"),
    ("Emprendedores", "Negocios y emprendimiento"),
    ("Carros y motores", "Vehículos y transporte"),
    ("Noticias", "Discusión de acontecimientos nacionales"),
    ("Confesiones", "Publicaciones anónimas con moderación"),
    ("Marketplace", "Compra, venta y servicios"),
    ("Eventos", "Actividades en República Dominicana"),
]

PROVINCIAS = [
    "Azua", "Bahoruco", "Barahona", "Dajabón", "Distrito Nacional", "Duarte", "Elías Piña",
    "El Seibo", "Espaillat", "Hato Mayor", "Hermanas Mirabal", "Independencia",
    "La Altagracia", "La Romana", "La Vega", "María Trinidad Sánchez", "Monseñor Nouel",
    "Monte Cristi", "Monte Plata", "Pedernales", "Peravia", "Puerto Plata", "Samaná",
    "San Cristóbal", "San José de Ocoa", "San Juan", "San Pedro de Macorís",
    "Sánchez Ramírez", "Santiago", "Santiago Rodríguez", "Santo Domingo", "Valverde",
]

DIASPORA = [
    "Nueva York", "Nueva Jersey", "Boston", "Miami", "Puerto Rico", "Madrid", "Barcelona",
    "Panamá", "Italia", "Canadá",
]


def seed_communities(db: Session) -> int:
    wanted: list[dict] = []
    for name, desc in TEMAS:
        wanted.append(dict(slug=slugify(name), name=name, description=desc, kind="tema"))
    for p in PROVINCIAS:
        wanted.append(
            dict(slug=slugify(p), name=p, description=f"Comunidad de {p}", kind="provincia")
        )
    for d in DIASPORA:
        wanted.append(
            dict(
                slug=f"rd-{slugify(d)}",
                name=f"Dominicanos en {d}",
                description=f"Diáspora dominicana: {d}",
                kind="diaspora",
            )
        )
    existing = set(db.scalars(select(m.Community.slug)))
    new = [m.Community(**w) for w in wanted if w["slug"] not in existing]
    db.add_all(new)
    db.commit()
    return len(new)
