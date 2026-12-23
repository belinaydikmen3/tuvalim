import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './tests',
  testMatch: '**/*.spec.js',
  use: { baseURL: 'http://127.0.0.1:4173', viewport: { width: 1440, height: 900 }, timezoneId: 'Europe/Istanbul', locale: 'tr-TR' },
  webServer: { command: 'npm run dev', url: 'http://127.0.0.1:4173', reuseExistingServer: true },
  reporter: 'list',
  expect: { toHaveScreenshot: { maxDiffPixelRatio: 0.015 } }
});
