import { defineConfig } from "@playwright/test";
import base from "./playwright.notifications-regression.config";
export default defineConfig({ ...base, testMatch: ["ads*.spec.ts", "notifications.spec.ts", "z-notification-certification.spec.ts", "profile-menu.spec.ts", "profile-menu-certification.spec.ts"] });
