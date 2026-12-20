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

## Funciones estilo Reddit

- **Feed:** votos en riel lateral (naranja/azul), vista *tarjetas* o *compacta* con miniaturas, orden Recientes / En tendencia / Más votados y atajos de teclado `j` / `k`.
- **Publicaciones:** pestañas Texto / Imagen / Enlace, vista previa de markdown, dominio del enlace, etiquetas como *flair*.
- **Guardados:** `PUT/DELETE /api/v1/posts/{id}/save` y `GET /api/v1/posts/saved/mine`; página `/saved`.
- **Comunidades:** banner, botón *Unirme / Unido → Salir*, panel «Acerca de» con reglas y lista «Mis comunidades» en la barra lateral (`GET /api/v1/communities?mine=true`).
- **Comentarios:** hilos que se contraen (`[–]` / `[+]`), orden Mejores / Nuevos / Antiguos, insignia **OP** y markdown seguro (negrita, cursiva, código, citas, listas, enlaces).
- **Tema claro/oscuro** con preferencia guardada.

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

- **Anonimato real:** una publicación o comentario anónimo muestra un seudónimo estable por hilo
  (`Anon-xxxxxx`); el autor no aparece en la respuesta, ni en el perfil, ni en el karma público,
  ni en las notificaciones. Cada comunidad puede desactivarlo (`allow_anonymous`).
- **Moderación:** el creador es `admin` de su comunidad. Autor o moderador pueden eliminar
  (borrado lógico, queda `[eliminado]`); solo el autor puede editar.
- **Reputación:** nivel por karma (Novato → Vecino → Compay → Cacique → Leyenda) e insignias
  (Fundador, Publicador, Conversador, Querido). Solo cuenta actividad pública.
- **Ranking `hot`:** puntos con decaimiento por antigüedad. `new` usa `max_id` como Mastodon.
- **Etiquetas:** los `#hashtags` del título y cuerpo alimentan `/trends/tags`.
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

## KLKCHAN Ads: piloto exclusivo de QA

Ads está apagado por defecto. Reutiliza `User.is_admin` para la revisión global; los
administradores/moderadores de comunidades no pueden aprobar anuncios. Todas las
operaciones privadas requieren sesión persistente válida y cuenta en la lista QA.
No se han cambiado las rutas ni la lógica de notificaciones.

Para un entorno local aislado, configura explícitamente:

```dotenv
DATABASE_URL=sqlite:///./ads-qa.db
APP_ENV=qa
ADS_QA_ENABLED=true
ADS_QA_USER_IDS=[101,102,103]
```

Los IDs son ejemplos: usa únicamente cuentas de prueba autorizadas y un administrador
global ya autorizado. Ningún endpoint permite elevar permisos. Nunca apuntes estas
pruebas a producción. Aplica `python -m alembic upgrade head` sobre esa base local:
la revisión `0003` añade empresas, campañas, comunidades objetivo, entregas, eventos,
cargos únicos y recargas QA, conservando usuarios y sesiones existentes.

- `/ads` conserva la entrada y el ejemplo; `/ads/manage` permite crear empresa,
  guardar/editar borradores, elegir comunidades, fechas y presupuesto, enviar a
  revisión, pausar/reanudar y consultar métricas propias.
- `/ads/review` muestra la cola a administradores globales y permite aprobar/rechazar
  una revisión concreta o asignar créditos ficticios. No admite autorrevisión.
- Estados: `draft → pending → approved/rejected`; `approved ↔ paused`. Toda edición
  vuelve a `draft`, incrementa la revisión y exige nueva aprobación. Las entregas
  de una revisión anterior quedan inválidas incluso después de aprobar otra vez.
- Presupuestos y saldo son enteros de prueba. La tarifa del piloto es **1 crédito
  por campaña y cuenta única**, sin pagos, moneda real ni pasarela. El saldo nace
  en cero; solo un administrador QA puede recargarlo. Cada recarga usa un UUID
  idempotente, y reutilizarlo con otro importe devuelve 409.
- Solo los feeds de comunidades piden entregas QA. Una entrega tiene un ID aleatorio,
  cuenta destinataria, comunidad, revisión y vencimiento de 15 minutos. Descargar el
  feed, servir la tarjeta o mostrar una vista previa no registra ninguna impresión.
- El navegador usa `IntersectionObserver` sobre la tarjeta (umbral 50%) y
  `visibilitychange`. Al perder visibilidad cancela el intento. Solo envía impresión
  tras 1050ms continuos y visibles desde la confirmación de inicio del servidor.
  El servidor comprueba además su propio reloj (mínimo 1s), intento, sesión,
  destinatario, vigencia y revisión. Los datos de visibilidad proceden del navegador:
  esto no constituye una prueba criptográfica antifraude y no habilita facturación real.
- Anónimos y propietario del anuncio no reciben entregas. Cada entrega acepta como
  máximo una impresión y un clic; son métricas independientes. Los clics no cobran.
  Las cuentas únicas se calculan sobre impresiones válidas, no sobre clics.
