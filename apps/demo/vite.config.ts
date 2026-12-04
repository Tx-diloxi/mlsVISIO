import { defineConfig } from 'vite';

export default defineConfig({
  // Chemins relatifs : le site fonctionne à la racine comme dans un sous-dossier (GitHub Pages).
  base: './',
  build: {
    rollupOptions: {
      input: { agent: 'index.html', guest: 'join.html' },
    },
  },
});
