/**
 * The page's side of offline play. scripts/sw.js does the saving; this tells it
 * which game to save first, asks again after a bad connection and shows how far
 * it has got.
 */
interface State { ready: number; total: number; complete: boolean; done: boolean }

let focus = ''
let state: State | null = null
let started = false
let delay = 5000
let retry = 0

export function registerOffline(): void {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return
  if (document.readyState === 'complete') void start()
  else window.addEventListener('load', () => void start(), { once: true })
}

/** Save this game first, or nothing in particular on the menu. */
export function focusOffline(game: string): void {
  focus = game
  show()
  warm()
}

/** Reload, moving to a newer release if one is already saved. */
export async function reloadLatest(): Promise<void> {
  if ('serviceWorker' in navigator) {
    await Promise.race([switchRelease(), new Promise(resolve => setTimeout(resolve, 2000))])
  }
  location.reload()
}

async function start(): Promise<void> {
  const worker = navigator.serviceWorker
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
  try {
    const registration = await worker.register('./sw.js', { updateViaCache: 'none' })
    started = true
    // A release saved on an earlier visit takes over before play starts.
    void switchRelease().then(() => location.reload())
    window.addEventListener('online', warm)
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState !== 'visible') return
      void registration.update().catch(() => {})
      warm()
    })
    // Installed to the home screen: ask the browser not to clear the saved games.
    if (matchMedia('(display-mode: standalone)').matches) void navigator.storage?.persist?.()
    warm()
  } catch {
    // Without a worker the site still plays online.
  }
}

/** Resolves once a waiting release has taken over. Stays pending if there is none. */
async function switchRelease(): Promise<void> {
  const next = (await navigator.serviceWorker.getRegistration())?.waiting
  if (!next || !navigator.serviceWorker.controller) return new Promise(() => {})
  return new Promise(resolve => {
    navigator.serviceWorker.addEventListener('controllerchange', () => resolve(), { once: true })
    next.postMessage({ type: 'update' })
  })
}

function warm(): void {
  if (!started) return
  void navigator.serviceWorker.ready.then(registration => registration.active?.postMessage({ type: 'warm', focus }))
}

function show(): void {
  const note = document.querySelector<HTMLElement>('[data-offline]')
  if (!note || !state) return
  const { ready, total, complete, done } = state
  note.hidden = false
  note.textContent = complete ? `All ${total} games are ready to play offline`
    : done ? `${ready} of ${total} games ready offline. The rest will save when your connection is better`
    : `Saving games for offline play: ${ready} of ${total}`
}
