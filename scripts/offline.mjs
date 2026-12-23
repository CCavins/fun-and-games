import { createHash } from 'node:crypto'
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

const TEMPLATE = new URL('./sw.js', import.meta.url)

/** Files that make up one published release, relative to the site root. */
export function releaseFiles(dir = 'dist') {
  const files = ['index.html']
  for (const name of readdirSync(join(dir, 'site-assets')).sort()) {
    const path = join(dir, 'site-assets', name)
    if (statSync(path).isFile()) files.push(`site-assets/${name}`)
  }
  return files
}

/** Cache name changes whenever any published file changes. */
export function cacheName(dir, files) {
  const hash = createHash('sha256')
  for (const file of files) {
    hash.update(file)
    hash.update('\0')
    hash.update(readFileSync(join(dir, file)))
    hash.update('\0')
  }
  return `fag-offline-${hash.digest('hex').slice(0, 12)}`
}

export function serviceWorkerSource(cache, files) {
  const precache = ['./', ...files.map(file => `./${file}`)]
  return readFileSync(TEMPLATE, 'utf8')
    .replace('__CACHE__', cache)
    .replace('__PRECACHE__', JSON.stringify(precache, null, 2))
}

export function writeServiceWorker(dir = 'dist') {
  const files = releaseFiles(dir)
  if (!files.includes('index.html') || files.length < 2) {
    throw new Error(`No release found in ${dir}`)
  }
  const cache = cacheName(dir, files)
  writeFileSync(join(dir, 'sw.js'), serviceWorkerSource(cache, files))
  return { cache, files }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  writeServiceWorker()
}
