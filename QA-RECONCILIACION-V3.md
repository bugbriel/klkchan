# QA — Reconciliación Identidad Dominicana v3

Fecha: 27 de diciembre de 2026. Base: `origin/main` `2f6d978`. Rama: `feat/dominican-ui-messages-v3`. Estado: **NO-GO; certificación en curso**.

El informe y los inventarios v2 se conservaron. Sus 23/40 casos y 2/16 criterios aprobados son evidencia histórica sobre otra base, no resultados de v3. La copia de recuperación de v2 contiene el parche binario, los 13 archivos nuevos, el estado y hashes SHA-256. El parche pasó `git apply --reverse --check` sobre el worktree original.

## Reconciliación

Los cinco commits de Gabriel incorporan menús de acciones y pluralización, autenticación y contraseñas, ajustes de anuncios y privacidad, vistas responsive y sus pruebas. Se conservaron los cambios v2 de errores seguros, navegación 404, retorno de autenticación, conectividad, carga, hidratación e internacionalización.

Los conflictos de tres vías fueron `playwright.ci.config.ts`, `Comments.tsx` y `ProfileCard.tsx`. Se incluyeron las dos familias de pruebas en CI; las acciones permanecen en el menú y editar/responder respetan el estado de solo lectura; se utiliza la pluralización incorporada en main. Una traducción `punto` duplicada, detectada por TypeScript tras la fusión automática, se unificó. Las pruebas de edición y eliminación se adaptaron al menú.

Las suites de Gabriel aportan evidencia parcial a 036 (teclado), 038 (móvil) y 039 (escritorio). No cubren por sí mismas la totalidad de mensajes, temas y accesibilidad exigidos. Los ajustes de contraseñas pueden ayudar a 034; todavía falta revisión lingüística completa. La concatenación intermitente al editar sigue en investigación; una aserción de preparación no demuestra su causa.

## Matriz de 40 casos sobre v3

P = pendiente; A = aprobado con la evidencia v3 descrita en la continuación del 28 de diciembre. Los alcances detallados y la evidencia histórica están en `QA-INFORME-IDENTIDAD-DOMINICANA-V2.md`.

| Caso | Alcance | v3 |
|---|---|---|
| 001 | 404 y recarga | A |
| 002 | 404 a inicio | A |
| 003 | 404 a comunidades | A |
| 004 | Error boundary real | A |
| 005 | Recuperación del error | A |
| 006 | Secretos en errores | A |
| 007 | Evento offline | A |
| 008 | Aviso offline | A |
| 009 | Reconexión | A |
| 010 | Conservación de borradores | P |
| 011 | Aviso único | A |
| 012 | 500 distinto de offline | A |
| 013 | Notificaciones vacías | A |
| 014 | Filtro vacío | A |
| 015 | Sincronización de notificaciones | A |
| 016 | Comentarios y retorno tras login | A |
| 017 | Primer comentario | A |
| 018 | Comunidad archivada | A |
| 019 | Búsqueda vacía y acciones | A |
| 020 | Búsqueda con resultados | A |
| 021 | Búsqueda inicial vacía | A |
| 022 | Error de búsqueda | A |
| 023 | Confirmación de publicación | A |
| 024 | Fallo sin confirmación | A |
| 025 | Confirmación sin duplicación | A |
| 026 | Carga en todas las áreas | P |
| 027 | Skeleton y texto | P |
| 028 | Feed, filtros y carga | P |
| 029 | Error y reintento de paginación | A |
| 030 | Acción y desplazamiento | A |
| 031 | Mantenimiento y callback | P |
| 032 | Mantenimiento no permanente | P |
| 033 | Reutilización del catálogo | P |
| 034 | Lenguaje de autenticación | P |
| 035 | Lenguaje de pagos | P |
| 036 | Teclado y foco | P |
| 037 | Contraste | P |
| 038 | Móvil | P |
| 039 | Escritorio | P |
| 040 | Tema oscuro | P |

