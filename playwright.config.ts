import { recordingStart } from "./tests/recording-time";
import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "tests",
  grep: process.env.RENDER_PACKAGE ? /offline snapshot recording/ : undefined,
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
    cwd: process.env.RENDER_PACKAGE,
    command: process.env.RENDER_PACKAGE ? "npm start" : "npm run dev",
    env: {
      PORT: "5198",
      CATALOGUE: "demo",
      NODE_ENV: "test",
      CAMPUS_TEST_NOW: recordingStart,
    },
    url: "http://127.0.0.1:5198",
    reuseExistingServer: false,
  },
});
