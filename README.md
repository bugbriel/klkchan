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
| Publicaciones | `GET/POST /communities/{slug}/posts?sort=hot\|new\|top`, `GET/PATCH/DELETE /posts/{id}`, `PUT /posts/{id}/vote` |
| Comentarios | `GET/POST /posts/{id}/comments` (árbol anidado), `PATCH/DELETE /comments/{id}`, `PUT /comments/{id}/vote` |
| Explorar | `GET /timelines/public`, `GET /timelines/home`, `GET /trends/posts`, `/trends/tags`, `/trends/communities`, `GET /tags/{name}/posts` |
| Búsqueda | `GET /search/posts?q=&community=`, `GET /search/communities?q=`, `GET /search/users?q=` |
| Notificaciones | `GET /notifications`, `GET /notifications/unread-count`, `POST /notifications/read`, `POST /notifications/{id}/read` |
| Moderación | `POST /posts/{id}/report`, `POST /comments/{id}/report`, `GET /communities/{slug}/reports` (mods), `POST /reports/{id}/resolve` (`remove`\|`dismiss`) |
| Archivos | `POST /uploads` (PNG/JPG/GIF/WEBP, máx. 5 MB) → `/media/<archivo>`; usa la URL en `image_url` |

## Decisiones de diseño

- **Reputación:** nivel por karma (Novato → Vecino → Compay → Cacique → Leyenda) e insignias
  (Fundador, Publicador, Conversador, Querido). Solo cuenta actividad pública, no la anónima.
- **Notificaciones:** avisan de comentarios y respuestas sin guardar quién las escribió, para no
  romper el anonimato.
- **Subidas:** el formato se valida por la firma real de los bytes, no por la extensión.
- **Límites de tasa:** registro (5/hora por IP), inicio de sesión (10/min por IP), publicar
  (10/min), comentar (30/min) y subir archivos (20/min) por usuario. Responde `429` con
  `Retry-After`. Es en memoria (una instancia); con varias, mover a Redis. Se apaga con
  `RATE_LIMIT_ENABLED=false`.
- **Edición:** solo el autor puede editar (ni siquiera un moderador); queda marcado `edited`.
  Editar una publicación anónima no revela al autor.
- **Búsqueda:** los `%` y `_` del texto se buscan de forma literal; solo se busca usuarios por
  nombre (nunca por correo) y no se listan publicaciones eliminadas.
- **Cabeceras de seguridad:** `X-Content-Type-Options: nosniff` (importante para `/media`) y
  `Referrer-Policy`.
- **Anonimato real:** una publicación o comentario anónimo muestra un seudónimo estable por hilo
  (`Anon-xxxxxx`); el autor no aparece en la respuesta, ni en el perfil, ni en el karma público.
  Cada comunidad puede desactivarlo (`allow_anonymous`).
- **Moderación:** el creador es `admin` de su comunidad; autor o moderador pueden eliminar
  (borrado lógico, queda `[eliminado]`).
- **Ranking `hot`:** puntos con decaimiento por antigüedad. `new` usa `max_id` como Mastodon.
- **Etiquetas:** los `#hashtags` del título/cuerpo alimentan `/trends/tags`.

## Pendiente (siguientes fases)

Video, encuestas, mensajería privada, marketplace, empleos, eventos, migraciones (Alembic),
notificaciones push/correo y federación opcional (ActivityPub) si se quiere conectar con Mastodon.

> Nota: `edited_at` es una columna nueva en `posts` y `comments`. Sin Alembic, una base creada
> antes de v0.2 necesita recrearse (o `ALTER TABLE ... ADD COLUMN edited_at DATETIME`).

## Frontend

El cliente web (Next.js) vive en [`frontend/`](frontend/README.md).
