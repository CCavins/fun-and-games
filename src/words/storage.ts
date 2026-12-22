import { readSlot, writeSlot } from '../slot.ts'
import { LIVES, SIZE, WORDS, type Run } from './game.ts'

const KEY = 'fag.words'
const count = (value: unknown) => Number.isSafeInteger(value) && (value as number) > 0 ? value as number : 0

function valid(run: Run | null | undefined): run is Run {
  if (!run || run.over !== false || typeof run.longest !== 'string') return false
  if (![run.nextId, run.score, run.level, run.climbed, run.words, run.lives, run.shuffles, run.streak].every(value => Number.isSafeInteger(value) && value >= 0)) return false
  if (!Number.isSafeInteger(run.left) || run.left < 1 || run.left > WORDS) return false
  if (run.level < 1 || run.lives < 1 || run.lives > LIVES) return false
  return Array.isArray(run.tiles) && run.tiles.length === SIZE && run.tiles.every(tile =>
    tile && Number.isSafeInteger(tile.id) && /^[a-z]$/.test(tile.letter) && ['plain', 'gold', 'thorn'].includes(tile.kind) && Number.isSafeInteger(tile.timer))
}

export function loadWords(): { best: number; longest: string; saved: Run | null } {
  try {
    const data = JSON.parse(readSlot(KEY) ?? '{}') as { best?: number; longest?: string; saved?: Run | null }
    // Runs from before the word limit start with a full set.
    const saved = data.saved && typeof data.saved === 'object' ? { ...data.saved, left: data.saved.left ?? WORDS } : null
    return { best: count(data.best), longest: typeof data.longest === 'string' && /^[a-z]{0,15}$/.test(data.longest) ? data.longest : '', saved: valid(saved) ? saved : null }
  } catch {
    return { best: 0, longest: '', saved: null }
  }
}

export function saveWords(run: Run | null): { best: number; longest: string } {
  const previous = loadWords()
  const best = Math.max(previous.best, run?.score ?? 0)
  const longest = run && run.longest.length > previous.longest.length ? run.longest : previous.longest
  writeSlot(KEY, JSON.stringify({ best, longest, saved: run && !run.over && run.words ? run : null }))
  return { best, longest }
}

export function clearWords(): void {
  saveWords(null)
}
