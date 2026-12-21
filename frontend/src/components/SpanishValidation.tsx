"use client";
import { useEffect } from "react";

type Field = HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement;

/** Mensaje en español para cada tipo de error de validación del navegador. */
function message(el: Field): string {
  const v = el.validity;
  const type = el instanceof HTMLInputElement ? el.type : el instanceof HTMLSelectElement ? "select" : "text";
  if (v.valueMissing) {
    if (type === "checkbox") return "Marca esta casilla para continuar.";
    if (type === "radio") return "Elige una de las opciones.";
    if (type === "select") return "Elige una opción de la lista.";
    if (type === "file") return "Elige un archivo.";
    return "Completa este campo.";
  }
  if (v.typeMismatch) {
    if (type === "email") return "Escribe un correo válido, por ejemplo nombre@correo.com.";
    if (type === "url") return "Escribe una dirección web válida que empiece con https://";
    return "El valor no tiene el formato correcto.";
  }
  if (v.tooShort) return `Usa al menos ${(el as HTMLInputElement).minLength} caracteres (ahora tienes ${el.value.length}).`;
  if (v.tooLong) return `Usa como máximo ${(el as HTMLInputElement).maxLength} caracteres.`;
  if (v.patternMismatch) return el.title || "El formato no es válido.";
  if (v.rangeUnderflow) return `El valor debe ser ${(el as HTMLInputElement).min} o más.`;
  if (v.rangeOverflow) return `El valor debe ser ${(el as HTMLInputElement).max} o menos.`;
  if (v.stepMismatch) return "Escribe un valor válido.";
  if (v.badInput) return "Escribe un valor válido.";
  return "Revisa este campo.";
}

/** Sustituye los avisos nativos del navegador (que salen en inglés u otro idioma) por español. */
export default function SpanishValidation() {
  useEffect(() => {
    const isField = (t: EventTarget | null): t is Field =>
      t instanceof HTMLInputElement || t instanceof HTMLTextAreaElement || t instanceof HTMLSelectElement;
    const onInvalid = (e: Event) => {
      if (!isField(e.target)) return;
      e.target.setCustomValidity("");
      // Si el valor se corrigió por código, ya es válido: no volver a marcarlo.
      if (!e.target.validity.valid) e.target.setCustomValidity(message(e.target));
    };
    const clear = (e: Event) => { if (isField(e.target)) e.target.setCustomValidity(""); };
    document.addEventListener("invalid", onInvalid, true);
    document.addEventListener("input", clear, true);
    document.addEventListener("change", clear, true);
    return () => {
      document.removeEventListener("invalid", onInvalid, true);
      document.removeEventListener("input", clear, true);
      document.removeEventListener("change", clear, true);
    };
  }, []);
  return null;
}
