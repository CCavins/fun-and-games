import assert from 'node:assert/strict'
import { existsSync, readdirSync } from 'node:fs'
import test from 'node:test'
import vm from 'node:vm'
import { MEDALS } from '../src/medals.ts'
import { gameId, releaseGroups, serviceWorkerSource } from './offline.mjs'

const SITE = 'https://example.test/fun-and-games/'
const release = {
  entry: 'index-1.js',
  shell: ['index.html', 'site-assets/index-1.js'],
  menu: ['site-assets/cover.webp'],
  core: {
    menu: ['site-assets/cover.webp'],
    games: {
      alpha: ['site-assets/alpha.js', 'site-assets/shared.js'],
      beta: ['site-assets/beta.js', 'site-assets/shared.js'],
      gamma: ['site-assets/gamma.js'],
    },
  },
  version: 'abc123',
  games: {
    alpha: ['site-assets/alpha.js', 'site-assets/shared.js'],
    beta: ['site-assets/beta.js', 'site-assets/shared.js'],
    gamma: ['site-assets/gamma.js', 'site-assets/gamma.webp'],
  },
}

type Store = Map<string, Map<string, Response>>

/** Run the real worker against a pretend network and Cache Storage. */
function worker(plan = release, cache = 'fag-offline-1', store: Store = new Map()) {
  const net = { down: new Set<string>(), portal: false, asked: [] as string[] }
  const listeners: Record<string, (event: any) => void> = {}
  const messages: any[] = []
  const key = (request: string | Request) => typeof request === 'string' ? request : request.url
  const open = async (name: string) => {
    const files = store.get(name) ?? new Map<string, Response>()
    store.set(name, files)
    return {
      put: async (request: string, response: Response) => { files.set(key(request), response) },
      match: async (request: string) => files.get(key(request))?.clone(),
      delete: async (request: string) => files.delete(key(request)),
      keys: async () => [...files.keys()].map(url => ({ url })),
    }
  }
  const fetch = async (request: string | Request) => {
    const file = key(request).slice(SITE.length)
    net.asked.push(file)
    if (net.portal) return new Response('<h1>Sign in to Wi-Fi</h1>', { headers: { 'content-type': 'text/html' } })
    if (net.down.has(file) || net.down.has('*')) throw new TypeError('Failed to fetch')
    const page = file === 'index.html'
    return new Response(page ? `<script src="./site-assets/${plan.entry}"></script>` : file, { headers: { 'content-type': page ? 'text/html' : 'text/plain' } })
  }
  const registration = { waiting: null as object | null }
  const self = {
    registration,
    location: { href: `${SITE}sw.js` },
    addEventListener: (type: string, listener: (event: any) => void) => { listeners[type] = listener },
    skipWaiting: async () => {},
    clients: {
      claim: async () => {},
      matchAll: async () => [{ url: SITE, postMessage: (message: unknown) => messages.push(message) }],
    },
  }
  vm.runInNewContext(serviceWorkerSource(cache, plan), {
    self, fetch, URL, Response, Request, Blob, AbortController, setTimeout, clearTimeout,
    caches: { open, keys: async () => [...store.keys()], delete: async (name: string) => store.delete(name) },
  })
  const send = (type: string, data: object = {}) => {
    let work: Promise<unknown> = Promise.resolve()
    listeners[type]({ ...data, waitUntil: (promise: Promise<unknown>) => { work = promise } })
    return work
  }
  return {
    net, store, messages, registration,
    install: () => send('install'),
    activate: () => send('activate'),
    warm: (focus = '') => send('message', { data: { type: 'warm', focus } }),
    saved: () => [...store.get(cache)?.keys() ?? []].map(url => url.slice(SITE.length)).filter(file => file !== '__unfinished__'),
    page(url: string) {
      let answer: Promise<Response> | undefined
      listeners.fetch({ request: { method: 'GET', url }, respondWith: (response: Promise<Response>) => { answer = response } })
      return answer
    },
  }
}

test('a first visit saves the menu, then the tapped game, then the rest', async () => {
  const site = worker()
  await site.install()
  assert.deepEqual(site.saved().sort(), [...release.shell].sort())
  await site.activate()
  site.net.asked.length = 0
  await site.warm('gamma')
  assert.deepEqual(site.net.asked.slice(0, 2), release.games.gamma)
  assert.equal(site.net.asked.length, 6)
  assert.equal(site.saved().length, 8)
  const { ready, total, complete, done } = site.messages.at(-1)
  assert.deepEqual({ ready, total, complete, done }, { ready: 3, total: 3, complete: true, done: true })
})

test('a failed file keeps the others and only it is fetched again', async () => {
  const site = worker()
  await site.install()
  site.net.down.add('site-assets/beta.js')
  await site.warm()
  assert.equal(site.saved().length, 7)
  assert.equal(site.messages.at(-1).ready, 2)
  assert.equal(site.messages.at(-1).complete, false)
  site.net.down.clear()
  site.net.asked.length = 0
  await site.warm()
  assert.deepEqual(site.net.asked, ['site-assets/beta.js'])
  assert.equal(site.messages.at(-1).complete, true)
})

