import { defineConfig } from "@playwright/test";
export default defineConfig({ testDir: "./e2e-policies-real", workers: 1, timeout: 30000,
  use: { baseURL: "http://localhost:3100", channel: "chrome", trace: "off", screenshot: "off", video: "off" } });
