import { defineConfig } from 'vite';

// Build bibliothèque : dist/viziew.js (ESM) et dist/viziew.iife.js (balise <script>)
export default defineConfig({
  build: {
    lib: {
      entry: 'src/index.ts',
      name: 'Viziew',
      formats: ['es', 'iife'],
      fileName: (format) => (format === 'es' ? 'viziew.js' : 'viziew.iife.js'),
    },
    sourcemap: true,
  },
});
