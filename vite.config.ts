/// <reference types="vitest/config" />
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  base: './',
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      workbox: { globPatterns: ['**/*.{js,css,html,wasm,svg}'], maximumFileSizeToCacheInBytes: 5_000_000 },
      manifest: {
        name: 'Recall', short_name: 'Recall', theme_color: '#FF9F1C', background_color: '#E9EAEC',
        display: 'standalone', start_url: './', icons: [{ src: 'icon.svg', sizes: 'any', type: 'image/svg+xml' }],
      },
    }),
  ],
  test: { environment: 'node' },
})
