import { defineConfig } from '@playwright/test';

/** Needs the running backend. Starts the three apps itself, unless they run already. */
export default defineConfig({
  testDir: 'e2e',
  timeout: 120_000,
  expect: { timeout: 20_000 },
  workers: 2,
  fullyParallel: true,
  reporter: [['list']],
  use: { actionTimeout: 20_000, trace: 'retain-on-failure', viewport: { width: 390, height: 844 } },
  webServer: [
    { command: 'pnpm dev:customer', url: 'http://localhost:5173', reuseExistingServer: true },
    { command: 'pnpm dev:driver', url: 'http://localhost:5174', reuseExistingServer: true },
    { command: 'pnpm dev:admin', url: 'http://localhost:5175', reuseExistingServer: true },
  ],
});
