import { type Drop, type Run } from './game.ts'
import { readSlot, writeSlot } from '../slot.ts'

const KEY = 'fag.catch'

function validDrop(drop: Drop): boolean {
  return [drop.x, drop.y, drop.vy].every(Number.isFinite) && typeof drop.gold === 'boolean'
}

function valid(run: Run | null | undefined): run is Run {
  if (!run || run.over) return false
  if (!Number.isFinite(run.basket) || !Number.isFinite(run.spawn)) return false
  if (!Array.isArray(run.drops) || !run.drops.every(validDrop)) return false
  if (!Number.isSafeInteger(run.score) || run.score < 0) return false
  if (!Number.isSafeInteger(run.lives) || run.lives < 1 || run.lives > 3) return false
  return Number.isSafeInteger(run.caught) && run.caught >= 0
}

export function loadCatch(): { best: number; saved: Run | null } {
  try {
    const data = JSON.parse(readSlot(KEY) ?? '{}') as { best?: number; saved?: Run | null }
    const best = Number.isSafeInteger(data.best) && (data.best ?? 0) > 0 ? data.best! : 0
    return { best, saved: valid(data.saved) ? data.saved : null }
  } catch {
    return { best: 0, saved: null }
  }
}

export function saveCatch(run: Run | null): { best: number } {
  const prev = loadCatch()
  const best = Math.max(prev.best, run?.score ?? 0)
  const fresh = !run || run.over || (run.score === 0 && run.caught === 0 && run.lives === 3)
  writeSlot(KEY, JSON.stringify({ best, saved: fresh || !valid(run) ? null : run }))
  return { best }
}

export function clearCatch(): void {
  saveCatch(null)
}
