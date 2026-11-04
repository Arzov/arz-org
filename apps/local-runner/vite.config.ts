import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

/**
 * Builds the foreground runner as one ESM file with every dependency inlined, so a person can start it with
 * plain `node` from any directory. It is served by the API and is not a published package.
 */
export default defineConfig({
  root: fileURLToPath(new URL('.', import.meta.url)),
  build: {
    target: 'node24',
    outDir: 'dist',
    emptyOutDir: true,
    minify: false,
    ssr: 'src/cli.ts',
    rolldownOptions: {
      external: [/^node:/],
      output: { entryFileNames: 'runner.mjs', format: 'es' },
    },
  },
  ssr: { noExternal: true },
});