## Criterios sobre v3

| Criterio | Estado y evidencia |
|---|---|
| AC-01 Catálogo | Pendiente: auditoría integral. |
| AC-02 Consistencia | Pendiente: revisión integral. |
| AC-03 404 | Aprobado: `not-found-v2.spec.ts` en los cuatro navegadores e idiomas. |
| AC-04 Error boundary | Aprobado: error sintético de render con marcador privado, mensaje, acción y recuperación en dos idiomas y cuatro navegadores. |
| AC-05 Conectividad | Pendiente: repetir y completar formularios. |
| AC-06 Comentarios | Pendiente: repetir alcance e investigar intermitencia. |
| AC-07 Confirmación | Pendiente: repetir en v3. |
| AC-08 Carga | Pendiente: completar áreas. |
| AC-09 Feed | Pendiente: completar combinaciones. |
| AC-10 Mantenimiento | Pendiente: modo de solo lectura real probado; falta verificar su equivalencia con el estado y callback originales de mantenimiento. |
| AC-11 Lenguaje sensible | Pendiente: revisión completa. |
| AC-12 Accesibilidad | Pendiente: cobertura integral y contraste. |
| AC-13 Responsive | Pendiente: todos los mensajes y temas. |
| AC-14 Regresión | Pendiente: ejecutar y cubrir casos originales. |
| AC-15 Tipos y build | Aprobado: TypeScript y build QA de producción en v3. |
| AC-16 Dos regresiones completas | Pendiente: no realizadas sobre versión final. |

## Comprobaciones iniciales

- Backend SQLite QA: **221/221** (`python -m pytest -q`) en dos ejecuciones; PostgreSQL no se ejecutó.
- Unitarias frontend: **43/43** en dos ejecuciones.
- `tsc --noEmit` y build QA de producción: aprobados una vez después de resolver la clave duplicada.
- Playwright CI dirigido: **6/6**, `comments.spec.ts`, `menu.spec.ts` y `responsive.spec.ts`. Los recorridos seleccionados pasaron en Chromium; no sustituyen los criterios completos ni demuestran la causa de la intermitencia.
- CI exploratoria: **95/95**. La prueba de comunidad archivada cambió durante esa ejecución para comprobar el menú nuevo; por eso esta pasada no cuenta como una de las dos regresiones finales.
- Primera matriz multinavegador exploratoria: **83/84**; en WebKit, el callback de una ruta interceptada seguía usando `page.evaluate` al terminar la prueba de reconexión. La traza se conserva en `frontend/qa-artifacts/v3-offline-webkit-before/`. Se añadió espera explícita de las rutas pendientes y el caso pasó **5/5** repeticiones dirigidas en WebKit. Falta repetir la matriz completa. La primera matriz se ejecutó mientras se modificaba la prueba y no es una regresión final.
- La primera CI con las pruebas actualizadas se interrumpió a solicitud del usuario, después de iniciar 67 de 95 casos; no cuenta como pasada completa. Para continuar, ejecutar CI y la matriz multinavegador completas sobre la versión final y después repetir la regresión completa; quedan además los alcances originales pendientes documentados arriba.
- La certificación actual es **1/16 criterios (6,25 %)**; 40/40 casos permanecen pendientes en esta matriz hasta evaluar evidencia v3. Los resultados de v2 no se suman.

## Continuación — 28 de diciembre de 2026

La referencia local `origin/main` y HEAD siguen en `2f6d978`. El usuario informó que su retesting público confirmó contadores 0, 1 y 3, singular/plural en español e inglés, punto singular, búsqueda sin resultados y 404 con retorno a inicio. Es evidencia complementaria informada, no una ejecución independiente ni una certificación de v3.

### Investigación de edición de comentarios

