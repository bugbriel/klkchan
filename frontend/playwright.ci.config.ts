import { defineConfig } from "@playwright/test";
import base from "./playwright.profile-regression.config";

// Lo que corre GitHub: anuncios, notificaciones, contraseñas, menú de perfil y spoilers.
export default defineConfig({
  ...base,
  testMatch: ["ads*.spec.ts", "notifications.spec.ts", "z-notification-certification.spec.ts", "login-password.spec.ts", "profile-menu.spec.ts", "profile-menu-certification.spec.ts", "spoilers.spec.ts", "comments.spec.ts", "session-load.spec.ts", "profiles.spec.ts", "mentions-and-photos.spec.ts", "pins-images.spec.ts", "language.spec.ts", "chat.spec.ts", "translation.spec.ts", "menu.spec.ts", "responsive.spec.ts"],
  // Las pruebas leen la web en español; el inglés tiene la suya.
  use: { ...base.use, locale: "es-DO" },
  retries: process.env.CI ? 1 : 0,
  reporter: "line",
});
