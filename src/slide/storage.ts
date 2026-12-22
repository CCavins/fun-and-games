import { BOARDS, PICTURES, solvable, solved, type Run } from './game.ts'
import { readSlot, writeSlot } from '../slot.ts'

const KEY = 'fag.slide'

function valid(run: Run | null | undefined): run is Run {
  if (!run || run.over !== false || (run.size !== 3 && run.size !== 4)) return false
  if (!Array.isArray(run.tiles) || run.tiles.length !== run.size * run.size) return false
  if (new Set(run.tiles).size !== run.tiles.length || !run.tiles.every(tile => Number.isInteger(tile) && tile >= 0 && tile < run.tiles.length)) return false
  if (!solvable(run.tiles, run.size)) return false
  if (![run.moves, run.score].every(value => Number.isSafeInteger(value) && value >= 0) || !(run.par > 0)) return false
  if (!Number.isInteger(run.picture) || run.picture < 0 || run.picture >= PICTURES) return false
  if (!Array.isArray(run.stars) || run.stars.length >= BOARDS.length || !run.stars.every(count => count >= 1 && count <= 3)) return false
  // A finished board is only kept for the moment before the next is dealt.
  return !solved(run.tiles) || run.stars.length > 0
}

const whole = (value: unknown) => Number.isSafeInteger(value) && (value as number) > 0 ? value as number : 0

/** Runs used to go on forever, so those scores live on as a classic best. */
export function loadSlide(): { best: number; classic: number; saved: Run | null } {
  try {
    const data = JSON.parse(readSlot(KEY) ?? '{}') as { best?: number; classic?: number; saved?: Run | null }
    const old = data.classic === undefined
    const saved = old && data.saved ? { ...data.saved, par: data.saved.size === 4 ? 60 : 24, picture: 0, score: 0, stars: [] } : data.saved
    return { best: old ? 0 : whole(data.best), classic: whole(old ? data.best : data.classic), saved: valid(saved) ? saved : null }
  } catch {
    return { best: 0, classic: 0, saved: null }
  }
}

export function saveSlide(run: Run | null): { best: number } {
  const prev = loadSlide()
  const best = Math.max(prev.best, run?.score ?? 0)
  const fresh = !run || (run.moves === 0 && !run.stars.length)
  writeSlot(KEY, JSON.stringify({ best, classic: prev.classic, saved: fresh || !valid(run) ? null : run }))
  return { best }
}

export function clearSlide(): void {
  saveSlide(null)
}
