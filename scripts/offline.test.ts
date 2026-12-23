import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { cacheName, releaseFiles, serviceWorkerSource, writeServiceWorker } from './offline.mjs'

function release() {
  const dir = mkdtempSync(join(tmpdir(), 'fag-offline-'))
  mkdirSync(join(dir, 'site-assets'))
  writeFileSync(join(dir, 'index.html'), '<!doctype html><title>Fun & Games</title>')
  writeFileSync(join(dir, 'site-assets', 'index-abc.js'), 'console.log(1)')
  writeFileSync(join(dir, 'site-assets', 'words-xyz.txt'), 'apple\nberry\n')
  return dir
}

test('the offline worker lists every published file', () => {
  const dir = release()
  try {
    const files = releaseFiles(dir)
    assert.deepEqual(files, ['index.html', 'site-assets/index-abc.js', 'site-assets/words-xyz.txt'])
    const cache = cacheName(dir, files)
    assert.match(cache, /^fag-offline-[0-9a-f]{12}$/)
    const source = serviceWorkerSource(cache, files)
    assert.match(source, new RegExp(`const CACHE = '${cache}'`))
    assert.match(source, /"\.\/index\.html"/)
    assert.match(source, /"\.\/site-assets\/index-abc\.js"/)
    assert.match(source, /"\.\/site-assets\/words-xyz\.txt"/)
    assert.doesNotMatch(source, /__CACHE__|__PRECACHE__/)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('a changed file gets a new offline cache', () => {
  const dir = release()
  try {
    const before = writeServiceWorker(dir)
    writeFileSync(join(dir, 'site-assets', 'index-abc.js'), 'console.log(2)')
    const after = writeServiceWorker(dir)
    assert.notEqual(before.cache, after.cache)
    assert.equal(readFileSync(join(dir, 'sw.js'), 'utf8').includes(after.cache), true)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})
