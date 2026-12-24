import { readSlot, writeSlot } from '../slot.ts'
import { startRun, type Run } from './game.ts'

const KEY = 'fag.solitaire'

export function loadSolitaire(): { best: number; saved: Run | null } {
  try {
    const data = JSON.parse(readSlot(KEY) ?? '{}') as { best?: number; saved?: Run | null }
    const best = Number.isSafeInteger(data.best) && (data.best ?? 0) > 0 ? data.best! : 0
    const saved = data.saved
    const ok = saved && !saved.over && Array.isArray(saved.tableau) && saved.tableau.length === 7 && Array.isArray(saved.foundations) && saved.foundations.length === 4
    return { best, saved: ok ? saved : null }
  } catch {
    return { best: 0, saved: null }
  }
}

export function saveSolitaire(run: Run | null): number {
  const before = loadSolitaire()
  const best = Math.max(before.best, run?.score ?? 0)
  writeSlot(KEY, JSON.stringify({ best, saved: !run || run.over || run.moves === 0 ? null : run }))
  return best
}

export function clearSolitaire(): void {
  saveSolitaire(startRun())
}
