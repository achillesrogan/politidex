import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "tests",
  fullyParallel: false,
  retries: 0,
  use: { baseURL: "http://127.0.0.1:4173" },
  webServer: {
    command: "POLITIDEX_DATA=0 npm run build && POLITIDEX_DATA=0 npx next start -p 4173",
    url: "http://127.0.0.1:4173",
    reuseExistingServer: !process.env.CI,
    timeout: 300000,
  },
});