La traza histórica `comment-reload-chromium-before/trace.zip` contiene el original `Texto QA sin traducir ñ`; el PATCH enviado desde el cliente contenía `Texto QA sin traducir ñTexto editado QA ñ`. Tanto la respuesta de la API como las lecturas posteriores contenían exactamente esa concatenación. Por tanto, la concatenación existía antes de enviar el PATCH; los datos no permiten atribuirla a la persistencia del servidor. La traza muestra una operación Playwright `fill` sobre el editor, que en ese momento no figuraba con la clase de foco; no prueba por sí sola qué desplazó la selección ni si es un defecto del producto o de la automatización.

Se añadió una prueba que crea datos sintéticos y registra original, edición, contenido del editor, payload, respuesta y recarga. Selecciona y reemplaza mediante teclado sin esperas temporizadas. Pasó **12/12**, tres ejecuciones en cada navegador, antes de añadir almacenamiento persistente de la evidencia. Estos pases no reproducen el fallo histórico ni establecen su causa; sigue abierto. La prueba conserva además los registros en `frontend/qa-artifacts/comment-edit-evidence/` durante las siguientes ejecuciones.

### Evidencia v3 y estado actual

- Matriz de cuatro navegadores: **88/88**, con el caso de reconexión de WebKit y la edición instrumentada. El conjunto anterior no incluía la prueba de error boundary añadida después.
- `error-boundary-v3.spec.ts`: **8/8** en español e inglés en los cuatro navegadores. Provoca un error real de renderizado con un marcador privado en el propio error, verifica el mensaje, que el marcador no aparezca en el DOM, el enlace de inicio y la recuperación con reintento. Se incorporó a las configuraciones CI y multinavegador.
- Casos 001–003: `not-found-v2.spec.ts`; 004–006: `error-boundary-v3.spec.ts`; 007–009, 011–012, 018–025 y 029–030: `identity-functional.spec.ts`; 013–014: `identity-notification-empty.spec.ts`; 015: suite de notificaciones en la CI exploratoria 95/95; 016–017: `comments.spec.ts`. Salvo la CI exploratoria, las pruebas citadas pasaron en la matriz de cuatro navegadores o en la prueba dirigida de ocho ejecuciones.
- **26/40 casos aprobados; 14 pendientes**: 010, 026–028, 031–040. Se mantienen **3/16 criterios aprobados (18,75 %)**: AC-03, AC-04 y AC-15. La evidencia es de esta base, pero todavía no constituye dos regresiones consecutivas de todos los casos.
- Los cinco fallos históricos se mantienen sin certificación individual definitiva: la CI exploratoria de v3 incluye las suites de campañas, menú de perfil, avatar y notificaciones, pero no se ha demostrado que cada uno reproduzca exactamente el escenario histórico. La concatenación de comentarios sigue abierta independientemente.
- Primera regresión parcial del 28 de diciembre: backend **221/221** (SQLite; `frontend/qa-artifacts/v3-backend-20261228-1.xml`), unitarias **43/43**, TypeScript y build de producción aprobados, CI **98/98** (`frontend/qa-artifacts/v3-ci-20261228-1.log`) y matriz **96/96** (`frontend/qa-artifacts/v3-multibrowser-20261228-1.log`). La matriz incluyó reconexión WebKit y error boundary. No se considera regresión final completa: siguen pendientes 14 casos originales y, después de esa ejecución, se amplió la prueba de edición para reproducir también el `fill` inmediato de la traza histórica.
- La acción histórica `fill` inmediata pasó **10/10 en Chromium**, con payload, respuesta y recarga exactos. La intermitencia sigue sin causa demostrada.
- Rectificación: sí existe una restricción operativa integrada, `read_only`, controlada desde ajustes administrativos y mostrada por `SiteBanner`. `read-only-v3.spec.ts` pasó **4/4**: activación y desactivación desde la interfaz, aviso, bloqueo de publicaciones y comentarios del usuario, excepción de administrador y restauración. Esto complementa `tests/api/test_settings.py`. No se ha demostrado que sea equivalente al componente de mantenimiento con callback original, por lo que 031, 032 y AC-10 siguen pendientes.
- La primera matriz del candidato ampliado terminó **103/104** (`frontend/qa-artifacts/v3-candidate-multibrowser-1.log`): WebKit no abrió el editor tras pulsar «Editar». La traza conservada en `frontend/qa-artifacts/v3-edit-menu-webkit-before/` muestra que el editor superior redujo su altura durante el clic y desplazó el menú. Se reservó una altura coherente durante la carga del módulo y la inicialización del editor, según el número de filas. La prueba `editor-layout-v3.spec.ts` bloquea el módulo hasta observar el marcador, mide el menú antes y después de su carga y abre la edición; pasó **4/4** en los cuatro navegadores. Este defecto de desplazamiento es distinto de la concatenación histórica y no demuestra su causa. La modificación de producto invalida como regresión final las pasadas anteriores; deben repetirse las suites sobre la nueva versión.
- Tras el ajuste, la combinación de estabilidad del menú y edición mediante teclado y `fill` pasó **24/24** (dos por escenario y navegador; `frontend/qa-artifacts/v3-editor-fix-focused.log`). Las comprobaciones completas posteriores a este cambio aún están pendientes.
- Las suites históricas de campañas, perfil, avatar y notificaciones pasaron **28/28** (`frontend/qa-artifacts/v3-historical-suites-20261228.log`); se restauraron el GIF sintético y la espera del retorno tras login presentes en la suite alineada. Campañas usa la misma prueba que el worktree alineado. Las pruebas de perfil y notificaciones se adaptaron a la interfaz actual; falta identificar con precisión las dos fallas de sincronización originales antes de declararlas cerradas individualmente.

