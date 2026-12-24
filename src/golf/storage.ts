import { readSlot, writeSlot } from '../slot.ts'
import type { Run } from './game.ts'

const KEY = 'fag.golf'

export function loadGolf(): { best: number; saved: Run | null } {
  try {
    const data = JSON.parse(readSlot(KEY) ?? '{}') as { best?: number; saved?: Run | null }
    const best = Number.isSafeInteger(data.best) && (data.best ?? 0) > 0 ? data.best! : 0
    const saved = data.saved
    const ok = saved && !saved.over && Array.isArray(saved.columns) && saved.columns.length === 7
    // A single deal saved before there was a course carries on as the first hole.
    return { best, saved: ok ? { ...saved, hole: saved.hole ?? 1, strokes: saved.strokes ?? [], done: saved.done ?? false } : null }
  } catch {
    return { best: 0, saved: null }
  }
}

export function saveGolf(run: Run | null): number {
  const before = loadGolf()
  const best = Math.max(before.best, run?.score ?? 0)
  const fresh = !run || run.over || (run.hole === 1 && run.waste.length <= 1)
  writeSlot(KEY, JSON.stringify({ best, saved: fresh ? null : run }))
  return best
}

export function clearGolf(): void {
  saveGolf(null)
}
