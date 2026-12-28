import { defineConfig, devices } from "@playwright/test";
import base from "./playwright.ci.config";

const { channel: _channel, ...use } = base.use ?? {};
const servers = Array.isArray(base.webServer) ? base.webServer : [base.webServer!];
export default defineConfig({
  ...base,
  use,
  outputDir: process.env.KLK_SESSION_OUTPUT || "qa-artifacts/session-results",
  webServer: servers.map((server, index) => index === 0 ? {
    ...server,
    env: { ...server.env, KLK_NEXT_DIST_DIR: ".next-production-v3-20261228-session" },
  } : server),
  projects: [
    { name: "chromium", use: { ...devices["Desktop Chrome"] } },
    { name: "firefox", use: { ...devices["Desktop Firefox"] } },
    { name: "webkit", use: { ...devices["Desktop Safari"] } },
    { name: "mobile-chromium", use: { ...devices["Pixel 5"] } },
  ],
});
