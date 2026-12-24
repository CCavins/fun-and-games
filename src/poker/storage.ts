import { readSlot, writeSlot } from '../slot.ts'
import { startRun, type Run } from './game.ts'

const KEY = 'fag.poker'

export function loadPoker(): { best: number; saved: Run | null } {
  try {
    const data = JSON.parse(readSlot(KEY) ?? '{}') as { best?: number; saved?: Run | null }
    const best = Number.isSafeInteger(data.best) && (data.best ?? 0) > 0 ? data.best! : 0
    const saved = data.saved
    const ok = saved && !saved.over && Array.isArray(saved.hand) && Array.isArray(saved.deck) && Array.isArray(saved.held)
      && (saved.phase === 'bet' || (saved.phase === 'hold' && saved.hand.length === 5))
      && Number.isSafeInteger(saved.credits) && saved.credits >= 0 && saved.bet >= 1 && saved.bet <= 5
    return { best, saved: ok ? saved : null }
  } catch {
    return { best: 0, saved: null }
  }
}

export function savePoker(run: Run | null): number {
  const before = loadPoker()
  // Starting credits alone are not a score worth keeping.
  const best = Math.max(before.best, run?.hands ? run.score : 0)
  writeSlot(KEY, JSON.stringify({ best, saved: !run || run.over || (!run.hands && run.phase === 'bet') ? null : run }))
  return best
}

export function clearPoker(): void {
  savePoker(startRun())
}
