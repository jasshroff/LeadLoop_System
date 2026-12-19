import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    strictPort: true,
    // Same-origin in development, so the session cookie works without CORS.
    // Keeping the original Host lets the API recognise network addresses (npm run dev:lan).
    proxy: {
      '/api': { target: process.env.API_PROXY_TARGET || 'http://127.0.0.1:4000', changeOrigin: false },
    },
  },
  test: { environment: 'jsdom', setupFiles: './tests/setup.js' },
});
