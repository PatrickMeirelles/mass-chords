import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';
import { APP_NAME, APP_SHORT_NAME } from './shared/app';

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      strategies: 'injectManifest',
      srcDir: 'src',
      filename: 'sw.ts',
      registerType: 'prompt',
      injectRegister: false, // registered by src/offline/register.ts
      // Cloudflare Access protects the whole host: the manifest must be fetched with cookies.
      useCredentials: true,
      manifest: {
        name: APP_NAME,
        short_name: APP_SHORT_NAME,
        description: 'Cifras e repertório das Missas, também sem internet.',
        lang: 'pt-BR',
        start_url: '/missas',
        scope: '/',
        display: 'standalone',
        orientation: 'any',
        background_color: '#fafaf7',
        theme_color: '#7a4b16',
        icons: [
          { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: '/icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      injectManifest: {
        // Everything Modo Missa needs offline, including the lazy pdf.js chunk and its worker.
        globPatterns: ['**/*.{js,mjs,css,html,svg,ico,woff2}'], // manifest + its icons are added by the plugin
        maximumFileSizeToCacheInBytes: 3 * 1024 * 1024,
      },
      devOptions: { enabled: false },
    }),
  ],
  build: {
    // pdf.js (~500 kB) is a lazy chunk loaded only by Modo Missa.
    chunkSizeWarningLimit: 600,
  },
  server: {
    // `npm run dev:api` serves the Pages Functions on :8788.
    proxy: { '/api': 'http://localhost:8788' },
  },
});
