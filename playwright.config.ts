import { defineConfig } from "@playwright/test";

const PORT = 3100;

export default defineConfig({
  testDir: "e2e",
  webServer: {
    command: `pnpm build && pnpm exec next start -p ${PORT}`,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: !process.env.CI,
    timeout: 240_000,
  },
  use: { baseURL: `http://localhost:${PORT}` },
  projects: [
    { name: "chromium-360", use: { browserName: "chromium", viewport: { width: 360, height: 800 } } },
    { name: "chromium-390", use: { browserName: "chromium", viewport: { width: 390, height: 844 } } },
    { name: "webkit-360", use: { browserName: "webkit", viewport: { width: 360, height: 800 } } },
    { name: "webkit-390", use: { browserName: "webkit", viewport: { width: 390, height: 844 } } },
  ],
});
