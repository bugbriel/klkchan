# KLKChan

> *Aquí se habla de todo.* Red social de comunidades dominicanas: un foro tipo Reddit con ideas de
> la API de Mastodon (líneas de tiempo, tendencias y paginación por `max_id`).

- **Backend:** FastAPI + SQLAlchemy 2 + Alembic. SQLite en desarrollo, PostgreSQL en producción.
- **Frontend:** Next.js, en [`frontend/`](frontend/README.md).

## Ejecutar el backend

```powershell
python -m venv .venv
.venv\Scripts\python -m pip install -r requirements.txt
copy .env.example .env
.venv\Scripts\python -m uvicorn app.main:app --reload
```

Documentación interactiva en http://localhost:8000/docs. Al arrancar se aplican las migraciones y
se cargan las comunidades iniciales (temas, 31 provincias + Distrito Nacional y diáspora).

> En Windows, si el entorno virtual queda en una ruta muy larga, algunas DLL fallan al cargar:
> crea el venv en una ruta corta (por ejemplo `C:\kcvenv`).

Tests: `python -m pytest -q`

## Estructura

```
app/
├── main.py              # crea la app: middlewares, manejo de errores, rutas, /media
├── core/                # infraestructura sin lógica de negocio
│   ├── config.py        #   ajustes (variables de entorno / .env)
│   ├── database.py      #   engine, sesión y Base de SQLAlchemy
│   ├── security.py      #   contraseñas, tokens JWT y seudónimos
│   ├── ratelimit.py     #   almacén de límites de tasa
│   ├── errors.py        #   errores de dominio (NotFound, Forbidden, Conflict…)
│   ├── migrate.py       #   ejecuta Alembic desde código
│   └── clock.py
├── models/              # tablas SQLAlchemy, una por entidad
├── schemas/             # esquemas Pydantic de entrada y salida, por dominio
├── services/            # lógica de negocio (sin FastAPI): users, communities, posts,
│                        #   comments, votes, feed, moderation, notifications, search…
│   └── presenters.py    #   modelos → esquemas de salida (aquí se aplica el anonimato)
└── api/
    ├── deps.py          # sesión de BD y usuario autenticado
    ├── rate_limits.py   # límites de tasa como dependencias
    └── v1/              # routers delgados: validan, llaman a un servicio y responden
migrations/              # Alembic (env.py + versions/)
tests/
├── api/                 # pruebas de extremo a extremo, por dominio
├── unit/                # ranking, etiquetas, reputación, seguridad
└── test_migrations.py   # las migraciones coinciden con los modelos
```

**Flujo de una petición:** `api/v1` (HTTP) → `services` (reglas de negocio) → `models` (BD).
Los servicios lanzan errores de `core/errors.py` y `main.py` los convierte en respuestas HTTP,
así la lógica de negocio no depende de FastAPI y se prueba sola.

## Migraciones (Alembic)

```powershell
alembic upgrade head                              # aplicar
alembic revision --autogenerate -m "descripción"  # tras cambiar un modelo
alembic downgrade -1                              # revertir la última
```

`test_migrations.py` falla si cambias un modelo sin crear su migración. Una base creada antes de
tener Alembic (con `create_all`) hay que borrar y volver a crear: borra `klkchan.db`.

## API (`/api/v1`)

| Área | Endpoints |
|---|---|
| Auth | `POST /auth/register`, `POST /auth/token` (OAuth2 form, usuario o correo), `POST /auth/refresh`, `POST /auth/logout`, `POST /auth/password` |
| Usuarios | `GET/PATCH /users/me`, `GET /users/{u}`, `GET /users/{u}/posts` |
| Comunidades | `GET/POST /communities`, `GET /communities/{slug}`, `POST/DELETE /communities/{slug}/join` |
| Publicaciones | `GET/POST /communities/{slug}/posts?sort=hot\|new\|top`, `GET/PATCH/DELETE /posts/{id}`, `PUT /posts/{id}/vote` |
| Comentarios | `GET/POST /posts/{id}/comments` (árbol anidado), `PATCH/DELETE /comments/{id}`, `PUT /comments/{id}/vote` |
| Explorar | `GET /timelines/public`, `GET /timelines/home`, `GET /trends/posts`, `/trends/tags`, `/trends/communities`, `GET /tags/{name}/posts` |
| Búsqueda | `GET /search/posts?q=&community=`, `GET /search/communities?q=`, `GET /search/users?q=` |
| Notificaciones | `GET /notifications`, `GET /notifications/unread-count`, `POST /notifications/read`, `POST /notifications/{id}/read` |
| Moderación | `POST /posts/{id}/report`, `POST /comments/{id}/report`, `GET /communities/{slug}/reports` (mods), `POST /reports/{id}/resolve` (`remove`\|`dismiss`) |
| Archivos | `POST /uploads` (PNG/JPG/GIF/WEBP, máx. 5 MB) → `/media/<archivo>`; usa la URL en `image_url` |

## Decisiones de diseño

- **Anonimato real:** una publicación o comentario anónimo muestra un seudónimo estable por hilo
  (`Anon-xxxxxx`); el autor no aparece en la respuesta, ni en el perfil, ni en el karma público,
  ni en las notificaciones. Cada comunidad puede desactivarlo (`allow_anonymous`).
- **Moderación:** el creador es `admin` de su comunidad. Autor o moderador pueden eliminar
  (borrado lógico, queda `[eliminado]`); solo el autor puede editar.
- **Reputación:** nivel por karma (Novato → Vecino → Compay → Cacique → Leyenda) e insignias
  (Fundador, Publicador, Conversador, Querido). Solo cuenta actividad pública.
- **Ranking `hot`:** puntos con decaimiento por antigüedad. `new` usa `max_id` como Mastodon.
- **Etiquetas:** los `#hashtags` del título y cuerpo alimentan `/trends/tags`.
- **Sesiones:** cada login crea una fila en `sessions` y devuelve un token de acceso (30 min) y uno
  de renovación (30 días). El de renovación vale una sola vez: `/auth/refresh` lo cambia por un par
  nuevo, y si llega uno ya usado se cierra esa sesión (posible copia). `logout` cierra solo la sesión
  actual; cambiar la contraseña cierra las demás. Al estar en la BD, sobrevive a reinicios y vale con
  varios workers. El frontend renueva solo al recibir `401`. Los tokens anteriores a la v0.4 dejan
  de valer: hay que iniciar sesión de nuevo.
- **Límites de tasa:** registro (5/hora por IP), login (10/min por IP), publicar (10/min),
  comentar (30/min) y subir archivos (20/min) por usuario. Responde `429` con `Retry-After`.
  Es en memoria (una instancia); con varias, mover a Redis. Se apaga con `RATE_LIMIT_ENABLED=false`.
- **Búsqueda:** `%` y `_` se buscan de forma literal; los usuarios solo por nombre (nunca por
  correo); no se listan publicaciones eliminadas.
- **Subidas:** el formato se valida por la firma real de los bytes, no por la extensión.
- **Seguridad:** cabeceras `X-Content-Type-Options: nosniff` (importante para `/media`) y
  `Referrer-Policy`.

## Pendiente

Video, encuestas, mensajería privada, marketplace, empleos, eventos, notificaciones push o por
correo y federación opcional (ActivityPub) para conectar con Mastodon.
