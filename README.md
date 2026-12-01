# KLKChan — backend

> *Aquí se habla de todo.* Red social de comunidades dominicanas (foro tipo Reddit con
> ideas de la API de Mastodon: timelines, tendencias y paginación por `max_id`).

FastAPI + SQLAlchemy 2. SQLite en desarrollo, PostgreSQL en producción.

## Ejecutar

```powershell
python -m venv .venv
.venv\Scripts\python -m pip install -r requirements.txt
copy .env.example .env      # y cambia SECRET_KEY
.venv\Scripts\python -m uvicorn app.main:app --reload
```

Documentación interactiva en http://localhost:8000/docs. Al arrancar se crean las tablas y
las comunidades iniciales (temas, 31 provincias + Distrito Nacional, diáspora).

> En Windows, si el entorno virtual está en una ruta muy larga, algunas DLL fallan al cargar:
> crea el venv en una ruta corta (por ejemplo `C:\kcvenv`).

Tests: `python -m pytest -q`

## API (`/api/v1`)

| Área | Endpoints |
|---|---|
| Auth | `POST /auth/register`, `POST /auth/token` (OAuth2 form, usuario o correo) |
| Usuarios | `GET/PATCH /users/me`, `GET /users/{u}`, `GET /users/{u}/posts` |
| Comunidades | `GET/POST /communities`, `GET /communities/{slug}`, `POST/DELETE /communities/{slug}/join` |
| Publicaciones | `GET/POST /communities/{slug}/posts?sort=hot\|new\|top`, `GET/DELETE /posts/{id}`, `PUT /posts/{id}/vote` |
| Comentarios | `GET/POST /posts/{id}/comments` (árbol anidado), `DELETE /comments/{id}`, `PUT /comments/{id}/vote` |
| Explorar | `GET /timelines/public`, `GET /timelines/home`, `GET /trends/posts`, `/trends/tags`, `/trends/communities`, `GET /tags/{name}/posts` |

## Decisiones de diseño

- **Anonimato real:** una publicación o comentario anónimo muestra un seudónimo estable por hilo
  (`Anon-xxxxxx`); el autor no aparece en la respuesta, ni en el perfil, ni en el karma público.
  Cada comunidad puede desactivarlo (`allow_anonymous`).
- **Moderación:** el creador es `admin` de su comunidad; autor o moderador pueden eliminar
  (borrado lógico, queda `[eliminado]`).
- **Ranking `hot`:** puntos con decaimiento por antigüedad. `new` usa `max_id` como Mastodon.
- **Etiquetas:** los `#hashtags` del título/cuerpo alimentan `/trends/tags`.

## Pendiente (siguientes fases)

Subida de imágenes/video, encuestas, mensajería privada, notificaciones, reputación e insignias,
moderación/denuncias, marketplace, empleos, eventos, límites de tasa, migraciones (Alembic) y
federación opcional (ActivityPub) si se quiere conectar con Mastodon.
