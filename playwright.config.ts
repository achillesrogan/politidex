import { defineConfig } from "@playwright/test";

// Feature flags stay empty here. Each one turns on only when its value is exactly "1".
const closedFlags = [
  "POLITIDEX_DATA=0",
  "POLITIDEX_DEEP_GATE=",
  "POLITIDEX_REQUEST_LIMITS=",
  "POLITIDEX_ALLOW_INDEXING=",
  "POLITIDEX_PEOPLE_INDEX=",
  "POLITIDEX_FOLLOWS=",
  "POLITIDEX_RECORD_COVERAGE=",
  "POLITIDEX_RIGHT_OF_REPLY=",
  "POLITIDEX_ARCHETYPES=",
].join(" ");

export default defineConfig({
  testDir: "tests",
  fullyParallel: false,
  retries: 0,
  reporter: [["list"], ["html", { open: "never" }]],
  use: {
    baseURL: "http://127.0.0.1:4173",
    viewport: { width: 1280, height: 720 },
    trace: "retain-on-failure",
  },
  webServer: {
    command: `${closedFlags} npm run build && ${closedFlags} npx next start -p 4173`,
    url: "http://127.0.0.1:4173",
    reuseExistingServer: !process.env.CI,
    timeout: 300000,
  },
});
