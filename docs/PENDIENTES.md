# Pendientes de KLKChan

Lista sacada de los errores, mejoras y funciones que anotó [komuni.net](https://komuni.net/), comprobados uno por uno en KLKChan (23-12-2026).

## Errores

| Lo que falló en Komuni | En KLKChan | Estado |
|---|---|---|
| Menciones en las publicaciones | No existían: `@usuario` era texto suelto y no avisaba | Arreglado |
| Buscador de comunidades | Fallaba sin tildes: «san jose» no encontraba San José de Ocoa | Arreglado |
| Imágenes pesadas: el error no se entendía | Una foto de teléfono de más de 4 MB no subía y el aviso no decía por qué | Arreglado |
| (hallado al revisar lo anterior) | Las fotos se guardaban con su ubicación GPS, también en lo anónimo | Arreglado |
| Sistema de puntos / puntos en cero en los listados | Los listados muestran la puntuación real | No pasa |
| NaN en los «me gusta» | No hay cálculo que pueda dar NaN | No pasa |
| 0 miembros en la ficha y en el buscador de comunidades | El conteo sale de las membresías | No pasa |
| Botones de seguir y dejar de seguir | «Unirse»/«Salir» bloquea el doble clic y avisa si falla. No se sigue a personas | No pasa |
| Error al abrir un perfil por una medalla | Las medallas desconocidas no rompen la tarjeta | No pasa |
| La página tardaba 10 segundos | Respuestas de 0,4 s medidas en producción (con el servidor ya despierto) | No pasa |
| Etiquetas de varias palabras | Las etiquetas son `#hashtags`; para varias palabras se usa `#Santo_Domingo` | No aplica |
| Editor de publicaciones | Ya se rehízo (formato visible mientras se escribe) | Hecho |

## Ya añadidas

- Fijar hasta 2 publicaciones por comunidad.
- Pegar o adjuntar una imagen en un comentario.
- Medallas en cada publicación: Bronce (5 puntos), Plata (25), Oro (100) y Conversada (10 comentarios).
- Perfiles con tarjeta, cuentas verificadas e insignias de administrador (dorada) y moderador (roja).
- La web en español o inglés según el navegador, con botón para cambiarlo. El panel de administración, las pantallas de moderación y los textos legales siguen en español.
- Mensajes privados entre dos personas, con aviso de no leídos y bloqueo.
- Traducción de publicaciones y comentarios. **Apagada** hasta poner `DEEPL_API_KEY` (ver `DEPLOY-VERCEL.md`).

## Mejoras y funciones que aún no tenemos

- Avisar a quien denunció cuando se resuelve su denuncia.
- Elegir qué avisos recibir.
- Historial de moderación para los moderadores de cada comunidad (hoy solo lo ven los administradores).
- Imagen propia para cada comunidad.
- Últimos comentarios de la comunidad en su columna.
- Denunciar un mensaje privado (hoy solo se puede bloquear a quien lo manda).
- Que la Política de privacidad hable de los mensajes privados y, antes de activar la traducción, de que el texto público se envía a DeepL.
- Correos con plantilla (depende de contratar el servicio de correo).
- Seguir a otras personas.

## Cómo reportar un error

Di qué estabas haciendo, qué esperabas y qué pasó, y adjunta captura o video si puedes. Antes, mira que no esté ya en esta lista.
