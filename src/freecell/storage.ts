import { readSlot, writeSlot } from '../slot.ts'
import { startRun, type Run } from './game.ts'

const KEY = 'fag.freecell'

export function loadFreecell(): { best: number; wins: number; saved: Run | null } {
  try {
    const data = JSON.parse(readSlot(KEY) ?? '{}') as { best?: number; wins?: number; saved?: Run | null }
    const whole = (value: unknown) => Number.isSafeInteger(value) && (value as number) > 0 ? value as number : 0
    const saved = data.saved
    const ok = saved && !saved.over && Array.isArray(saved.tableau) && saved.tableau.length === 8 && Array.isArray(saved.cells) && saved.cells.length === 4
      && Array.isArray(saved.foundations) && saved.foundations.length === 4
      && [...saved.tableau, ...saved.foundations].reduce((sum, pile) => sum + pile.length, saved.cells.filter(Boolean).length) === 52
    return { best: whole(data.best), wins: whole(data.wins), saved: ok ? saved : null }
  } catch {
    return { best: 0, wins: 0, saved: null }
  }
}

export function saveFreecell(run: Run | null): number {
  const before = loadFreecell()
  const best = Math.max(before.best, run?.score ?? 0)
  // A win is saved once; the finished run is dropped from the slot.
  const wins = before.wins + (run?.won && before.saved ? 1 : 0)
  writeSlot(KEY, JSON.stringify({ best, wins, saved: !run || run.over || run.moves === 0 ? null : run }))
  return best
}

export function clearFreecell(): void {
  saveFreecell(startRun())
}
