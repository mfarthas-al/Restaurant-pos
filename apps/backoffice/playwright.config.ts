import { defineConfig, devices } from '@playwright/test';

// End-to-end tests: a fresh seeded database (pos_e2e), the API on 3100 and Vite on 5174.
const API_PORT = 3100;
const PORT = 5174;

export default defineConfig({
  testDir: './e2e',
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [['list']],
  outputDir: '../../data/e2e-results',
  use: {
    baseURL: `http://127.0.0.1:${PORT}`,
    viewport: { width: 1440, height: 900 },
    trace: 'retain-on-failure',
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } },
    },
  ],
  webServer: [
    {
      command: 'pnpm --filter @pos/api e2e:server',
      url: `http://127.0.0.1:${API_PORT}/v1/me`,
      ignoreHTTPSErrors: true,
      reuseExistingServer: false,
      timeout: 120_000,
      env: { E2E_API_PORT: String(API_PORT), E2E_BACKOFFICE_PORT: String(PORT) },
      stdout: 'pipe',
    },
    {
      command: 'pnpm exec vite',
      url: `http://127.0.0.1:${PORT}/sign-in`,
      reuseExistingServer: false,
      timeout: 60_000,
      env: { API_PORT: String(API_PORT), BACKOFFICE_PORT: String(PORT) },
    },
  ],
});
