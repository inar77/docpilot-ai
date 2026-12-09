import { defineConfig, devices } from "@playwright/test";
import { existsSync } from "node:fs";
const chrome = ["C:/Program Files/Google/Chrome/Application/chrome.exe", "/usr/bin/google-chrome", "/usr/bin/chromium"].find(existsSync);
export default defineConfig({
  testDir: "./tests/browser", fullyParallel: false, workers: 1, timeout: 45000,
  use: { baseURL: "http://localhost:3100", headless: true, launchOptions: chrome ? { executablePath: chrome } : {}, trace: "retain-on-failure" },
  projects: [{ name: "desktop", use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 1050 } } }, { name: "mobile", use: { ...devices["iPhone 13"], defaultBrowserType: "chromium" } }],
  webServer: { command: "npm run start", url: "http://localhost:3100/demo", reuseExistingServer: false, timeout: 120000 }
});
