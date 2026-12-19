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
        // Stable vendor chunks: long-lived browser caching across deploys,
        // and heavy division-only libraries (three, MediaPipe) stay out of
        // the initial bundle behind the React.lazy route boundaries in
        // src/App.jsx. App code itself is split by those lazy imports.
        manualChunks(id) {
          if (!id.includes('node_modules')) return undefined;
          if (/[\\/]node_modules[\\/](react|react-dom|scheduler)[\\/]/.test(id)) return 'vendor-react';
          if (id.includes('node_modules/socket.io-client') || id.includes('node_modules/engine.io-client')) return 'vendor-socket';
          if (/[\\/]node_modules[\\/]three[\\/]/.test(id)) return 'vendor-three';
          if (id.includes('node_modules/@mediapipe')) return 'vendor-mediapipe';
          if (id.includes('node_modules/lucide-react')) return 'vendor-icons';
          return undefined;
        }
      }
    }
  },
  esbuild: {
    drop: process.env.NODE_ENV === 'production' ? ['console', 'debugger'] : []
  }
});
