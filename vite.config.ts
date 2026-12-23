import { defineConfig } from 'vite'

// Relative base keeps asset URLs working on GitHub project Pages
// (https://<user>.github.io/fun-and-games/) and on a local preview.
export default defineConfig({
  root: 'src',
  base: './',
  build: {
    outDir: '../dist',
    emptyOutDir: true,
    assetsDir: 'site-assets',
    // scripts/offline.mjs reads this to learn which files each game needs.
    manifest: true,
  },
})
