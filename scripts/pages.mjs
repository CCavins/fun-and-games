import { copyFileSync, cpSync, readdirSync, unlinkSync } from 'node:fs'

// Branch-based Pages serves the repo root. Keep Vite's hashed asset URLs
// (including the favicon) and remove bundles superseded by this build.
copyFileSync('node_modules/@fontsource-variable/outfit/LICENSE', 'dist/site-assets/Outfit-LICENSE.txt')
const assets = readdirSync('dist/site-assets')
cpSync('dist/site-assets', 'site-assets', { recursive: true })
copyFileSync('dist/index.html', 'index.html')
copyFileSync('dist/sw.js', 'sw.js')
for (const name of readdirSync('site-assets')) {
  if (!assets.includes(name)) unlinkSync(`site-assets/${name}`)
}
