import { existsSync } from 'node:fs';
import { defineConfig } from '@playwright/test';

// Some machines ship a system Chromium; otherwise use Playwright's own.
const local = '/opt/pw-browsers/chromium';

export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 60_000,
  fullyParallel: true,
  workers: 2,
  use: {
    baseURL: 'http://localhost:4173',
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
    launchOptions: {
      ...(existsSync(local) ? { executablePath: local } : {}),
      args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
    },
  },
  webServer: { command: 'npm run build && npm run preview', port: 4173, reuseExistingServer: true },
});
