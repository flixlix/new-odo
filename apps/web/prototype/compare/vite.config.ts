import path from 'node:path';

import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite-plus';

const here = import.meta.dirname;
const SWAP: Record<string, string> = {
  '#web/components/map.tsx': path.join(here, 'map.tsx'),
  '#web/lib/use-media.ts': path.join(here, 'media.ts'),
};

// PROTOTYPE, throwaway. Run ./snapshot.sh first, then `pnpm --filter @odo/web compare`.
export default defineConfig({
  root: here,
  base: './',
  build: { chunkSizeWarningLimit: 3000, emptyOutDir: true, outDir: path.join(here, 'dist'), target: 'es2023' },
  plugins: [
    // The map and the screen size are stand-ins: a recorded map, and a size the page chooses.
    { enforce: 'pre', name: 'stand-ins', resolveId: (id: string) => SWAP[id] },
    react(),
    tailwindcss(),
  ],
  resolve: { dedupe: ['react', 'react-dom'] },
  server: { port: 5181 },
});
