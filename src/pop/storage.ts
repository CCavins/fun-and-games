import { COLS, COLORS, ROWS, STONE, colorOf, hasMove, plan, type Run } from './game.ts'
import { readSlot, writeSlot } from '../slot.ts'

const KEY = 'fag.pop'

function valid(run: Run | null | undefined): run is Run {
  if (!run || run.over) return false
  if (!Array.isArray(run.cells) || run.cells.length !== COLS * ROWS) return false
  if (!run.cells.every(cell => Number.isInteger(cell) && (cell === STONE || (cell > 0 && cell < 30 && colorOf(cell) >= 1 && colorOf(cell) <= COLORS)))) return false
  if (![run.score, run.pops, run.progress].every(value => Number.isSafeInteger(value) && value >= 0)) return false
  if (!Number.isSafeInteger(run.level) || run.level < 1 || !Number.isSafeInteger(run.left) || run.left < 1) return false
  return hasMove(run.cells)
}

const whole = (value: unknown) => Number.isSafeInteger(value) && (value as number) > 0 ? value as number : 0

/** Scores from before levels aren't comparable, so they live on as a classic best. */
export function loadPop(): { best: number; level: number; classic: number; saved: Run | null } {
  try {
    const data = JSON.parse(readSlot(KEY) ?? '{}') as { best?: number; level?: number; classic?: number; saved?: Run | null }
    const old = data.classic === undefined
    const saved = old && data.saved ? { ...data.saved, level: 1, progress: 0, left: plan(1).pops, score: 0, pops: 0 } : data.saved
    return { best: old ? 0 : whole(data.best), level: whole(data.level), classic: whole(old ? data.best : data.classic), saved: valid(saved) ? saved : null }
  } catch {
    return { best: 0, level: 0, classic: 0, saved: null }
  }
}

export function savePop(run: Run | null): { best: number } {
  const prev = loadPop()
  const best = Math.max(prev.best, run?.score ?? 0)
  const level = Math.max(prev.level, run?.pops ? run.level : 0)
  const fresh = !run || run.over || run.pops === 0
  writeSlot(KEY, JSON.stringify({ best, level, classic: prev.classic, saved: fresh || !valid(run) ? null : run }))
  return { best }
}

export function clearPop(): void {
  savePop(null)
}
