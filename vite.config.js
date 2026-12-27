import { defineConfig } from 'vite';

export default defineConfig({
  // Relative asset URLs let the production build run from a subpath.
  base: './',
  server: {
    // Local zero-config dev: `/api/...` reaches the Django backend without
    // exposing any API keys to the browser. Production builds use
    // VITE_API_BASE_URL (see Dockerfile.frontend).
    proxy: {
      '/api': {
        target: process.env.VITE_DEV_API_TARGET || 'http://127.0.0.1:8000',
        changeOrigin: true,
      },
    },
  },
});