| Falla histórica | Resultado en v3 | Estado |
|---|---|---|
| Revisión de campañas | Flujo de campaña y panel de administración aprobados en las suites históricas; la navegación del menú fue modificada en main. | Parcial: falta reconciliar la secuencia exacta del caso original con el nuevo menú. |
| Menú de perfil y foco | Retorno tras login y recorrido completo de teclado aprobados con el menú actual. | Parcial: se preserva la adaptación por la nueva opción de edición. |
| Actualización de avatar | Carga GIF sintético, actualización del perfil, imagen visible y alternativa al fallar la carga aprobadas. | Reproducida y aprobada en QA. |
| Sincronización de notificaciones 1 | Flujo, lecturas, páginas y panel aprobados en la suite histórica. | Parcial: falta asociar el identificador y pasos originales exactos. |
| Sincronización de notificaciones 2 | Actualización compartida, polling y aislamiento entre sesiones aprobados en la suite histórica. | Parcial: falta asociar el identificador y pasos originales exactos. |

## Continuación de certificación — 28 de diciembre, sesión posterior

El manifiesto `frontend/qa-artifacts/v3-source-manifest-editorfix.txt` coincide con todos sus archivos. La CI posterior al ajuste del editor terminó **101/101** (`frontend/qa-artifacts/v3-editorfix-ci-1.log`); la documentación anterior no había recogido este resultado. La compilación anterior no tiene registro de finalización concluyente: se repitió con `NEXT_PUBLIC_API_URL=http://localhost:8100` y salida aislada `.next-production-v3-20261228-session`, aprobada con 35 páginas (`frontend/qa-artifacts/v3-session-production-build-attempt2.log`). Es una compilación de producción configurada para QA local. El primer intento mediante npm no arrancó por la política de ejecución de PowerShell; se utilizó directamente el ejecutable de Next. Se restauró `tsconfig.json`, que Next había reescrito al añadir la ruta temporal de tipos.

La prueba de comentarios ahora permite dirigir sus registros a un directorio específico; la prueba de contraseñas guarda capturas mediante `testInfo.outputPath`. Son cambios de infraestructura de pruebas, sin cambiar precondiciones ni aserciones, para no sobrescribir evidencias anteriores. `playwright.v3-session.config.ts` ejecuta todos los 101 casos de CI en Chromium, Firefox, WebKit y Pixel 5 (Chromium móvil), con resultados separados por pasada. El cuarto proyecto anterior era Edge, no móvil. El backend de `tests/ads_qa_server.py` crea SQLite y uploads temporales, con cuentas sintéticas; no usa la base local del usuario. El arranque inicial en sandbox falló por acceso al Python del entorno virtual; se cerró el servidor iniciado por ese intento y se reinició con acceso autorizado.

