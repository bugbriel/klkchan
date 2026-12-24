# Desplegar KLKChan en Vercel con Neon

> **Forma actual (un solo proyecto):** `vercel.json` publica la web y el API juntos (Vercel Services).
> Importa el repo una vez y define `DATABASE_URL` (Neon, con pooler), `MIGRATE_ON_STARTUP=true` y
> `APP_ENV=production`. Para imágenes, crea un Blob Store público con token de lectura y escritura.
> Las secciones de dos proyectos de abajo quedan como alternativa.

Dos proyectos de Vercel sobre el mismo repositorio:

| Proyecto | Root Directory | Contenido |
|---|---|---|
| API | raíz del repo | FastAPI (`app/main.py`, autodetectado) |
| Web | `frontend` | Next.js; reenvía `/api` y `/media` a la API |

Vercel despliega lo que está en Git: los cambios deben estar confirmados y subidos antes de importar.

Los secretos se escriben solo en los paneles de Neon y Vercel, nunca en el repo, el chat ni la línea de comandos. La única excepción local es la petición oculta de `Read-Host` del paso 2.

## 1. Base de datos (Neon)

Crea un proyecto en Neon y copia la cadena de conexión **pooled** (el host contiene `-pooler`). Sirve tal como la entrega (`postgresql://...`).

> **Sin usar tu PC:** añade `MIGRATE_ON_STARTUP=true` en las variables del API. Al arrancar creará
> las tablas y las comunidades, y puedes saltarte la carga con `scripts/release.py`.

## 2. Cargar las tablas

Desde la raíz del repo, con Python 3.12.

```powershell
python -m venv .venv
```

```powershell
.venv\Scripts\python -m pip install -r requirements.txt
```

Pega la cadena de Neon cuando la pida (no se muestra):

```powershell
$s = Read-Host "DATABASE_URL de Neon" -AsSecureString; $env:DATABASE_URL = [System.Net.NetworkCredential]::new('', $s).Password
```

```powershell
.venv\Scripts\python scripts/release.py
```

Muestra el host de la base: comprueba que sea el de Neon. Repite este paso cada vez que haya migraciones nuevas; en Vercel no se ejecutan solas.

## 3. Proyecto API

Importa el repo en Vercel con Root Directory en la raíz y añade estas variables (entorno Production):

| Variable | Valor |
|---|---|
| `SECRET_KEY` | obligatoria, 32 caracteres o más |
| `DATABASE_URL` | obligatoria, la cadena pooled de Neon |
| `APP_ENV` | `production` |
| `CORS_ORIGINS` | lista JSON con la URL de la web: `["https://TU-WEB.vercel.app"]` |
| `FRONTEND_URL` | `https://TU-WEB.vercel.app` (enlaces de recuperación) |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USERNAME`, `SMTP_PASSWORD` | datos de tu proveedor de correo |
| `SMTP_STARTTLS` | `true` (normalmente con el puerto 587; no se admite SSL directo del 465) |
| `MAIL_FROM` | remitente autorizado por el proveedor |

No definas `ADS_QA_ENABLED`.

**Traducción (opcional):** con `DEEPL_API_KEY` las publicaciones y comentarios se muestran en el idioma del lector (español o inglés) y cada texto se guarda para no pagarlo dos veces. La clave se crea en la cuenta de DeepL API; las del plan gratuito terminan en `:fx`. Sin la variable no se envía nada a DeepL. Los mensajes privados nunca se envían.

Para generar `SECRET_KEY` y copiarla al portapapeles sin mostrarla:

```powershell
.venv\Scripts\python -c "import secrets; print(secrets.token_urlsafe(48))" | Set-Clipboard
```

Pégala en Vercel y vacía el portapapeles (si usas el historial de Windows, bórralo también):

```powershell
Set-Clipboard -Value " "
```

**Imágenes:** en Storage crea un Blob store **público** y conéctalo al proyecto API (añade `BLOB_READ_WRITE_TOKEN`). Un store privado no sirve. Vuelve a desplegar.

## 4. Proyecto Web

Importa el mismo repo con Root Directory `frontend` y añade:

| Variable | Valor |
|---|---|
| `BACKEND_URL` | `https://TU-API.vercel.app` |
| `NEXT_PUBLIC_API_URL` | cadena vacía |

`NEXT_PUBLIC_API_URL` debe existir y estar vacía; si falta, la web llama a `http://localhost:8000`. Si el panel no admite el valor vacío, no sigas hasta resolverlo.

Ambas se leen al compilar: si cambian, vuelve a desplegar la web.

Cuando conozcas el dominio final de la web, corrige `CORS_ORIGINS` y `FRONTEND_URL` en la API y vuelve a desplegarla. Sin barra final; si no coincide, el inicio de sesión responde "Origen no permitido".

## 5. Primer administrador

Regístrate en la web y después, en la misma terminal del paso 2:

```powershell
$usuario = Read-Host "Usuario que será administrador"
```

```powershell
.venv\Scripts\python scripts/make_admin.py $usuario
```

Al terminar, borra la cadena de la sesión:

```powershell
Remove-Item Env:DATABASE_URL
```

## 6. Comprobar

- `https://TU-API.vercel.app/health` responde `"status": "ok"`.
- En la web: registro, inicio de sesión, recarga de la página, publicación con imagen y recuperación de contraseña.

## Límites

- En Vercel los límites de intentos se cuentan en la base de datos, compartidos entre instancias.
  Falta un CAPTCHA en el registro.
- **Correo:** sin un SMTP real no funciona la recuperación de contraseña.
- **Imágenes:** máximo 4 MB.
- **Plan Hobby:** es para uso no comercial. Revisa los términos vigentes de Vercel antes de publicar, sobre todo si habrá anuncios o ingresos.
- **Previews:** sus URL cambian y no están en `CORS_ORIGINS`; prueba en el dominio de producción. Si reciben las mismas variables, usarían la base real.
