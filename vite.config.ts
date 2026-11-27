import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react()],
  server: {
    // `npm run dev:api` serves the Pages Functions on :8788.
    proxy: { '/api': 'http://localhost:8788' },
  },
});
