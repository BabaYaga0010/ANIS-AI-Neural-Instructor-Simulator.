import { defineConfig } from '@playwright/test'
export default defineConfig({
  webServer: { command: 'npm run dev -- --port 5173', url: 'http://127.0.0.1:5173', reuseExistingServer: true, timeout: 120000 },
  use: { baseURL: 'http://127.0.0.1:5173', headless: true },
  projects: [{ name: 'chromium', use: { browserName: 'chromium' } }],
})
