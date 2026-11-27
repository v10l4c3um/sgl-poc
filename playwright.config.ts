import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './tests',
  testMatch: '**/*.spec.ts',
  use: { channel: process.env.PLAYWRIGHT_CHANNEL },
  webServer: [
    { command: 'npm run start:viewer', url: 'http://127.0.0.1:4173' },
    { command: 'npm run start:publisher', url: 'http://127.0.0.1:4174/articles/harbour' },
  ],
});