- Las mutaciones bloquean primero la empresa, luego la campaña. En PostgreSQL se usa
  el bloqueo de fila obtenido por UPDATE; en SQLite, el bloqueo de escritura. El cargo
  tiene clave primaria `(campaign_id, user_id)`, compartida por comunidades y dispositivos.
  Evento, cargo, descuento de saldo y consumo se confirman en una transacción. Hay
  restricciones CHECK para saldo no negativo y consumo no superior al presupuesto.
  Si falta saldo/presupuesto, la nueva impresión facturable devuelve 409 sin cargo ni
  evento parcial. Un reintento ya procesado devuelve `processed=false` sin otro cargo.
- Las métricas son agregadas; nunca exponen IDs de espectadores. Una empresa obtiene
  404 al consultar o mutar recursos ajenos. La cola administrativa es la excepción
  explícita, protegida por `User.is_admin` y la lista QA.

Contratos, esquemas, permisos y errores 400/401/403/404/409/422/429 están en `/docs`
y `/openapi.json`, bajo **KLKCHAN Ads · QA**, prefijo `/api/v1/ads`:

| Operación | Método y ruta |
|---|---|
| Disponibilidad pública | `GET /availability` |
| Perfil propio | `GET/POST /company` |
| Campañas propias | `GET/POST /campaigns`, `GET/PUT /campaigns/{id}` |
| Estados propios | `POST /campaigns/{id}/submit`, `/pause`, `/resume` |
| Métricas agregadas propias | `GET /campaigns/{id}/metrics` |
| Revisión global QA | `GET /admin/reviews`, `POST /admin/campaigns/{id}/review` |
| Recarga ficticia administrativa | `POST /admin/companies/{id}/test-credit` |
| Entrega a cuenta QA | `POST /serve` con `community_id` |
| Medición ligada a entrega | `POST /deliveries/{id}/view-start`, `/view-cancel`, `/events` |

### Pruebas reproducibles de Ads

```powershell
.venv\Scripts\python.exe -m pytest -q
.venv\Scripts\python.exe -m pytest -q
cd frontend
node --test tests/*.test.cjs
node --test tests/*.test.cjs
npm.cmd run test:ads
npm.cmd run test:ads
```

Playwright usa Chrome instalado, construye Next en `.next-ads-test` y arranca servidores
propios en 3100/8100. `tests/ads_qa_server.py` crea una base temporal desde cero con tres
cuentas ficticias y un administrador exclusivo de esa base. No lee ni modifica las
cuentas del entorno habitual. No reutiliza puertos ocupados. Las pruebas existentes de
la entrada usan API simulada; la prueba de campañas recorre frontend y backend reales,
incluyendo aprobación, recarga QA, impresión repetida, clic, métricas y nueva revisión.
Las capturas quedan en `frontend/qa-artifacts/`; trazas de fallos en `frontend/test-results/`.
Los tests de concurrencia backend usan SQLite de archivo con conexiones independientes.
PostgreSQL conserva las mismas restricciones, pero requiere validación adicional en
un entorno QA PostgreSQL antes de usar ese motor para el piloto.

### Inicio rediseñado y validación local (diciembre de 2026)

El inicio usa el feed existente y la búsqueda `GET /api/v1/search/posts`.
`NEXT_PUBLIC_API_URL` es el origen, sin `/api/v1`: el cliente añade ese prefijo.
La configuración local comprobada es API en `8000`, Next en `3000` y
`CORS_ORIGINS=["http://localhost:3000"]`. El preflight desde `3000` responde 200;
desde `3001`, 400. No se han ampliado los orígenes permitidos.
Si cambias `NEXT_PUBLIC_API_URL`, reinicia Next (o vuelve a construirlo si usas `start`).

PowerShell, terminal 1 (omite este paso si tu API ya está escuchando en 8000):

```powershell
Set-Location C:\Users\melvi\Documents\klkchan\klkchan
.\.venv\Scripts\python.exe -m uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

PowerShell, terminal 2:

```powershell
Set-Location C:\Users\melvi\Documents\klkchan\klkchan\frontend
$env:NEXT_PUBLIC_API_URL = "http://localhost:8000"
npm.cmd run dev -- --port 3000
```

Abre `http://localhost:3000` (usa `localhost`, no `127.0.0.1`, para mantener el
origen permitido). Para la versión de producción local: `npm.cmd run build` y
`npm.cmd run start -- --port 3000`. No ejecutes ambos servidores Next en ese puerto.

Pruebas, con API en 8000 y frontend en 3000 activos:

```powershell
npx.cmd playwright test --config playwright.home.config.ts
node --test tests/*.test.cjs
```

`home.spec.ts` distingue explícitamente **API REAL** (3 pruebas: escritorio,
móvil y CORS) de **SIMULADA** (4: orden y carreras, fallos/vacíos, accesibilidad
con contenido largo y compartir, sesión/votos/paginación). Las pruebas reales
leen publicaciones existentes; no crean cuentas ni escriben en la base habitual.
Necesitan al menos una publicación local. Las capturas reales están en
`frontend/qa-artifacts/home-real-desktop.png` y `home-real-mobile.png`.

Regresión Ads, login y registro en servidores y base temporales:

```powershell
node scripts/build-ads.cjs
npx.cmd playwright test --config playwright.regression.config.ts
```

Esta configuración complementaria conserva `playwright.config.ts` y adapta la
invocación del intérprete a Windows. Los puertos 3100/8100 son exclusivos de estas
pruebas. No se añadieron dependencias. La imagen de referencia mencionada en la
solicitud no estaba adjunta; el diseño sigue las especificaciones escritas.
