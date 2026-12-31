"use client";
import Link from "next/link";
import { useI18n } from "@/lib/i18n-client";
import Icon from "./Icon";

/** Marco de las pantallas de entrar y registrarse. */
export default function AuthCard({ title, children }: { title: string; children: React.ReactNode }) {
  const { t } = useI18n();
  return (
    <div className="auth">
      <aside className="auth-side" aria-label={t("Qué es KLKChan")}>
        <p className="auth-slogan">{t("Aquí se habla de todo")}</p>
        <ul>
          <li><Icon name="communities" />{t("Comunidades de tu provincia, de la diáspora y por tema.")}</li>
          <li><Icon name="mask" />{t("Publica en anónimo donde la comunidad lo permite.")}</li>
          <li><Icon name="comment" />{t("Comenta, vota, guarda y chatea.")}</li>
        </ul>
      </aside>
      <div className="auth-main">
        <h1 className="font-display text-2xl">{title}</h1>
        {children}
        <p className="auth-legal">
          <Link href="/rules">{t("Reglas de KLKCHAN")}</Link>
          <Link href="/privacy">{t("Política de privacidad")}</Link>
        </p>
      </div>
    </div>
  );
}
