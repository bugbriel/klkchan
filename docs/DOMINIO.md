# Poner KLKChan en klkchan.com

Todo esto se hace en los paneles de Vercel y Google. En el código no hay que cambiar nada:
la web toma sola la dirección del dominio principal.

## 1. Comprar y conectar

1. Vercel → proyecto `klkchan` → **Settings → Domains**.
2. Añade `klkchan.com` y cómpralo ahí (US$11.90 al año al 30/12/2026). Así el DNS queda
   configurado solo. Si lo compras en otra parte, copia en tu proveedor los registros DNS que
   muestre esa misma pantalla.
3. Añade también `www.klkchan.com`.
4. Deja **`klkchan.com` como principal** y redirige `www.klkchan.com` hacia él. Vercel suele
   proponer lo contrario.
5. Cuando `klkchan.com` ya abra, edita `klkchan.vercel.app` y redirígelo a `klkchan.com`.

## 2. Volver a desplegar

**Deployments → último despliegue → Redeploy.** Hasta entonces los enlaces compartidos, el
mapa del sitio y la vuelta desde Google siguen usando la dirección anterior.

Si tienes definidas `FRONTEND_URL` o `CORS_ORIGINS` en las variables de Vercel, cámbialas a
`https://klkchan.com` o bórralas.

## 3. Google y Facebook

Añade la dirección nueva en los clientes (puedes dejar también la antigua):

- `https://klkchan.com/api/v1/auth/oauth/google/callback`
- `https://klkchan.com/api/v1/auth/oauth/facebook/callback`

## 4. Qué notarán las personas

- Tendrán que iniciar sesión una vez: las sesiones son de cada dirección.
- Los enlaces antiguos siguen funcionando gracias a la redirección del paso 1.

## Antes de cobrar anuncios

El plan gratis de Vercel (Hobby) es solo para uso personal o no comercial. Si la web va a
ganar dinero, hay que pasar al plan Pro.

## Después

Un correo del dominio (por ejemplo `contacto@klkchan.com`) para la política de privacidad y
para enviar los códigos de registro y de recuperación de contraseña.
