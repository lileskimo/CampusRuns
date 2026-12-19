import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "tests",
  testMatch: "*.spec.ts",
  timeout: 55000,
  expect: { timeout: 4000 },
  workers: 2,
  use: {
    channel: "chrome",
    baseURL: "http://127.0.0.1:5198",
    screenshot: "only-on-failure",
    actionTimeout: 5000,
  },
  webServer: {
    command: "npm run dev",
    env: { PORT: "5198", CATALOGUE: "demo" },
    url: "http://127.0.0.1:5198",
    reuseExistingServer: false,
  },
});
