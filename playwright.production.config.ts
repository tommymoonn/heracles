import { defineConfig } from '@playwright/test'

import browserConfig from './playwright.config'

// Exercise the existing dist artifact, with real production adapters, at the
// repository's Pages path. This server must never rebuild its input.
export default defineConfig({
  ...browserConfig,
  testDir: './e2e/production',
  testIgnore: [],
  outputDir: 'test-results/production',
  reporter: [
    ['list'],
    ['html', { open: 'never', outputFolder: 'playwright-report/production' }],
  ],
  use: { ...browserConfig.use, baseURL: 'http://127.0.0.1:4174/heracles/' },
  webServer: {
    command:
      'pnpm run preview --base /heracles/ --host 127.0.0.1 --port 4174 --strictPort',
    url: 'http://127.0.0.1:4174/heracles/',
    reuseExistingServer: false,
  },
})
