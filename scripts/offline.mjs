import { createHash } from 'node:crypto'
import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

const TEMPLATE = new URL('./sw.js', import.meta.url)
const ENTRY = 'index.html'

/** Siege Run lives in src/game/. Every other game's folder is its id. */
export const gameId = folder => folder === 'game' ? 'siege' : folder

/**
 * What the site needs to open, what the menu draws, and what each game needs,
 * worked out from Vite's build manifest.
 */
export function releaseGroups(manifest, published) {
  const entry = manifest[ENTRY]
  const shell = ['index.html', entry.file, ...entry.css ?? []]
  const games = {}
  for (const key of Object.keys(manifest).sort()) {
    const folder = key.match(/^([^/]+)\/play\.ts$/)?.[1]
    if (!folder) continue
    const files = new Set()
    const seen = new Set([ENTRY])
    const visit = name => {
      if (seen.has(name)) return
      seen.add(name)
      const chunk = manifest[name]
      for (const file of [chunk.file, ...chunk.css ?? [], ...chunk.assets ?? []]) files.add(file)
      for (const next of chunk.imports ?? []) visit(next)
    }
    visit(key)
    games[gameId(folder)] = [...files].filter(file => !shell.includes(file))
  }
  // Saved in this order, so a game full of pictures never holds up the rest.
  const ordered = Object.fromEntries(Object.entries(games).sort((a, b) => a[1].length - b[1].length))
  const claimed = new Set([...shell, ...Object.values(games).flat()])
  const menu = [...new Set([...entry.assets ?? [], ...published])].filter(file => !claimed.has(file))
  // What a new release must save before it may take over: the shell, the menu
  // covers, and every game's code. Pictures and sprites follow in the background.
  const core = {
    menu: [...new Set(entry.assets ?? [])].filter(file => !claimed.has(file) || shell.includes(file)).filter(file => !shell.includes(file)),
    games: Object.fromEntries(Object.entries(ordered).map(([id, files]) => [id, files.filter(file => /\.(js|css)$/.test(file))])),
  }
  return { entry: entry.file.split('/').pop(), shell, menu, games: ordered, core, version: '' }
}

/** Every hashed file a generated worker lists, to keep a published release alive a little longer. */
export function releaseFiles(source) {
  const json = source.match(/const RELEASE = (\{[\s\S]*?\n\})\n/)?.[1]
  if (!json) return []
  const { shell, menu, games } = JSON.parse(json)
  return [...new Set([...shell, ...menu, ...Object.values(games).flat()])].filter(file => file.startsWith('site-assets/'))
}

export function serviceWorkerSource(cache, release) {
  return readFileSync(TEMPLATE, 'utf8')
    .replace('__CACHE__', () => cache)
    .replace('__RELEASE__', () => JSON.stringify(release, null, 2))
}

/** Changes whenever any published file, or the worker itself, changes. */
function cacheName(dir, files) {
  const hash = createHash('sha256').update(readFileSync(TEMPLATE))
  for (const file of files) hash.update(`\0${file}\0`).update(readFileSync(join(dir, file)))
  return `fag-offline-${hash.digest('hex').slice(0, 12)}`
}

export function writeServiceWorker(dir = 'dist') {
  const manifest = JSON.parse(readFileSync(join(dir, '.vite/manifest.json'), 'utf8'))
  const published = readdirSync(join(dir, 'site-assets')).sort().map(name => `site-assets/${name}`)
  const release = releaseGroups(manifest, published)
  if (!Object.keys(release.games).length) throw new Error(`No games found in ${dir}`)
  const cache = cacheName(dir, ['index.html', ...published])
  release.version = cache.replace('fag-offline-', '')
  writeFileSync(join(dir, 'sw.js'), serviceWorkerSource(cache, release))
  return { cache, release }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  writeServiceWorker()
}
