import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "./e2e-policies", workers: 1, timeout: 30000,
  use: { baseURL: "http://localhost:3100", channel: "chrome", trace: "retain-on-failure" },
});
