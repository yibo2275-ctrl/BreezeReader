import { defineConfig } from 'vite'
import uni from '@dcloudio/vite-plugin-uni'

export default defineConfig({
  base: './',
  plugins: [uni()],
  server: {
    port: 5173,
    host: '0.0.0.0',
    watch: {
      ignored: ['**/android/**', '**/*.apk']
    }
  }
})
