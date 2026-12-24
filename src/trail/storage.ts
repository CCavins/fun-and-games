import { readSlot, writeSlot } from '../slot.ts'
import { levelOf, type Run } from './game.ts'

const KEY = 'fag.trail'

function valid(run: Run): boolean {
  if (!run || run.over || !Number.isSafeInteger(run.seed) || !Number.isSafeInteger(run.level) || run.level < 1 || run.level > 999) return false
  if (!Number.isSafeInteger(run.lives) || run.lives < 1 || run.lives > 3 || typeof run.shield !== 'boolean') return false
  if (![run.score, run.acorns].every(value => Number.isSafeInteger(value) && value >= 0)) return false
  if (![run.x, run.y, run.vx, run.vy, run.coyote, run.buffer, run.star, run.safe, run.combo, run.backX, run.backY, run.far, run.time, run.clock, run.clear].every(Number.isFinite)) return false
  if (![run.taken, run.used].every(list => Array.isArray(list) && list.every(Number.isSafeInteger))) return false
  return Array.isArray(run.foes) && run.foes.length === levelOf(run).critters.length
    && run.foes.every(foe => Boolean(foe) && Number.isFinite(foe.x) && Number.isFinite(foe.y))
}

export function loadTrail(): { best: number; level: number; saved: Run | null } {
  try {
    const data = JSON.parse(readSlot(KEY) ?? '{}') as { best?: number; level?: number; saved?: Run | null }
    const count = (value: unknown) => Number.isSafeInteger(value) && (value as number) > 0 ? value as number : 0
    return { best: count(data.best), level: count(data.level), saved: data.saved && valid(data.saved) ? data.saved : null }
  } catch {
    return { best: 0, level: 0, saved: null }
  }
}

export function saveTrail(run: Run | null): { best: number; level: number } {
  const before = loadTrail()
  const best = Math.max(before.best, run?.score ?? 0)
  const level = Math.max(before.level, run && run.score > 0 ? run.level : 0)
  const fresh = !run || run.over || (run.score === 0 && run.level === 1 && run.lives === 3)
  writeSlot(KEY, JSON.stringify({ best, level, saved: fresh || !valid(run) ? null : run }))
  return { best, level }
}

export function clearTrail(): void {
  saveTrail(null)
}
