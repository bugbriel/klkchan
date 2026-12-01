"""Capa de servicios: toda la lógica de negocio, sin depender de FastAPI.

Reglas de la capa:
- reciben una `Session` y objetos de dominio; devuelven modelos o valores simples;
- lanzan errores de `app.core.errors` (no `HTTPException`);
- la serialización a esquemas de salida vive en `presenters.py`.
"""
