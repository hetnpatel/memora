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
      strategies: 'injectManifest',
      srcDir: 'src',
      filename: 'sw.ts',
      injectManifest: { globPatterns: ['**/*.{js,css,html,wasm,svg,png,woff2}'], maximumFileSizeToCacheInBytes: 5_000_000 },
      manifest: {
        name: 'Memora', short_name: 'Memora', theme_color: '#121317', background_color: '#E9EAEC',
        display: 'standalone', start_url: './',
        shortcuts: [
          { name: 'Quick 2-min session', short_name: 'Quick 2 min', url: './#/review?min=2', icons: [{ src: 'icon-192.png', sizes: '192x192' }] },
          { name: 'Start a focus block', short_name: 'Focus block', url: './#/review', icons: [{ src: 'icon-192.png', sizes: '192x192' }] },
          { name: 'Insights', url: './#/insights', icons: [{ src: 'icon-192.png', sizes: '192x192' }] },
        ], icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
          { src: 'icon.svg', sizes: 'any', type: 'image/svg+xml' },
        ],
      },
    }),
  ],
  // source maps so errors and audits point at real code (the repository is public anyway)
  build: { sourcemap: true },
  worker: { format: 'es' },
  test: { environment: 'node' },
})
