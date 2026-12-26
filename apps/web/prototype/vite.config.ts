import path from 'node:path';

import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite-plus';

// PROTOTYPE, throwaway. `pnpm --filter @odo/web prototype` opens it.
export default defineConfig({
  root: import.meta.dirname,
  base: './',
  build: { chunkSizeWarningLimit: 2000, emptyOutDir: true, outDir: path.join(import.meta.dirname, 'dist') },
  plugins: [react()],
  server: { port: 5180 },
});
