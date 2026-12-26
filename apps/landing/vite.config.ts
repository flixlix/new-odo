import { defineConfig } from 'vite-plus';

export default defineConfig({
  build: { target: 'es2023' },
  preview: { port: 5174 },
  server: { port: 5174 },
});
