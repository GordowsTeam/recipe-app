import { fileURLToPath } from 'node:url'
import vue from '@vitejs/plugin-vue'
import { quasar } from '@quasar/vite-plugin'
import { defineConfig } from 'vitest/config'

// Quasar no expone su config de Vite a Vitest: aquí solo se replica lo mínimo.
// Los plugins vienen instalados con @quasar/app-vite. El de Quasar resuelve
// `quasar` a su build de cliente y auto-importa los q-* como en la app.
export default defineConfig({
  plugins: [vue(), quasar({ sassVariables: false })],
  resolve: {
    alias: { src: fileURLToPath(new URL('./src', import.meta.url)) },
  },
  test: {
    // jsdom también con `vitest` a secas (igual que yarn test:unit)
    environment: 'jsdom',
    server: { deps: { inline: [/quasar/] } },
  },
})
