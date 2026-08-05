import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'

const helperTarget = 'http://127.0.0.1:8015'
const srcPath = decodeURIComponent(new URL('./src', import.meta.url).pathname).replace(
  /^\/([A-Za-z]:)/,
  '$1'
)

export default defineConfig({
  plugins: [vue()],
  resolve: {
    alias: {
      '@': srcPath
    }
  },
  server: {
    host: '127.0.0.1',
    port: 5176,
    strictPort: true,
    proxy: Object.fromEntries(
      ['/health', '/probe', '/processes', '/process', '/retainer-cache', '/catalog', '/snapshot', '/shutdown'].map(
        (path) => [path, { target: helperTarget, changeOrigin: true }]
      )
    )
  }
})