test('a Wi-Fi sign-in page is never saved', async () => {
  const site = worker()
  await site.install()
  site.net.portal = true
  await site.warm()
  assert.deepEqual(site.saved().sort(), [...release.shell].sort())
  const saved = await site.page(SITE)
  assert.match(await saved!.text(), /index-1\.js/)
})

test('saved pages open offline, and other addresses are left to the network', async () => {
  const site = worker()
  await site.install()
  await site.warm()
  site.net.down.add('*')
  for (const url of [SITE, `${SITE}?from=home`, `${SITE}index.html`]) assert.equal((await site.page(url))!.status, 200)
  assert.equal(site.page(`${SITE}site-assets/unknown.txt`), undefined)
  assert.equal(site.page('https://example.test/other-project/'), undefined)
})

const next = {
  ...release,
  entry: 'index-2.js',
  shell: ['index.html', 'site-assets/index-2.js'],
}

test('an update never swaps a full offline copy for a partial one', async () => {
  const first = worker()
  await first.install()
  await first.warm()

  const update = worker(next, 'fag-offline-2', first.store)
  update.net.down.add('site-assets/index-2.js')
  await assert.rejects(update.install())
  assert.equal(first.saved().length, 8)

  update.net.down.clear()
  update.net.asked.length = 0
  await update.install()
  // Only what changed is downloaded again.
  assert.deepEqual(update.net.asked, ['site-assets/index-2.js'])
  assert.equal(update.saved().length, 8)
  await update.activate()
  assert.deepEqual([...first.store.keys()], ['fag-offline-2'])
})

test('an update waits for code and covers, not for big artwork', async () => {
  const first = worker()
  await first.install()
  await first.warm()
  // Take the picture out of the saved copy, as if it renamed in the update.
  first.store.get('fag-offline-1')!.delete(`${SITE}site-assets/gamma.webp`)
  const update = worker(next, 'fag-offline-2', first.store)
  update.net.down.add('site-assets/gamma.webp')
  await update.install()
  // The picture is missing from the new copy but did not hold the update back.
  assert.ok(!update.saved().includes('site-assets/gamma.webp'))
  assert.ok(!update.net.asked.includes('site-assets/gamma.webp'))
  assert.ok(update.saved().includes('site-assets/cover.webp'))
})

test('a game added in an update is saved before the update takes over', async () => {
  const first = worker()
  await first.install()
  await first.warm()
  const added = { ...next, core: { ...next.core, games: { ...next.core.games, delta: ['site-assets/delta.js'] } }, games: { ...next.games, delta: ['site-assets/delta.js'] } }
  const update = worker(added, 'fag-offline-2', first.store)
  await update.install()
  assert.deepEqual(update.net.asked.sort(), ['index.html', 'site-assets/delta.js', 'site-assets/index-2.js'])
  assert.ok(update.saved().includes('site-assets/delta.js'))
})

test('a half-saved release does not hold back an update', async () => {
  const first = worker()
  await first.install()
  const update = worker(next, 'fag-offline-2', first.store)
  update.net.down.add('site-assets/gamma.webp')
  await update.install()
  assert.deepEqual(update.saved().sort(), [...next.shell].sort())
})

test('background saving stops once a newer release is waiting to take over', async () => {
  const site = worker()
  await site.install()
  site.net.asked.length = 0
  site.registration.waiting = {}
  await site.warm()
  assert.deepEqual(site.net.asked, [])
  assert.equal(site.messages.at(-1).done, true)
})

test('each game folder maps to a game id and gets its own file list', () => {
  const folders = readdirSync('src', { withFileTypes: true }).filter(item => item.isDirectory() && existsSync(`src/${item.name}/play.ts`))
  assert.deepEqual(folders.map(item => gameId(item.name)).sort(), Object.keys(MEDALS).sort())

  const manifest = {
    'index.html': { file: 'site-assets/index.js', css: ['site-assets/index.css'], assets: ['site-assets/cover.webp'] },
    '_shared.js': { file: 'site-assets/shared.js', imports: ['index.html'] },
    'game/play.ts': { file: 'site-assets/siege.js', imports: ['index.html', '_shared.js'], assets: ['site-assets/atlas.webp'] },
  }
  assert.deepEqual(releaseGroups(manifest, ['site-assets/extra.txt']), {
    entry: 'index.js',
    shell: ['index.html', 'site-assets/index.js', 'site-assets/index.css'],
    menu: ['site-assets/cover.webp', 'site-assets/extra.txt'],
    games: { siege: ['site-assets/siege.js', 'site-assets/atlas.webp', 'site-assets/shared.js'] },
    core: { menu: ['site-assets/cover.webp'], games: { siege: ['site-assets/siege.js', 'site-assets/shared.js'] } },
    version: '',
  })
})
