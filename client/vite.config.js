import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    // Localhost only by default: a network-exposed Vite dev server is an
    // RCE/file-read risk. Opt in explicitly with VITE_DEV_HOST=0.0.0.0 on a
    // trusted network only.
    host: process.env.VITE_DEV_HOST || '127.0.0.1',
    cors: false,
    proxy: {
      '/api': {
        target: 'http://localhost:3001',
        changeOrigin: true
      }
    }
  },
  build: {
    sourcemap: false, // Prevents source code exposure in browser devtools
    minify: 'esbuild', // Heavy minification and identifier mangling
    rollupOptions: {
      output: {
        manualChunks: undefined
      }
    }
  },
  esbuild: {
    drop: process.env.NODE_ENV === 'production' ? ['console', 'debugger'] : []
  }
});
