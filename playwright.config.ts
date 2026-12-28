import { defineConfig } from '@playwright/test';

const baseURL = 'http://127.0.0.1:4321';
export default defineConfig({
  testDir: './tests',
  use: { baseURL },
  webServer: {
    command: 'npm run preview -- --host 127.0.0.1',
    url: baseURL,
  },
});
