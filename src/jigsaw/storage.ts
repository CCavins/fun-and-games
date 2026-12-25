import { BOARDS, HINTS, LEVELS, solved, type Level, type Run, type Theme } from './game.ts'
import { PICTURES, SETS } from './pictures.ts'
import { readSlot, writeSlot } from '../slot.ts'

const KEY = 'fag.jigsaw'
/** Finished pictures are kept across normal and daily runs. */
const ALBUM_KEY = 'fag.jigsaw.album'
const LEVEL_KEY = 'fag.jigsaw.level'
const THEME_KEY = 'fag.jigsaw.theme'
/** The best score on each finished picture. */
const RESULTS_KEY = 'fag.jigsaw.results'

export interface Result {
  points: number
  stars: number
  moves: number
  cards: number
}

const whole = (value: unknown): value is number => Number.isSafeInteger(value) && (value as number) >= 0
const known = (id: unknown) => PICTURES.some(picture => picture.id === id)
const isLevel = (value: unknown): value is Level => typeof value === 'string' && Object.hasOwn(LEVELS, value)

function valid(run: Run | null | undefined): run is Run {
  if (!run || run.over !== false || !isLevel(run.level)) return false
  if (!whole(run.board) || run.board >= BOARDS || run.size !== LEVELS[run.level][run.board]) return false
  if (!Array.isArray(run.pictures) || run.pictures.length !== BOARDS || !run.pictures.every(known)) return false
  const count = run.size * run.size
  if (!Array.isArray(run.cards) || run.cards.length !== count || new Set(run.cards).size !== count || !run.cards.every(card => whole(card) && card < count)) return false
  if (!whole(run.moves) || !whole(run.score) || !whole(run.hints) || run.hints > HINTS) return false
  if (!Array.isArray(run.stars) || !run.stars.every(stars => whole(stars) && stars >= 1 && stars <= 3)) return false
  // A finished picture stays up until the player moves on.
  return run.stars.length === run.board + (solved(run) ? 1 : 0)
}

export function loadJigsaw(): { best: number; saved: Run | null } {
  try {
    const data = JSON.parse(readSlot(KEY) ?? '{}') as { best?: number; saved?: Run | null }
    return { best: whole(data.best) ? data.best : 0, saved: valid(data.saved) ? data.saved : null }
  } catch {
    return { best: 0, saved: null }
  }
}

export function saveJigsaw(run: Run | null): { best: number } {
  const best = Math.max(loadJigsaw().best, run?.score ?? 0)
  const fresh = !run || (!run.moves && !run.stars.length && run.hints === HINTS)
  writeSlot(KEY, JSON.stringify({ best, saved: fresh || !valid(run) ? null : run }))
  return { best }
}

export function clearJigsaw(): void {
  saveJigsaw(null)
}

export function loadAlbum(): string[] {
  try {
    const ids = JSON.parse(localStorage.getItem(ALBUM_KEY) ?? '[]') as unknown
    return Array.isArray(ids) ? [...new Set(ids.filter(known))] as string[] : []
  } catch {
    return []
  }
}

const isResult = (value: unknown): value is Result => {
  const result = value as Result | null
  return Boolean(result) && [result!.points, result!.stars, result!.moves, result!.cards].every(whole) && result!.stars >= 1 && result!.stars <= 3
}

export function loadResults(): Record<string, Result> {
  try {
    const data = JSON.parse(localStorage.getItem(RESULTS_KEY) ?? '{}') as Record<string, unknown>
    return Object.fromEntries(Object.entries(data).filter((entry): entry is [string, Result] => known(entry[0]) && isResult(entry[1])))
  } catch {
    return {}
  }
}

export function addToAlbum(id: string, result?: Result): void {
  localStorage.setItem(ALBUM_KEY, JSON.stringify([...new Set([...loadAlbum(), id])]))
  if (!result) return
  const results = loadResults()
  const old = results[id]
  if (old && (old.points > result.points || (old.points === result.points && old.moves <= result.moves))) return
  localStorage.setItem(RESULTS_KEY, JSON.stringify({ ...results, [id]: result }))
}

export function loadLevel(): Level {
  const level = localStorage.getItem(LEVEL_KEY)
  return isLevel(level) ? level : 'classic'
}

export function saveLevel(level: Level): void {
  localStorage.setItem(LEVEL_KEY, level)
}

export function loadTheme(): Theme {
  const theme = localStorage.getItem(THEME_KEY)
  return theme && Object.hasOwn(SETS, theme) ? theme as Theme : 'any'
}

export function saveTheme(theme: Theme): void {
  localStorage.setItem(THEME_KEY, theme)
}