El intento exploratorio `v3-session-matrix-1c.log` se interrumpió al descubrir que ejecutar todos los proyectos juntos compartía una sola base temporal: el escenario de campañas presupone datos iniciales y Chromium ya los había modificado. No cuenta como pasada. `frontend/scripts/run-v3-session.cjs` ejecuta cada navegador en un proceso Playwright distinto, reiniciando los servidores y la base temporal, y separa los archivos de ambas pasadas. Registra el código de salida por ejecución; sus resultados deben evaluarse antes de afirmar un pase.

Resultados parciales de la primera pasada aislada: Chromium **101/101** (`v3-session-pass1-chromium.log`); Firefox **98/101** (`v3-session-pass1-firefox.log`). Firefox falló el pegado sintético de imagen (no apareció «Imagen adjunta»), el foco del menú de perfil y el escenario responsive (timeout de 240 s). Las trazas están en `frontend/qa-artifacts/v3-session-pass1-firefox-results/`. El fallo de pegado usa `ClipboardEvent` sintético y no demuestra por sí solo el comportamiento del portapapeles real. Todos requieren investigación. La matriz no está aprobada.

WebKit terminó **93/101** (`v3-session-pass1-webkit.log`): dos recorridos de teclado de anuncios, control de contraseña por teclado, registro, validación de restablecimiento, foco del menú de perfil, navegación de perfil y responsive. Los recorridos de anuncios no alcanzaron la acción principal con Tab; el caso responsive agotó 240 s. Las trazas están en `frontend/qa-artifacts/v3-session-pass1-webkit-results/`. No se atribuyen todas estas fallas a producto sin investigación adicional.

Pixel 5 / Chromium móvil terminó **100/101** (`v3-session-pass1-mobile-chromium.log`): `profiles.spec.ts` exige una tarjeta dentro de `.desktop-trends`, no visible en el viewport móvil; esa precondición de escritorio no es equivalente a una comprobación móvil. Traza en `frontend/qa-artifacts/v3-session-pass1-mobile-chromium-results/`. Primera matriz ampliada: **392/404**, no aprobada. La segunda pasó a ejecución con bases nuevas.

Segunda pasada: Chromium **101/101** (`v3-session-pass2-chromium.log`), con mensajes `ConnectionResetError` del servidor al cerrarse conexiones, sin fallos de prueba; Firefox **98/101** (`v3-session-pass2-firefox.log`), con los mismos tres escenarios fallidos de la primera pasada; WebKit **93/101** (`v3-session-pass2-webkit.log`), siete fallos coincidentes con la primera, más el caso de login incorrecto, mientras la navegación de perfil pasó; Pixel 5 **100/101** (`v3-session-pass2-mobile-chromium.log`), con la misma expectativa de barra lateral de escritorio. Total **392/404**, no aprobada. Códigos de salida en los archivos `.status.json` correspondientes. Las dos matrices completas se ejecutaron consecutivamente sin cambios de producto y con una base QA nueva por navegador; no son dos pasadas aprobadas y no cierran AC-16.

La prueba de estabilidad del menú pasó en los cuatro perfiles en cada pasada. En las 16 combinaciones de método, perfil y pasada, los registros separados de edición confirman igualdad exacta de texto en editor, payload, respuesta HTTP 200 y recarga. Esto complementa el 24/24 dirigido, pero no demuestra la causa ni resolución definitiva de la concatenación histórica. El manifiesto `v3-source-manifest-session.txt` coincide al finalizar; los servidores QA de los puertos 3100 y 8100 terminaron. Se conservan las ejecuciones exploratorias, trazas y resultados anteriores.

