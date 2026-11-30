import { defineConfig, devices } from '@playwright/test';

/** Checks the landing page (../landing), a static site separate from the app, on a phone and on a desktop. */
const PORT = 5485;
const isCI = Boolean(process.env.CI);

export default defineConfig({
  testDir: './e2e-landing',
  fullyParallel: true,
  forbidOnly: isCI,
  reporter: isCI ? [['github']] : 'list',
  use: { baseURL: `http://127.0.0.1:${PORT}` },
  projects: [
    {
      name: 'phone',
      use: { ...devices['Desktop Chrome'], viewport: { width: 390, height: 844 }, hasTouch: true },
    },
    {
      name: 'desktop',
      use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } },
    },
  ],
  webServer: {
    command: `node e2e-landing/serve.mjs ${PORT}`,
    url: `http://127.0.0.1:${PORT}`,
    reuseExistingServer: !isCI,
    timeout: 30_000,
  },
});
