import assert from 'node:assert/strict'
import test from 'node:test'
import { loadedFine, shouldReload } from '../src/recover.ts'
import { releaseFiles, serviceWorkerSource } from './offline.mjs'

function memory() {
  const items = new Map<string, string>()
  return {
    getItem: (key: string) => items.get(key) ?? null,
    setItem: (key: string, value: string) => { items.set(key, value) },
    removeItem: (key: string) => { items.delete(key) },
  }
}

test('a game that fails on a stale page reloads once, then shows the message', () => {
  const store = memory()
  assert.equal(shouldReload('ridge', true, 1000, store), true)
  assert.equal(shouldReload('ridge', true, 3000, store), false)
  assert.equal(shouldReload('ridge', true, 90000, store), true)
})

test('a successful load allows another reload later', () => {
  const store = memory()
  assert.equal(shouldReload('nova', true, 1000, store), true)
  loadedFine(store)
  assert.equal(shouldReload('nova', true, 2000, store), true)
})

test('no reload without a connection, or when the attempt cannot be noted', () => {
  assert.equal(shouldReload('ridge', false, 1000, memory()), false)
  const blocked = { getItem: () => null, setItem: () => { throw new Error('blocked') }, removeItem: () => {} }
  assert.equal(shouldReload('ridge', true, 1000, blocked), false)
})

test('the previous release can be read back from its worker', () => {
  const source = serviceWorkerSource('fag-offline-1', {
    entry: 'index.js',
    shell: ['index.html', 'site-assets/index.js'],
    menu: ['site-assets/cover.webp'],
    games: { alpha: ['site-assets/alpha.js', 'site-assets/index.js'] },
  })
  assert.deepEqual(releaseFiles(source), ['site-assets/index.js', 'site-assets/cover.webp', 'site-assets/alpha.js'])
  assert.deepEqual(releaseFiles('// not a worker'), [])
})