### Reconciliación de los 14 casos pendientes

La fuente recuperada conserva el alcance y las brechas, pero no contiene una ficha completa de precondiciones, pasos y resultados esperados para cada caso. La siguiente tabla no inventa esos detalles: describe la precondición y acción mínima recuperables, y mantiene cada resultado pendiente hasta recuperar o demostrar todo el alcance original.

| Caso | Precondición y acción recuperables | Resultado esperado y evidencia / diferencia | Estado |
|---|---|---|---|
| 010 | Crear borradores en los formularios, desconectar y reconectar. | Conservar los borradores; solo se ha demostrado el buscador. | Parcial |
| 026 | Provocar carga en todas las áreas relevantes. | Mensajes de carga en cada área; cobertura incompleta. | Pendiente |
| 027 | Provocar carga en cada área con skeleton. | Skeleton y texto visibles; comprobados solo en áreas seleccionadas. | Parcial |
| 028 | Feed vacío y con contenido, filtros y carga. | Estado correcto para cada combinación; faltan combinaciones. | Parcial |
| 031 | Activar mantenimiento y ejecutar la acción de reintento. | Estado de mantenimiento y callback; el componente histórico aislado lo demuestra, pero V3 presenta solo un banner sin botón equivalente. | No equivalente |
| 032 | Activar y desactivar mantenimiento. | No permanecer activo después de su finalización; el modo administrativo se restaura, pero no se ha demostrado equivalencia con el estado original. | Parcial |
| 033 | Revisar mensajes en todas las áreas. | Reutilización del catálogo; inventario automático no prueba exhaustividad ni claves dinámicas. | Pendiente |
| 034 | Recorrer autenticación y sus variantes. | Lenguaje sensible consistente; revisión integral pendiente. | Parcial |
| 035 | Recorrer pagos y sus variantes. | Lenguaje sensible consistente; revisión integral pendiente. | Parcial |
| 036 | Navegar los estados con teclado. | Foco visible y orden correcto en todos ellos; pruebas de menú y escenarios seleccionados no cubren todos. | Parcial |
| 037 | Inspeccionar mensajes en ambos temas. | Contraste suficiente en todos los estados; solo se midieron algunos. | Parcial |
| 038 | Recorrer mensajes y acciones en móvil. | Legibilidad, disposición y acciones en todos los estados y temas; cobertura seleccionada. | Parcial |
| 039 | Recorrer mensajes y acciones en escritorio. | Legibilidad, disposición y acciones en todos los estados y temas; cobertura seleccionada. | Parcial |
| 040 | Activar tema oscuro y recorrer estados. | Todos los mensajes y controles legibles y operables; cobertura seleccionada. | Parcial |

**Mantenimiento:** el componente histórico `MaintenanceState` presentaba título, descripción y botón «Volver a intentar» con callback, ejercitado en `.qa-visual-isolated/e2e/isolated.spec.ts`. V3 usa `SiteBanner`, que muestra un estado informativo sin ese botón; `read-only-v3.spec.ts` verifica activación administrativa, restricciones de escritura para usuarios, excepción administrativa y restauración. Estas capacidades operativas adicionales no implementan ni demuestran el callback original. 031 y AC-10 no satisfacen ese criterio; 032 sigue parcial por la diferencia de mecanismo. No se ha cambiado producto para simular equivalencia.

**Concatenación:** la inspección adicional confirma que `EditForm` monta el editor con `autoFocus`, que `RichTextEditor` traduce a `autofocus: "end"`, y que su estado inicial procede del texto original. Esto es compatible con una hipótesis de competencia entre foco/selección y reemplazo inmediato, pero la traza histórica no demuestra el orden de esos eventos. La prueba de `fill` inmediato y la de selección por teclado comprueban editor, PATCH, respuesta y recarga; sus pases no prueban la causa ni garantizan que la carrera haya desaparecido. La incidencia permanece abierta.
