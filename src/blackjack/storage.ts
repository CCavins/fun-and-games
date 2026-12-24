import { readSlot, writeSlot } from '../slot.ts'
import type { Run } from './game.ts'

const KEY = 'fag.blackjack'

export function loadBlackjack(): { best: number; saved: Run | null } {
  try {
    const data = JSON.parse(readSlot(KEY) ?? '{}') as { best?: number; saved?: Run | null }
    const best = Number.isSafeInteger(data.best) && (data.best ?? 0) > 0 ? data.best! : 0
    const saved = data.saved
    const ok = saved && !saved.over && Array.isArray(saved.hands) && Array.isArray(saved.shoe) && typeof saved.phase === 'string' && Number.isSafeInteger(saved.chips)
    return { best, saved: ok ? saved : null }
  } catch {
    return { best: 0, saved: null }
  }
}

export function saveBlackjack(run: Run | null): number {
  const before = loadBlackjack()
  const best = Math.max(before.best, run?.score ?? 0)
  writeSlot(KEY, JSON.stringify({ best, saved: !run || run.over ? null : run }))
  return best
}

export function clearBlackjack(): void {
  saveBlackjack(null)
}
