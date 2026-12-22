import { COLS, COLORS, ROWS, hasMove, type Run } from './game.ts'
import { readSlot, writeSlot } from '../slot.ts'

const KEY = 'fag.pop'

function valid(run: Run | null | undefined): run is Run {
  if (!run || run.over) return false
  if (!Array.isArray(run.cells) || run.cells.length !== COLS * ROWS) return false
  if (!run.cells.every(color => Number.isInteger(color) && color >= 1 && color <= COLORS)) return false
  if (!Number.isSafeInteger(run.score) || run.score < 0) return false
  if (!Number.isSafeInteger(run.pops) || run.pops < 0) return false
  return hasMove(run.cells)
}

export function loadPop(): { best: number; saved: Run | null } {
  try {
    const data = JSON.parse(readSlot(KEY) ?? '{}') as { best?: number; saved?: Run | null }
    const best = Number.isSafeInteger(data.best) && (data.best ?? 0) > 0 ? data.best! : 0
    return { best, saved: valid(data.saved) ? data.saved : null }
  } catch {
    return { best: 0, saved: null }
  }
}

export function savePop(run: Run | null): { best: number } {
  const prev = loadPop()
  const best = Math.max(prev.best, run?.score ?? 0)
  const fresh = !run || run.over || run.pops === 0
  writeSlot(KEY, JSON.stringify({ best, saved: fresh || !valid(run) ? null : run }))
  return { best }
}

export function clearPop(): void {
  savePop(null)
}
