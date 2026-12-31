"use client";
import ConnectedAccounts from "@/components/ConnectedAccounts";
import DeleteAccount from "@/components/DeleteAccount";
import PasswordForm from "@/components/PasswordForm";
import { useI18n } from "@/lib/i18n-client";
import { useAuth } from "@/lib/auth";

export default function AccountSettings() {
  const { user } = useAuth();
  const { t } = useI18n();
  return (
    <>
      {user && <section className="panel" aria-labelledby="account-data">
        <h2 id="account-data" className="text-lg font-bold">{t("Datos de la cuenta")}</h2>
        <dl className="settings-data">
          <div><dt>{t("Usuario")}</dt><dd>@{user.username}</dd></div>
          <div><dt>{t("Correo")}</dt><dd>{user.email}</dd></div>
        </dl>
        <p className="mt-2 text-sm text-muted">{t("Por ahora no se pueden cambiar.")}</p>
      </section>}
      {user && <ConnectedAccounts user={user} />}
      {user?.has_password === false
        ? <p className="panel text-sm text-muted">{t("Entras con Google o Facebook, así que esta cuenta no tiene contraseña.")}</p>
        : <PasswordForm mode="change" />}
      {user && <DeleteAccount user={user} />}
    </>
  );
}
