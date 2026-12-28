import { defineConfig, devices } from "@playwright/test";
import base from "./playwright.ci.config";

const { channel: _channel, ...sharedUse } = base.use ?? {};

// Subconjunto explícito: no representa toda la matriz de certificación.
export default defineConfig({
  ...base,
  use: sharedUse,
  testMatch: ["api-errors.spec.ts", "comments.spec.ts", "editor-layout-v3.spec.ts", "language.spec.ts", "not-found-v2.spec.ts", "error-boundary-v3.spec.ts", "read-only-v3.spec.ts", "identity-functional.spec.ts", "identity-notification-empty.spec.ts"],
  projects: [
    { name: "chromium", use: { ...devices["Desktop Chrome"] } },
    { name: "firefox", use: { ...devices["Desktop Firefox"] } },
    { name: "webkit", use: { ...devices["Desktop Safari"] } },
    { name: "edge", use: { ...devices["Desktop Edge"], channel: "msedge" } },
  ],
});
