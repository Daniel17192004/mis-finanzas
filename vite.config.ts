/// <reference types="vitest/config" />
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  // Rutas relativas: funciona en la raíz de un dominio o en una subcarpeta (GitHub Pages).
  base: './',
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.svg', 'apple-touch-icon.png'],
      manifest: {
        name: 'Olivo · Tu dinero en paz',
        short_name: 'Olivo',
        description: 'Tu presupuesto, gastos y plan para salir de deudas. Todo se guarda en tu teléfono.',
        lang: 'es-EC',
        start_url: './',
        scope: './',
        display: 'standalone',
        orientation: 'portrait',
        background_color: '#151513',
        theme_color: '#151513',
        icons: [
          { src: 'pwa-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'pwa-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'pwa-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,ico,webmanifest,woff2}'],
        navigateFallback: 'index.html',
        navigateFallbackDenylist: [/privacidad/],
        // Solo la raíz es Olivo. Otras apps del mismo dominio (por ejemplo /mide-app/) no deben abrir Olivo.
        navigateFallbackAllowlist: [/^\/(index\.html)?(\?.*)?$/],
      },
    }),
  ],
  build: {
    // Las librerías de gráficos pesan; van en su propio archivo para que las
    // actualizaciones de la app no obliguen a descargarlas de nuevo.
    chunkSizeWarningLimit: 600,
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            { name: 'charts', test: /node_modules[\\/](recharts|d3-|victory-vendor|@reduxjs|immer|reselect|react-redux|decimal\.js|es-toolkit)/ },
            { name: 'exceljs', test: /node_modules[\\/]exceljs/ },
            // Lector de PDF (conciliar con el banco): solo se descarga al usarlo.
            { name: 'pdfjs', test: /node_modules[\\/]pdfjs-dist/ },
            { name: 'vendor', test: /node_modules/ },
          ],
        },
      },
    },
  },
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
  },
})
