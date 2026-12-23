import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "./tests",
  testMatch: "**/*.spec.ts",
  use: {
    baseURL: process.env.LEAFLOG_URL || "http://localhost:3218",
    viewport: { width: 390, height: 844 },
    launchOptions: { executablePath: process.env.CHROME_PATH },
  },
});
