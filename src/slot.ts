/**
 * Where a game saves, and where its luck comes from.
 *
 * Normal runs use `fag.<id>` and Math.random. The daily challenge uses a
 * separate `.daily` save and a generator seeded by the date, so everyone gets
 * the same setup and it never touches the player's main run or best score.
 */
const DAILY_KEY = 'fag.daily'

interface Daily { date: string; id: string; seed: number; state: number }
let daily: Daily | null = null

/** The player's local calendar day, such as 2026-12-22. */
export function dayKey(date = new Date()): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

export function hash(text: string): number {
  let h = 2166136261
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619)
  h = Math.imul(h ^ (h >>> 15), 2246822507)
  return (h ^ (h >>> 13)) >>> 0
}

/** Mulberry32: one 32-bit number of state, so it can be saved with the run. */
function next(state: number): { state: number; value: number } {
  const moved = (state + 0x6d2b79f5) >>> 0
  let t = Math.imul(moved ^ (moved >>> 15), 1 | moved)
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
  return { state: moved, value: ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
}

/** A standalone generator, for levels and scenery that must repeat. */
export function seeded(seed: number): () => number {
  let state = seed >>> 0
  return () => {
    const result = next(state)
    state = result.state
    return result.value
  }
}

export function random(): number {
  if (!daily) return Math.random()
  const result = next(daily.state)
  daily.state = result.state
  return result.value
}

const slot = (key: string) => daily ? `${key}.daily` : key

export function readSlot(key: string): string | null {
  return localStorage.getItem(slot(key))
}

export function writeSlot(key: string, value: string): void {
  localStorage.setItem(slot(key), value)
  if (daily) localStorage.setItem(DAILY_KEY, JSON.stringify(daily))
}

export function isDaily(): boolean {
  return daily !== null
}

/** Put the generator back to the start of the day's setup. */
export function reseed(): void {
  if (daily) daily.state = daily.seed
}

export function enterDaily(id: string, date = dayKey()): void {
  const seed = hash(`${date}:${id}`)
  daily = { date, id, seed, state: seed }
  const key = `fag.${id}.daily`
  try {
    const stored = JSON.parse(localStorage.getItem(DAILY_KEY) ?? 'null') as Daily | null
    if (stored?.date !== date || stored.id !== id) localStorage.removeItem(key)
    else if (JSON.parse(localStorage.getItem(key) ?? '{}').saved && Number.isSafeInteger(stored.state)) daily.state = stored.state
  } catch {
    localStorage.removeItem(key)
  }
}

export function leaveDaily(): void {
  daily = null
}
