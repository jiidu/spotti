import { defineConfig } from '@playwright/test';

const PORT = 8799;

export default defineConfig({
  testDir: 'e2e',
  outputDir: 'test-results',
  timeout: 60_000,
  expect: { timeout: 15_000 },
  // Drawing is done by the CPU here, so more games at once would only slow each other down.
  fullyParallel: true,
  workers: 3,
  use: {
    baseURL: `http://localhost:${PORT}`,
    viewport: { width: 720, height: 480 },
    launchOptions: {
      args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
    },
  },
  webServer: {
    command: `npm run build && PORT=${PORT} node server/index.js`,
    port: PORT,
    reuseExistingServer: false,
  },
});
