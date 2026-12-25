/**
 * The page's side of offline play. scripts/sw.js does the saving; this tells it
 * which game to save first, shows how far it has got, and moves to a newly
 * published release as soon as it is saved and nobody is mid-game.
 */
interface State { ready: number; total: number; complete: boolean; done: boolean; version?: string }

let focus = ''
let state: State | null = null
let registration: ServiceWorkerRegistration | null = null
let delay = 5000
let retry = 0
let checked = 0
/** When the screen last changed. */
let changed = 0
/** A newer release has taken over, but this page is still the old one. */
let stale = false
/** The player pressed "Update now". */
let wanted = false

export function registerOffline(): void {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return
  if (document.readyState === 'complete') start()
  else window.addEventListener('load', start, { once: true })
}

/** Call on each screen change, with the game on screen or '' for the menus. */
export function focusOffline(game: string): void {
  focus = game
  changed = Date.now()
  show()
  if (!registration) return
  // Never while a game is opening or being played. Back on the menu, it has saved.
  if (!focus) {
    if (stale) return location.reload()
    update()
  }
  warm()
  check()
}

/**
 * Reload on the newest release. A GitHub Pages deploy removes old files, so a
 * game that was not saved yet may only load from the new one. `wanted` is asked
 * just before reloading, in case the player has moved on while waiting.
 */
export async function reloadLatest(wanted: () => boolean = () => true): Promise<void> {
  if ('serviceWorker' in navigator && import.meta.env.PROD) {
    await Promise.race([takeLatest().catch(() => {}), new Promise(resolve => setTimeout(resolve, 15000))])
  }
  if (wanted()) location.reload()
}

function start(): void {
  const worker = navigator.serviceWorker
  let controlled = Boolean(worker.controller)
  worker.addEventListener('controllerchange', () => {
    // The first worker taking charge of a first visit is not a new release.
    if (!controlled) controlled = true
    else if (wanted || quiet()) location.reload()
    else stale = true
  })
  worker.addEventListener('message', event => {
    if (event.data?.type !== 'offline') return
    state = event.data as State
    show()
    clearTimeout(retry)
    if (state.complete) {
      delay = 5000
      return
    }
    // Ask again after a failed pass, or if the browser stopped the worker and it went quiet.
    retry = window.setTimeout(warm, state.done ? delay : 60000)
    if (state.done) delay = Math.min(delay * 2, 60000)
  })
  worker.startMessages()
  document.addEventListener('click', event => {
    if ((event.target as HTMLElement).closest('[data-update]')) updateNow()
  })
  window.addEventListener('online', () => {
    check(true)
    warm()
  })
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible') return
    // Coming back to an untouched menu is as good as opening it.
    if (!focus && window.scrollY < 100) changed = Date.now()
    if (quiet()) update()
    check()
    warm()
  })
  // Tabs and home-screen apps can stay open for days.
  setInterval(() => { if (document.visibilityState === 'visible') check() }, 15 * 60000)
  // Installed to the home screen: ask the browser not to clear the saved games.
  if (matchMedia('(display-mode: standalone)').matches) void navigator.storage?.persist?.()
  changed = Date.now()
  void connect().then(() => {
    if (quiet()) update()
    warm()
  }).catch(() => {
    // Without a worker the site still plays online.
  })
}

async function connect(): Promise<void> {
  const next = await navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' })
  registration = next
  next.onupdatefound = () => watch(next.installing)
  watch(next.installing)
}

function watch(next: ServiceWorker | null): void {
  if (!next) return
  next.onstatechange = () => {
    if (next.state === 'installed') {
      show()
      if (quiet()) update()
    }
    // The download broke off. What arrived is kept, so trying again picks it up.
    if (next.state === 'redundant') setTimeout(() => check(true), 30000)
  }
}

/** The saved release has to take over before a reload can show it. */
function updateNow(): void {
  wanted = true
  if (stale || !registration?.waiting) return location.reload()
  update()
  // If the worker never answers, a reload still does no harm.
  setTimeout(() => location.reload(), 4000)
}

/** Ask the site whether a newer release has been published. */
function check(now = false): void {
  if (!now && Date.now() - checked < 60000) return
  checked = Date.now()
  void connect().then(() => registration?.update()).catch(() => {})
}

/** Switch to a release that is saved and waiting, if there is one. */
function update(): void {
  if (navigator.serviceWorker.controller) registration?.waiting?.postMessage({ type: 'update' })
}

/** Only the first moments of a menu, so nothing ever flashes while someone is playing or browsing. */
function quiet(): boolean {
  const search = document.querySelector<HTMLInputElement>('#find')
  return !focus && Date.now() - changed < 3000 && !search?.value && document.activeElement !== search && !document.querySelector('dialog[open]')
}

async function takeLatest(): Promise<void> {
  await connect()
  // Fails when offline; a release saved earlier can still take over.
  await registration!.update().catch(() => {})
  const installing = registration!.installing
  if (installing) {
    await new Promise<void>(resolve => {
      const done = () => { if (installing.state !== 'installing') resolve() }
      installing.addEventListener('statechange', done)
      done()
    })
  }
  if (!registration!.waiting || !navigator.serviceWorker.controller) return
  await new Promise(resolve => {
    navigator.serviceWorker.addEventListener('controllerchange', resolve, { once: true })
    update()
  })
}

function warm(): void {
  if (!registration) return
  void navigator.serviceWorker.ready.then(ready => ready.active?.postMessage({ type: 'warm', focus }))
}

function show(): void {
  const note = document.querySelector<HTMLElement>('[data-offline]')
  if (!note || !state) return
  const { ready, total, complete, done, version } = state
  note.hidden = false
  const text = complete ? `All ${total} games are ready to play offline`
    : done ? `${ready} of ${total} games ready offline. The rest will save when your connection is better`
    : `Saving games for offline play: ${ready} of ${total}`
  note.innerHTML = `${text}${version ? ` <span class="version">v${version}</span>` : ''}${stale || (registration?.waiting && navigator.serviceWorker.controller) ? ' <button type="button" data-update>Update now</button>' : ''}`
}
