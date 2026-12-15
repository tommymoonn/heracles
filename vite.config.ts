import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vite'

/**
 * DM Sans uses font-display: optional (no reflow when it arrives late), so it
 * must start downloading with the HTML rather than when React first renders
 * text. Preload the hashed latin files the build emits.
 */
function preloadFonts(): Plugin {
  return {
    name: 'heracles:preload-fonts',
    apply: 'build',
    transformIndexHtml: {
      order: 'post',
      handler(_html, context) {
        const fonts = Object.keys(context.bundle ?? {}).filter((file) =>
          /dm-sans-latin-\d{3}-normal-[\w-]+\.woff2$/.test(file),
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
  plugins: [react(), tailwindcss(), preloadFonts()],
})
