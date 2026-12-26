import { svelte } from '@sveltejs/vite-plugin-svelte'
import tailwindcss from '@tailwindcss/vite'
import type { Plugin } from 'vite'
import { defineConfig } from 'vitest/config'

/**
 * Start downloading Geist, Geist Mono, and the timer's numeral face with the
 * HTML rather than when the app first renders text, so they are usually ready
 * before first paint.
 * Preload the hashed latin files the build emits.
 */
function preloadFonts(): Plugin {
  return {
    name: 'heracles:preload-fonts',
    apply: 'build',
    transformIndexHtml: {
      order: 'post',
      handler(_html, context) {
        const fonts = Object.keys(context.bundle ?? {}).filter((file) =>
          /^assets\/(geist(-mono)?-latin-wght|big-shoulders-latin-opsz)-normal-[\w-]+\.woff2$/.test(
            file,
          ),
        )
        return fonts.map((file) => ({
          tag: 'link',
          attrs: {
            rel: 'preload',
            as: 'font',
            type: 'font/woff2',
            href: `./${file}`,
            crossorigin: '',
          },
          injectTo: 'head',
        }))
      },
    },
  }
}

export default defineConfig({
  base: './',
  plugins: [svelte(), tailwindcss(), preloadFonts()],
  test: { include: ['src/**/*.test.ts'] },
})
