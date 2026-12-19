import type { Metadata } from "next";
import "./globals.css";
import { AuthProvider } from "@/lib/auth";
import Shell from "@/components/Shell";
import { NotificationsProvider } from "@/lib/notifications";

export const metadata: Metadata = {
  title: "KLKChan — Aquí se habla de todo",
  description: "Comunidades dominicanas: discusión, noticias, denuncias y cultura. Dentro y fuera de la isla.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es">
      <body>
        <AuthProvider>
          <NotificationsProvider><Shell>{children}</Shell></NotificationsProvider>
        </AuthProvider>
      </body>
    </html>
  );
}
