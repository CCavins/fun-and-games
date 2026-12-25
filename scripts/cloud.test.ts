import assert from 'node:assert/strict'
import test, { after } from 'node:test'
import { isSyncKey, mergeSave } from '../src/cloud/merge.ts'
import { beginSync, enterMode, stopSync, type Backend } from '../src/cloud/sync.ts'

class MemoryStorage {
  values = new Map<string, string>()
  get length() { return this.values.size }
  key(index: number) { return [...this.values.keys()][index] ?? null }
  getItem(key: string) { return this.values.get(key) ?? null }
  setItem(key: string, value: string) { this.values.set(key, String(value)) }
  removeItem(key: string) { this.values.delete(key) }
  clear() { this.values.clear() }
}

Object.defineProperty(globalThis, 'window', { configurable: true, value: {
  setInterval, clearInterval, setTimeout, clearTimeout,
  addEventListener: () => {}, removeEventListener: () => {},
} })
after(() => stopSync())
Object.defineProperty(globalThis, 'document', { configurable: true, value: {
  visibilityState: 'visible', addEventListener: () => {}, removeEventListener: () => {},
} })
Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: new MemoryStorage() })

const save = (key: string, value: unknown) => localStorage.setItem(key, JSON.stringify(value))
const load = (key: string) => JSON.parse(localStorage.getItem(key)!) as Record<string, unknown>

function fakeBackend(seed: Record<string, string> = {}): Backend & { store: Map<string, { value: string; updatedAt: number }> } {
  const store = new Map(Object.entries(seed).map(([key, value]) => [key, { value, updatedAt: 100 }]))
  return {
    store,
    async pull() { return Object.fromEntries(store) },
    async push(_uid, key, value, updatedAt) { store.set(key, { value, updatedAt }) },
  }
}

test('only real saves sync; settings and daily state stay on the device', () => {
  assert.ok(isSyncKey('fag.solitaire'))
  assert.ok(isSyncKey('fag.jigsaw.album'))
  for (const key of ['fag.theme', 'fag.music', 'fag.mute', 'fag.filter', 'fag.jigsaw.level', 'fag.daily', 'fag.solitaire.daily', 'fag.cloud.user', 'other']) {
    assert.equal(isSyncKey(key), false, key)
  }
})

test('best scores combine by the highest, runs by the newest device', () => {
  const local = JSON.stringify({ best: 250, saved: { moves: 9 } })
  const remote = JSON.stringify({ best: 180, saved: { moves: 3 } })
  assert.deepEqual(JSON.parse(mergeSave('fag.solitaire', local, remote, 2000, 1000)!), { best: 250, saved: { moves: 9 } })
  assert.deepEqual(JSON.parse(mergeSave('fag.solitaire', local, remote, 500, 1000)!), { best: 250, saved: { moves: 3 } })
  // A reset on the newer device (saved: null) wins over an old run.
  const reset = JSON.stringify({ best: 250, saved: null })
  assert.equal(JSON.parse(mergeSave('fag.solitaire', reset, remote, 3000, 1000)!).saved, null)
})

test('albums union, picture results keep the best, profiles merge their lists', () => {
  assert.deepEqual(JSON.parse(mergeSave('fag.jigsaw.album', '["a","b"]', '["b","c"]')!), ['a', 'b', 'c'])
  const results = mergeSave('fag.jigsaw.results',
    '{"parrot":{"points":300,"stars":2,"moves":20,"cards":16}}',
    '{"parrot":{"points":300,"stars":3,"moves":9,"cards":25},"ark":{"points":50,"stars":1,"moves":30,"cards":9}}')
  assert.deepEqual(JSON.parse(results!), {
    parrot: { points: 300, stars: 3, moves: 9, cards: 25 },
    ark: { points: 50, stars: 1, moves: 30, cards: 9 },
  })
  const profile = mergeSave('fag.profile',
    JSON.stringify({ runs: { solitaire: 2 }, opened: ['solitaire'], played: ['solitaire'], recent: [{ id: 'solitaire', score: 900, day: '2026-12-24' }], earned: ['first'] }),
    JSON.stringify({ runs: { solitaire: 5, poker: 1 }, opened: ['poker'], played: ['poker'], recent: [{ id: 'poker', score: 300, day: '2026-12-23' }], earned: ['gold'] }))!
  const merged = JSON.parse(profile)
  assert.deepEqual(merged.runs, { solitaire: 5, poker: 1 })
  assert.deepEqual(merged.earned.sort(), ['first', 'gold'])
  assert.equal(merged.recent.length, 2)
})

test('signing in merges what is here, backs up changes, and another account stays separate', async () => {
  localStorage.clear()
  save('fag.solitaire', { best: 250, saved: { moves: 1 } })
  save('fag.theme', 'dark')
  const backend = fakeBackend({ 'fag.solitaire': JSON.stringify({ best: 400, saved: null }) })

  await beginSync('user-a', backend)
  assert.equal(load('fag.solitaire').best, 400)
  assert.equal(localStorage.getItem('fag.theme'), '"dark"')
  assert.equal(backend.store.has('fag.theme'), false)

  save('fag.solitaire', { best: 600, saved: { moves: 4 } })
  const { scanPush } = await import('../src/cloud/sync.ts')
  await scanPush()
  assert.equal(JSON.parse(backend.store.get('fag.solitaire')!.value).best, 600)

  stopSync()
  enterMode('guest')
  // Signing out brings back the guest saves from before the sign-in.
  assert.equal(load('fag.solitaire').best, 250)
  save('fag.solitaire', { best: 10, saved: null })

  const other = fakeBackend()
  await beginSync('user-b', other)
  // A different account does not inherit the guest saves.
  assert.equal(localStorage.getItem('fag.solitaire'), null)
  stopSync()
  enterMode('user-a')
  assert.equal(load('fag.solitaire').best, 600)
  stopSync()
})

test('scores carried from the old address merge in and clean the address', async () => {
  localStorage.clear()
  save('fag.solitaire', { best: 777, saved: null })
  const payload = Buffer.from(JSON.stringify({
    'fag.solitaire': JSON.stringify({ best: 999, saved: null }),
    'fag.jigsaw.album': '["parrot"]',
    'fag.theme': '"dark"',
  }), 'utf8').toString('base64url')
  Object.defineProperty(globalThis, 'location', { configurable: true, value: { hash: `#import=${payload}`, pathname: '/', search: '' } })
  let cleaned = ''
  Object.defineProperty(globalThis, 'history', { configurable: true, value: { replaceState: (_s: unknown, _t: unknown, url: string) => { cleaned = url } } })
  const { applyImportedScores } = await import('../src/cloud/import.ts')
  assert.equal(applyImportedScores(), true)
  assert.equal(load('fag.solitaire').best, 999)
  assert.equal(localStorage.getItem('fag.jigsaw.album'), '["parrot"]')
  assert.equal(localStorage.getItem('fag.theme'), null)
  assert.equal(cleaned, '/#/')
})
