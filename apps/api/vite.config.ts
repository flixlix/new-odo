import { defineConfig } from 'vite-plus';

/** Bundles the API with everything it needs into one folder, for Vercel. */
export default defineConfig({
  build: {
    emptyOutDir: true,
    outDir: 'dist',
    rolldownOptions: { output: { entryFileNames: 'index.mjs' } },
    ssr: 'src/vercel.ts',
    target: 'node22',
  },
  ssr: {
    // The first is the database of a laptop, the second an optional speed-up that odo does not install.
    external: ['@electric-sql/pglite', 'pg-native'],
    noExternal: true,
  },
});
