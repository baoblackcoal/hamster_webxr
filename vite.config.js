import { defineConfig } from 'vite'
import { gardenDev } from './tools/garden-dev.mjs'

// vison.html 保留早期的入口，浏览器会自动进入 /vision。
export default defineConfig({
  plugins: [{ name: 'garden-dev', configureServer: gardenDev, configurePreviewServer: gardenDev }],
  build: {
    rollupOptions: { input: ['index.html', 'vision.html', 'vison.html', 'vision_mr.html'] },
  },
})
