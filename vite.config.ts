import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Base relativa: el build se puede servir desde cualquier subcarpeta de un hosting estático con HTTPS.
export default defineConfig({
  base: './',
  plugins: [react()],
  worker: { format: 'es' },
  server: {
    proxy: { '/api': 'http://127.0.0.1:8787' },
  },
  build: { target: 'es2022', sourcemap: true },
});
