# KLKChan — frontend

Next.js 15 (App Router) + TypeScript + Tailwind CSS 4. Consume la API de `../` (FastAPI).

## Ejecutar

```powershell
npm install
copy .env.example .env.local     # NEXT_PUBLIC_API_URL=http://localhost:8000
npm run dev                      # http://localhost:3000
```

El backend debe estar corriendo en el puerto 8000 (ver el README de la raíz).

## Pantallas

Inicio (todo KLK / mis comunidades), Explorar, Comunidades (buscar y filtrar por tema, provincia
o diáspora), Comunidad, Publicación con comentarios anidados, Etiquetas, Perfil con nivel e
insignias, Crear comunidad, Publicar (con imagen y modo anónimo), Notificaciones, Entrar y Registro.

## Identidad visual

Estilo "sticker": bordes y sombras sólidas, colores de la bandera (azul, rojo) con amarillo sol
sobre fondo papel cálido. Los autores anónimos se ven como `🎭 Anon-xxxxxx`.

## Notas

- Si usas Node 26 y el alias `@/` falla, ya está resuelto en `next.config.mjs`.
- Requiere TypeScript 6 (Next 15 no soporta TypeScript 7).
