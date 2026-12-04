import { defineConfig } from 'vite';

// Build bibliothèque : dist/mlsvisio.js (ESM) et dist/mlsvisio.iife.js (balise <script>)
export default defineConfig({
  build: {
    lib: {
      entry: 'src/index.ts',
      name: 'MlsVisio',
      formats: ['es', 'iife'],
      fileName: (format) => (format === 'es' ? 'mlsvisio.js' : 'mlsvisio.iife.js'),
    },
    sourcemap: true,
  },
});
