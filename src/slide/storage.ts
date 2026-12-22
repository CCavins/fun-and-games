import { solvable, solved, type Run } from './game.ts'
import { readSlot, writeSlot } from '../slot.ts'

const KEY = 'fag.slide'

function valid(run: Run | null | undefined): run is Run {
  if (!run || (run.size !== 3 && run.size !== 4)) return false
  if (!Array.isArray(run.tiles) || run.tiles.length !== run.size * run.size) return false
  const seen = new Set(run.tiles)
  if (seen.size !== run.tiles.length || !run.tiles.every(tile => Number.isInteger(tile) && tile >= 0 && tile < run.tiles.length)) return false
  if (!solvable(run.tiles, run.size) || solved(run.tiles)) return false
  if (!Number.isSafeInteger(run.moves) || run.moves < 0) return false
  if (!Number.isSafeInteger(run.score) || run.score < 0) return false
  return Number.isSafeInteger(run.solvedCount) && run.solvedCount >= 0 && run.over === false
}

export function loadSlide(): { best: number; saved: Run | null } {
  try {
    const data = JSON.parse(readSlot(KEY) ?? '{}') as { best?: number; saved?: Run | null }
    const best = Number.isSafeInteger(data.best) && (data.best ?? 0) > 0 ? data.best! : 0
    return { best, saved: valid(data.saved) ? data.saved : null }
  } catch {
    return { best: 0, saved: null }
  }
}

export function saveSlide(run: Run | null): { best: number } {
  const prev = loadSlide()
  const best = Math.max(prev.best, run?.score ?? 0)
  const fresh = !run || (run.moves === 0 && run.score === 0 && run.solvedCount === 0)
  writeSlot(KEY, JSON.stringify({ best, saved: fresh || !valid(run) ? null : run }))
  return { best }
}

export function clearSlide(): void {
  saveSlide(null)
}
