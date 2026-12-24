"use client";
import { useI18n } from "@/lib/i18n-client";
import Icon from "./Icon";

// Sello de cuenta verificada (lo da un administrador desde el panel).
export function VerifiedMark({ size = 16 }: { size?: number }) {
  const { t } = useI18n();
  return (
    <span className="verified-mark" title={t("Cuenta verificada")}>
      <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
        <path fill="currentColor" d="m12 1.5 2.6 2 3.3-.2 1 3.1 2.8 1.8-1.1 3.1 1.1 3.1-2.8 1.8-1 3.1-3.3-.2-2.6 2-2.6-2-3.3.2-1-3.1-2.8-1.8 1.1-3.1-1.1-3.1 2.8-1.8 1-3.1 3.3.2Z" />
        <path d="m7.8 12.2 2.8 2.8 5.6-5.8" fill="none" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      <span className="sr-only">{t("Cuenta verificada")}</span>
    </span>
  );
}

// Etiqueta junto al nombre: administrador del sitio o moderador de la comunidad.
export function RoleBadge({ kind, about }: { kind?: "admin" | "mod" | null; about?: string }) {
  const { t } = useI18n();
  if (!kind) return null;
  return (
    <span className={`badge-role badge-${kind}`} title={t(about ?? (kind === "admin" ? "Administrador de KLKChan" : "Moderador de esta comunidad"))}>
      <Icon name="shield" width={12} height={12} />{kind === "admin" ? "Admin" : "Mod"}
    </span>
  );
}
