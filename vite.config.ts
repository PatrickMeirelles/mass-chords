import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react()],
  build: {
    // pdf.js (~500 kB) is a lazy chunk loaded only by Modo Missa.
    chunkSizeWarningLimit: 600,
  },
  server: {
    // `npm run dev:api` serves the Pages Functions on :8788.
    proxy: { '/api': 'http://localhost:8788' },
  },
});
