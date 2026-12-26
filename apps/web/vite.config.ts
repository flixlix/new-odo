import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite-plus';

// Keeps the browser's host name, which the API compares with the origin of each request.
const API = { changeOrigin: false, target: 'http://localhost:8787' };

export default defineConfig({
  build: { chunkSizeWarningLimit: 1200, target: 'es2023' },
  plugins: [react(), tailwindcss()],
  preview: { port: 5173, proxy: { '/api': API } },
  worker: { format: 'es' },
  server: { port: 5173, proxy: { '/api': API } },
});
