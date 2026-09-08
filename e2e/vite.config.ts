import { fileURLToPath } from 'node:url'
import { defineConfig, mergeConfig } from 'vite'
import appConfig from '../vite.config.ts'

// Only browser audio output is replaced. App, runtime, scheduling and storage
// remain production implementations under the normal StrictMode entry point.
export default mergeConfig(
  appConfig,
  defineConfig({
    resolve: {
      alias: {
        './browserRestAlertAudio': fileURLToPath(
          new URL('./support/silentRestAlertAudio.ts', import.meta.url),
        ),
      },
    },
  }),
)
