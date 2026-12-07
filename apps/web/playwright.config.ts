import { defineConfig } from '@playwright/test';

/** End-to-end smoke tests of the built app (plan 22.1: Playwright). Run: pnpm --filter @hc/web e2e */
export default defineConfig({
  testDir: 'e2e',
  testMatch: '*.e2e.ts', // not *.spec.ts: vitest would pick those up
  timeout: 60_000,
  use: {
    baseURL: 'http://localhost:4174',
    viewport: { width: 1500, height: 850 },
    launchOptions: { args: ['--use-gl=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist'] },
  },
  webServer: { command: 'pnpm exec vite preview --port 4174 --strictPort', port: 4174, reuseExistingServer: !process.env.CI },
  reporter: process.env.CI ? 'github' : 'list',
});
