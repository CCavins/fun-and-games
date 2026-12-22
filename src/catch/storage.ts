import { readSlot, writeSlot } from '../slot.ts'
import { startRun, type Drop, type Run } from './game.ts'

const KEY = 'fag.catch'
const KINDS = ['star', 'gold', 'meteor', 'magnet', 'slow', 'wide', 'heart']

/** Earlier saves marked gold stars with a flag instead of a kind. */
function upgrade(saved: Partial<Run>): Run {
  const drops = Array.isArray(saved.drops)
    ? (saved.drops as (Drop & { gold?: boolean })[]).map(drop => drop && typeof drop.gold === 'boolean'
      ? { kind: drop.gold ? 'gold' as const : 'star' as const, x: drop.x, y: drop.y, vy: drop.vy }
      : drop)
    : []
  return { ...startRun(), ...saved, drops }
}

function valid(run: Run): boolean {
  if (run.over) return false
  const drop = (item: Drop) => Boolean(item) && KINDS.includes(item.kind) && [item.x, item.y, item.vy].every(Number.isFinite)
  if (!Array.isArray(run.drops) || !run.drops.every(drop)) return false
  if (!Array.isArray(run.queue) || !run.queue.every(item => item && KINDS.includes(item.kind) && [item.x, item.wait].every(Number.isFinite))) return false
  if (![run.score, run.caught, run.combo].every(value => Number.isSafeInteger(value) && value >= 0)) return false
  if (!Number.isSafeInteger(run.lives) || run.lives < 1 || run.lives > 3) return false
  return [run.basket, run.spawn, run.time, run.shower, run.magnet, run.slow, run.wide].every(Number.isFinite)
}

export function loadCatch(): { best: number; saved: Run | null } {
  try {
    const data = JSON.parse(readSlot(KEY) ?? '{}') as { best?: number; saved?: Partial<Run> | null }
    const best = Number.isSafeInteger(data.best) && (data.best ?? 0) > 0 ? data.best! : 0
    const saved = data.saved && typeof data.saved === 'object' ? upgrade(data.saved) : null
    return { best, saved: saved && valid(saved) ? saved : null }
  } catch {
    return { best: 0, saved: null }
  }
}

export function saveCatch(run: Run | null): { best: number } {
  const best = Math.max(loadCatch().best, run?.score ?? 0)
  const fresh = !run || run.over || (run.score === 0 && run.caught === 0 && run.lives === 3)
  writeSlot(KEY, JSON.stringify({ best, saved: fresh || !valid(run) ? null : run }))
  return { best }
}

export function clearCatch(): void {
  saveCatch(null)
}
