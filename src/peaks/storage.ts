import { readSlot, writeSlot } from '../slot.ts'
import type { Run } from './game.ts'

const KEY = 'fag.peaks'

export function loadPeaks(): { best: number; saved: Run | null } {
  try {
    const data = JSON.parse(readSlot(KEY) ?? '{}') as { best?: number; saved?: Run | null }
    const best = Number.isSafeInteger(data.best) && (data.best ?? 0) > 0 ? data.best! : 0
    const saved = data.saved
    const ok = saved && !saved.over && Array.isArray(saved.tableau) && saved.tableau.length === 28
    return { best, saved: ok ? saved : null }
  } catch {
    return { best: 0, saved: null }
  }
}

export function savePeaks(run: Run | null): number {
  const before = loadPeaks()
  const best = Math.max(before.best, run?.score ?? 0)
  const fresh = !run || run.over || run.waste.length <= 1
  writeSlot(KEY, JSON.stringify({ best, saved: fresh ? null : run }))
  return best
}

export function clearPeaks(): void {
  savePeaks(null)
}
