import type { Climb } from './game.ts'
import { readSlot, writeSlot } from '../slot.ts'

const KEY = 'fag.hop'

export function loadClimb(): { best: number; saved: Climb | null } {
  try {
    const { best, saved } = JSON.parse(readSlot(KEY) ?? '{}')
    const valid = saved && [saved.hearts, saved.hops, saved.score].every(Number.isSafeInteger)
      && saved.hearts > 0 && saved.hearts <= 3 && saved.hops >= 0 && saved.score >= 0
    return {
      best: Number.isSafeInteger(best) && best > 0 ? best : 0,
      saved: valid ? saved : null,
    }
  } catch {
    return { best: 0, saved: null }
  }
}

export function saveClimb(climb: Climb): number {
  const best = Math.max(climb.score, loadClimb().best)
  const saved = climb.hearts && (climb.hops || climb.hearts < 3) ? climb : null
  writeSlot(KEY, JSON.stringify({ best, saved }))
  return best
}
