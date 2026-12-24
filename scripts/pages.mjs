import { execFileSync } from 'node:child_process'
import { copyFileSync, cpSync, existsSync, readdirSync, unlinkSync, writeFileSync } from 'node:fs'
import { releaseFiles } from './offline.mjs'

// Branch-based Pages serves the repo root. Keep Vite's hashed asset URLs
// (including the favicon) and remove bundles superseded by this build.
copyFileSync('node_modules/@fontsource-variable/outfit/LICENSE', 'dist/site-assets/Outfit-LICENSE.txt')
const assets = readdirSync('dist/site-assets')
cpSync('dist/site-assets', 'site-assets', { recursive: true })
copyFileSync('dist/index.html', 'index.html')
copyFileSync('dist/sw.js', 'sw.js')

// A page opened before this deploy still asks for the files of the release now
// on main, so those stay published until the deploy after this one.
const published = file => execFileSync('git', ['show', `origin/main:${file}`], { maxBuffer: 64 * 1024 * 1024, stdio: ['ignore', 'pipe', 'ignore'] })
let previous = []
try {
  previous = releaseFiles(published('sw.js').toString())
} catch {
  console.warn('No published release found on origin/main; keeping only this build.')
}
for (const file of previous) {
  if (!existsSync(file)) writeFileSync(file, published(file))
}
const keep = new Set([...assets.map(name => `site-assets/${name}`), ...previous])
for (const name of readdirSync('site-assets')) {
  if (!keep.has(`site-assets/${name}`)) unlinkSync(`site-assets/${name}`)
}
