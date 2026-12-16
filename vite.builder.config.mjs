import { fileURLToPath, URL } from 'node:url'

import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'

// The front-end builder of com_astroid, built on its own: npm run build:builder
// The result (dist-builder/builder.js and builder.css) goes to assets/vendor/builder/dist of
// astroid-framework. The manager build (vite.config.mjs) does not include it.
export default defineConfig({
  base: './',
  publicDir: false,
  plugins: [
    vue(),
  ],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url))
    }
  },
  build: {
    outDir: 'dist-builder',
    cssCodeSplit: false,
    rollupOptions: {
      input: fileURLToPath(new URL('./src/builder.js', import.meta.url)),
      output: {
        manualChunks: false,
        inlineDynamicImports: true,
        entryFileNames: 'builder.js',
        assetFileNames: (asset) => (asset.names || [asset.name]).some(name => String(name).endsWith('.css')) ? 'builder.css' : '[name].[ext]',
      }
    },
  }
})
