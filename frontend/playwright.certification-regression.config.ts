import { defineConfig } from "@playwright/test";
import base from "./playwright.profile-regression.config";

export default defineConfig({
  ...base,
  testMatch: ["profile-menu.spec.ts", "profile-menu-certification.spec.ts", "notifications.spec.ts", "z-notification-certification.spec.ts"],
  retries: 0,
  use: { ...base.use, trace: "off", screenshot: "off", video: "off" },
});
