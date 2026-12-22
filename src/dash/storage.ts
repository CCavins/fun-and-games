import { readSlot, writeSlot } from '../slot.ts'
import { LANES, startRun, type Item, type Run } from './game.ts'

const KEY = 'fag.dash'
const KINDS = ['rock', 'log', 'coin', 'shield', 'magnet']

function validItem(item: Item | null | undefined): boolean {
  return Boolean(item) && KINDS.includes(item!.kind) && Number.isInteger(item!.lane) && item!.lane >= 0 && item!.lane < LANES && Number.isFinite(item!.y)
}

/** Fill in anything a save from an earlier version didn't have. */
function upgrade(saved: Partial<Run> & { rocks?: { lane: number; y: number }[] }): Run {
  const { rocks, ...rest } = saved
  const items = rest.items ?? (Array.isArray(rocks) ? rocks.map(rock => ({ kind: 'rock' as const, lane: rock?.lane, y: rock?.y })) : [])
  const run = { ...startRun(), ...rest, items }
  // Older runs scored distance faster. Keep those points as a bonus.
  if (rest.bonus === undefined) run.bonus = Math.max(0, run.score - Math.floor(run.distance / 20))
  return run
}

function valid(run: Run): boolean {
  if (run.over || !Number.isInteger(run.lane) || run.lane < 0 || run.lane >= LANES) return false
  if (!Array.isArray(run.items) || !run.items.every(validItem)) return false
  if (![run.score, run.bonus, run.coins, run.streak].every(value => Number.isSafeInteger(value) && value >= 0)) return false
  if (!Number.isSafeInteger(run.lives) || run.lives < 1 || run.lives > 3 || typeof run.shield !== 'boolean') return false
  return [run.distance, run.spawn, run.open, run.magnet, run.air, run.grace, run.from, run.since].every(Number.isFinite)
}

export function loadDash(): { best: number; saved: Run | null } {
  try {
    const data = JSON.parse(readSlot(KEY) ?? '{}') as { best?: number; saved?: Partial<Run> | null }
    const best = Number.isSafeInteger(data.best) && (data.best ?? 0) > 0 ? data.best! : 0
    const saved = data.saved && typeof data.saved === 'object' ? upgrade(data.saved) : null
    return { best, saved: saved && valid(saved) ? saved : null }
  } catch {
    return { best: 0, saved: null }
  }
}

export function saveDash(run: Run | null): { best: number } {
  const best = Math.max(loadDash().best, run?.score ?? 0)
  const fresh = !run || run.over || (run.score === 0 && run.lives === 3 && run.distance < 20)
  writeSlot(KEY, JSON.stringify({ best, saved: fresh || !valid(run) ? null : run }))
  return { best }
}

export function clearDash(): void {
  saveDash(null)
}
