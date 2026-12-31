import { defineConfig, devices } from "@playwright/test";
import base from "./playwright.ci.config";

// Firefox y WebKit (Safari), además de Chrome. GitHub los instala antes de correr esto.
export default defineConfig({
  ...base,
  testMatch: "cross-browser.spec.ts",
  use: { ...base.use, channel: undefined },
  projects: [
    { name: "firefox", use: { ...devices["Desktop Firefox"], channel: undefined } },
    { name: "safari", use: { ...devices["Desktop Safari"], channel: undefined } },
    { name: "iphone", use: { ...devices["iPhone 13"], channel: undefined } },
  ],
});
