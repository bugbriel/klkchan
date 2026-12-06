import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: false,
  workers: 1,
  timeout: 60000,
  use: {
    baseURL: "http://localhost:3100",
    channel: "chrome",
    trace: "retain-on-failure",
  },
  webServer: [{
    command: "node node_modules/next/dist/bin/next start --hostname 127.0.0.1 --port 3100",
    url: "http://localhost:3100",
    reuseExistingServer: false,
    timeout: 120000,
    env: { KLK_NEXT_DIST_DIR: ".next-ads-test", NEXT_PUBLIC_API_URL: "http://localhost:8100" },
  }, {
    command: process.platform === "win32" ? '"..\\.venv\\Scripts\\python.exe" "..\\tests\\ads_qa_server.py"' : "../.venv/bin/python ../tests/ads_qa_server.py",
    url: "http://127.0.0.1:8100/health",
    reuseExistingServer: false,
    timeout: 120000,
  }],
});
