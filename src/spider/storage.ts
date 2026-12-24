import { readSlot, writeSlot } from '../slot.ts'
import { startRun, type Run, type Suits } from './game.ts'

const KEY = 'fag.spider'

const suitsOf = (value: unknown): Suits => value === 2 || value === 4 ? value : 1

export function loadSpider(): { best: number; saved: Run | null; suits: Suits } {
  try {
    const data = JSON.parse(readSlot(KEY) ?? '{}') as { best?: number; saved?: Run | null; suits?: number }
    const best = Number.isSafeInteger(data.best) && (data.best ?? 0) > 0 ? data.best! : 0
    const saved = data.saved
    const ok = saved && !saved.over && Array.isArray(saved.tableau) && saved.tableau.length === 10
      && Array.isArray(saved.stock) && Array.isArray(saved.done)
      && saved.tableau.reduce((sum, pile) => sum + pile.length, saved.stock.length + saved.done.length * 13) === 104
    return { best, saved: ok ? saved : null, suits: suitsOf(data.suits) }
  } catch {
    return { best: 0, saved: null, suits: 1 }
  }
}

export function saveSpider(run: Run | null): number {
  const before = loadSpider()
  const best = Math.max(before.best, run?.score ?? 0)
  writeSlot(KEY, JSON.stringify({ best, suits: run?.suits ?? before.suits, saved: !run || run.over || run.moves === 0 ? null : run }))
  return best
}

export function clearSpider(): void {
  saveSpider(startRun(loadSpider().suits))
}
