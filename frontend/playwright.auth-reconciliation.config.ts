import { defineConfig } from "@playwright/test";
import { existsSync } from "node:fs";

export default defineConfig({
  testDir: "./e2e", testMatch: "auth-reconciliation.spec.ts", workers: 1,
  timeout: 60000,
  use: { baseURL: "http://localhost:3100", trace: "off", screenshot: "off", video: "off" },
  retries: 0,
  projects: [
    { name: "chromium", use: { browserName: "chromium" } },
    { name: "firefox", use: { browserName: "firefox" } },
    { name: "webkit", use: { browserName: "webkit" } },
    ...(existsSync("C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe") ? [{ name: "edge", use: { browserName: "chromium" as const, channel: "msedge" } }] : []),
  ],
  webServer: [{
    command: "node node_modules/next/dist/bin/next dev --hostname 127.0.0.1 --port 3100",
    url: "http://localhost:3100", reuseExistingServer: false, timeout: 120000,
    env: { NEXT_PUBLIC_API_URL: "http://localhost:8100", KLK_NEXT_DIST_DIR: ".next-auth-test" },
  }, {
    command: '"..\\.venv\\Scripts\\python.exe" "..\\tests\\auth_playwright_server.py"',
    url: "http://127.0.0.1:8100/health", reuseExistingServer: false, timeout: 120000,
  }],
});
