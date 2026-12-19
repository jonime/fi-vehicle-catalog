import { defineConfig } from '@playwright/test';

const origin = 'http://127.0.0.1:4173';

export default defineConfig({
  testDir: './test',
  use: { browserName: 'chromium', baseURL: origin },
  webServer: [
    {
      command: 'npm run preview -- --base /shop/ --host 127.0.0.1 --port 4173 --strictPort',
      url: `${origin}/shop/`,
    },
    {
      command: 'npm run dev -- --host 127.0.0.1 --port 4174 --strictPort',
      url: 'http://127.0.0.1:4174/',
    },
  ],
});
