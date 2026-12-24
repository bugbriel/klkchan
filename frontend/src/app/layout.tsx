import SpanishValidation from "@/components/SpanishValidation";
import type { Metadata } from "next";
import { LangProvider } from "@/lib/i18n-client";
import { LANG_SCRIPT, TITLES } from "@/lib/i18n";
import "./globals.css";
import { SITE_URL } from "@/lib/site";
import { AuthProvider } from "@/lib/auth";
import Shell from "@/components/Shell";
import UpdateNotice from "@/components/UpdateNotice";
import { NotificationsProvider } from "@/lib/notifications";
import { PrefsProvider, THEME_SCRIPT } from "@/lib/prefs";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  openGraph: { type: "website", siteName: "KLKChan", locale: "es_DO" },
  title: TITLES.es,
  description: "Comunidades dominicanas: discusión, noticias, denuncias y cultura. Dentro y fuera de la isla.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
        <script dangerouslySetInnerHTML={{ __html: LANG_SCRIPT }} />
      </head>
      <body>
        <LangProvider>
        <SpanishValidation />
        <PrefsProvider>
          <AuthProvider>
            <NotificationsProvider><Shell>{children}</Shell></NotificationsProvider>
            <UpdateNotice />
          </AuthProvider>
        </PrefsProvider>
        </LangProvider>
      </body>
    </html>
  );
}
