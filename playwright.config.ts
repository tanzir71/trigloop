import { defineConfig } from '@playwright/test'
export default defineConfig({
  testDir: 'e2e',
  workers: 1,
  timeout: 60000,
  expect: { timeout: 12000 },
  reporter: 'list',
  use: { baseURL: 'http://localhost:46101', headless: true, trace: 'off' },
  webServer: {
    command: 'node scripts/e2e.mjs',
    url: 'http://localhost:46101/api/health',
    timeout: 60000,
    reuseExistingServer: false,
    stdout: 'pipe',
    stderr: 'pipe',
    gracefulShutdown: { signal: 'SIGTERM', timeout: 12000 },
  },
})
