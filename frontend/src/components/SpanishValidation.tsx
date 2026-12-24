"use client";
import { useI18n } from "@/lib/i18n-client";
import { useEffect } from "react";

type Field = HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement;
type T = (text: string, vars?: Record<string, string | number>) => string;

/** Mensaje para cada tipo de error de validación del navegador. */
function message(el: Field, t: T): string {
  const v = el.validity;
  const type = el instanceof HTMLInputElement ? el.type : el instanceof HTMLSelectElement ? "select" : "text";
  if (v.valueMissing) {
    if (type === "checkbox") return t("Marca esta casilla para continuar.");
    if (type === "radio") return t("Elige una de las opciones.");
    if (type === "select") return t("Elige una opción de la lista.");
    if (type === "file") return t("Elige un archivo.");
    return t("Completa este campo.");
  }
  if (v.typeMismatch) {
    if (type === "email") return t("Escribe un correo válido, por ejemplo nombre@correo.com.");
    if (type === "url") return t("Escribe una dirección web válida que empiece con https://");
    return t("El valor no tiene el formato correcto.");
  }
  if (v.tooShort) return t("Usa al menos {min} caracteres (ahora tienes {now}).", { min: (el as HTMLInputElement).minLength, now: el.value.length });
  if (v.tooLong) return t("Usa como máximo {max} caracteres.", { max: (el as HTMLInputElement).maxLength });
  if (v.patternMismatch) return el.title || t("El formato no es válido.");
  if (v.rangeUnderflow) return t("El valor debe ser {min} o más.", { min: (el as HTMLInputElement).min });
  if (v.rangeOverflow) return t("El valor debe ser {max} o menos.", { max: (el as HTMLInputElement).max });
  if (v.stepMismatch || v.badInput) return t("Escribe un valor válido.");
  return t("Revisa este campo.");
}

/** Sustituye los avisos nativos del navegador por unos en el idioma de la web. */
export default function SpanishValidation() {
  const { t } = useI18n();
  useEffect(() => {
    const isField = (t: EventTarget | null): t is Field =>
      t instanceof HTMLInputElement || t instanceof HTMLTextAreaElement || t instanceof HTMLSelectElement;
    const onInvalid = (e: Event) => {
      if (!isField(e.target)) return;
      e.target.setCustomValidity("");
      // Si el valor se corrigió por código, ya es válido: no volver a marcarlo.
      if (!e.target.validity.valid) e.target.setCustomValidity(message(e.target, t));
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
  }, [t]);
  return null;
}
