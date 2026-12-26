import { defineConfig } from '@playwright/test'

const url = 'http://127.0.0.1:4173/heracles/'

/** Runs against dist/ as it is, at the path GitHub Pages serves it from. */
export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: 0,
  reporter: 'list',
  use: {
    baseURL: url,
    locale: 'en-US',
    timezoneId: 'UTC',
    colorScheme: 'light',
    reducedMotion: 'reduce',
    viewport: { width: 1280, height: 800 },
    trace: 'retain-on-failure',
  },
  webServer: {
    command:
      'pnpm run preview --base /heracles/ --host 127.0.0.1 --port 4173 --strictPort',
    url,
  },
})
