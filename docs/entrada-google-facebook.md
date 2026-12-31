# Activar la entrada con Google y Facebook

Los botones aparecen solos cuando el servidor tiene las claves. Sin ellas, entrar y
registrarse funcionan como siempre.

Si ya conectaste el dominio, usa `https://klkchan.com` en las direcciones de abajo (ver
[DOMINIO.md](DOMINIO.md)).

Las claves se escriben **solo en Vercel** (proyecto `klkchan` → Settings → Environment
Variables, entorno Production). Nunca en el repositorio ni en un chat.

## Google

1. Entra en <https://console.cloud.google.com> y crea un proyecto.
2. En **Google Auth Platform** configura la pantalla de consentimiento (usuarios externos).
3. En **Clients** crea un cliente de tipo **Web application**.
4. En **Authorized redirect URIs** pon exactamente:
   `https://klkchan.vercel.app/api/v1/auth/oauth/google/callback`
5. Guarda en Vercel `GOOGLE_CLIENT_ID` y `GOOGLE_CLIENT_SECRET`.
6. Publica la aplicación para que pueda entrar cualquiera, no solo los usuarios de prueba.

## Facebook

1. Entra en <https://developers.facebook.com> → **My Apps** → **Create App**, con el caso de
   uso de inicio de sesión con Facebook.
2. En los ajustes de **Facebook Login**, en **Valid OAuth Redirect URIs**, pon exactamente:
   `https://klkchan.vercel.app/api/v1/auth/oauth/facebook/callback`
3. En **App settings → Basic** pon la política de privacidad
   (`https://klkchan.vercel.app/privacy`) y las instrucciones para borrar datos.
4. Guarda en Vercel `FACEBOOK_APP_ID` y `FACEBOOK_APP_SECRET`.
5. Pasa la aplicación a modo **Live**.

Pendiente antes de publicar la de Facebook: la política de privacidad todavía no dice cómo
pedir el borrado de los datos ni tiene un correo de contacto.

## Después

Vuelve a desplegar en Vercel (Deployments → Redeploy) y abre `/login`: deben verse los botones.

## Cómo se comporta

- Una persona nueva elige su nombre de usuario antes de que se cree la cuenta.
- Si ya existe una cuenta con ese correo, **no** se une sola: entra con su contraseña y conecta
  el proveedor en Ajustes → Cuenta. El registro con correo no verifica direcciones, así que
  unirlas automáticamente permitiría quedarse con la cuenta de otra persona.
- Quien se registra con Google o Facebook no tiene contraseña, y no puede desconectar su única
  forma de entrar.
