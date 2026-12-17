import { defineConfig } from "@playwright/test";
import original from "./playwright.config";

// Keep the developer's existing config intact; quote Windows executable paths.
const servers = Array.isArray(original.webServer) ? original.webServer : original.webServer ? [original.webServer] : [];
export default defineConfig({
  ...original,
  testMatch: "ads*.spec.ts",
  webServer: servers.map((server, i) => i === 1 ? {
    ...server,
    command: process.platform === "win32" ? '"..\\.venv\\Scripts\\python.exe" "..\\tests\\ads_qa_server.py"' : "../.venv/bin/python ../tests/ads_qa_server.py",
  } : server),
});
