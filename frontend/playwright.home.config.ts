import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./e2e-home",
  testMatch: "home.spec.ts",
  fullyParallel: false,
  workers: 1,
  timeout: 30000,
  use: { baseURL: "http://localhost:3000", channel: "chrome", trace: "retain-on-failure" },
});
