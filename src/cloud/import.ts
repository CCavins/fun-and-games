import { isSyncKey, mergeSave } from './merge.ts'

const decode = (payload: string): Record<string, string> => {
  const base64 = payload.replace(/-/g, '+').replace(/_/g, '/')
  const padded = base64 + '='.repeat((4 - base64.length % 4) % 4)
  const bytes = Uint8Array.from(atob(padded), char => char.charCodeAt(0))
  return JSON.parse(new TextDecoder().decode(bytes)) as Record<string, string>
}

/**
 * Scores carried over from the old web address arrive in the fragment as
 * `#import=...`. Merge them in once and clean the address.
 */
export function applyImportedScores(): boolean {
  const at = location.hash.indexOf('#import=')
  if (at < 0) return false
  try {
    const payload = location.hash.slice(at + '#import='.length).split('&')[0]!
    let moved = false
    for (const [key, value] of Object.entries(decode(payload))) {
      if (!isSyncKey(key) || typeof value !== 'string') continue
      const merged = mergeSave(key, localStorage.getItem(key), value, 0, Date.now())
      if (merged !== null && merged !== localStorage.getItem(key)) {
        localStorage.setItem(key, merged)
        moved = true
      }
    }
    if (moved) localStorage.setItem('fag.cloud.importedAt', String(Date.now()))
    history.replaceState(null, '', `${location.pathname}${location.search}#/`)
    return moved
  } catch {
    return false
  }
}
