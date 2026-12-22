import { cleared, hide, type Card, type Run } from './game.ts'
import { readSlot, writeSlot } from '../slot.ts'

const KEY = 'fag.match'

function validCard(card: Card, faces: number): boolean {
  return Number.isInteger(card.face) && card.face >= 0 && card.face < faces && typeof card.matched === 'boolean'
    && (card.trait === undefined || ['peek', 'wild', 'swap'].includes(card.trait))
}

function valid(run: Run | null | undefined): run is Run {
  if (!run || run.over || !Number.isSafeInteger(run.round) || run.round < 1) return false
  // Boards from before the current sizes keep the size and limit they were dealt with.
  if (run.cols !== 3 && run.cols !== 4) return false
  if (!Number.isInteger(run.rows) || run.rows < 4 || run.rows > 6 || !Number.isInteger(run.budget) || run.budget < 1 || run.budget > 99) return false
  if (!Array.isArray(run.cards) || run.cards.length !== run.cols * run.rows) return false
  if (!run.cards.every(card => validCard(card, (run.cols * run.rows) / 2))) return false
  const counts = new Map<number, number>()
  for (const card of run.cards) counts.set(card.face, (counts.get(card.face) ?? 0) + 1)
  if ([...counts.values()].some(count => count !== 2) || counts.size !== run.cards.length / 2) return false
  if (!Number.isSafeInteger(run.score) || run.score < 0) return false
  if (!Number.isSafeInteger(run.moves) || run.moves < 0 || run.moves > run.budget) return false
  if (!Number.isSafeInteger(run.combo) || run.combo < 0) return false
  if (!Array.isArray(run.open) || run.open.length > 2) return false
  return run.open.every(index => Number.isInteger(index) && index >= 0 && index < run.cards.length)
}

export function loadMatch(): { best: number; round: number; saved: Run | null } {
  try {
    const data = JSON.parse(readSlot(KEY) ?? '{}') as { best?: number; round?: number; saved?: Run | null }
    const best = Number.isSafeInteger(data.best) && (data.best ?? 0) > 0 ? data.best! : 0
    const round = Number.isSafeInteger(data.round) && (data.round ?? 0) > 0 ? data.round! : 0
    if (!valid(data.saved)) return { best, round, saved: null }
    const saved = hide(data.saved)
    return { best, round, saved: cleared(saved) ? saved : saved.moves >= saved.budget ? null : saved }
  } catch {
    return { best: 0, round: 0, saved: null }
  }
}

export function saveMatch(run: Run | null): { best: number; round: number } {
  const prev = loadMatch()
  const best = Math.max(prev.best, run?.score ?? 0)
  const round = Math.max(prev.round, run?.round ?? 0)
  const keep = run && !run.over && (run.moves > 0 || run.round > 1 || run.open.length > 0 || run.cards.some(card => card.matched))
  const saved = keep && valid({ ...run, over: false }) ? hide(run) : null
  writeSlot(KEY, JSON.stringify({ best, round, saved }))
  return { best, round }
}

export function clearMatch(): void {
  saveMatch(null)
}
