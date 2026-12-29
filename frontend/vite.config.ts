import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  build: {
    // Keep the flags as separate files, inlining them all would bloat the bundle
    assetsInlineLimit: (file) => (file.includes('flag-icons') ? false : undefined),
  },
  server: {
    host: true, // allows access from outside the container
    port: 5173,
    strictPort: true,
    proxy: {
      '/api': {
        target: 'http://api:8000', // Django container name + port
        changeOrigin: true,
        secure: false,
      },
    },
  },
});
