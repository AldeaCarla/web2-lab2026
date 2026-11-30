import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./tests/e2e",
  outputDir: "build/stage10/test-results",
  workers: 1,
  forbidOnly: Boolean(process.env.CI),
  timeout: 90_000,
  use: {
    browserName: "chromium",
    launchOptions: process.env.P25_CHROME ? { executablePath: process.env.P25_CHROME } : {},
  },
  projects: [
    { name: "desktop", use: { viewport: { width: 1440, height: 1020 } } },
    { name: "mobil", use: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true } },
  ],
});
