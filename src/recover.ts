/**
 * A game usually fails to load because a newer release replaced its files while
 * this page was open. Reloading once fixes that before the player has to.
 */
const KEY = 'fag-reload'
const AGAIN_MS = 60000

type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>

/** True once per game and minute, so a game that is really broken cannot loop. */
export function shouldReload(game: string, online: boolean, now = Date.now(), store?: Store): boolean {
  if (!online) return false
  try {
    const saved = store ?? sessionStorage
    const [last, at] = (saved.getItem(KEY) ?? '').split(' ')
    if (last === game && now - Number(at) < AGAIN_MS) return false
    saved.setItem(KEY, `${game} ${now}`)
    return true
  } catch {
    // With nowhere to note the attempt, a reload could repeat forever.
    return false
  }
}

export function loadedFine(store?: Store): void {
  try {
    (store ?? sessionStorage).removeItem(KEY)
  } catch {
    // Storage is blocked, so nothing was noted.
  }
}
