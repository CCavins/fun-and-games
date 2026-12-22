import { serve, startRun, type Brick, type Run } from './game.ts'
import { readSlot, writeSlot } from '../slot.ts'

const KEY = 'fag.bounce'

const numbers = (...values: unknown[]) => values.every(Number.isFinite)

function validBrick(brick: Brick | null): boolean {
  return Boolean(brick) && numbers(brick!.x, brick!.y, brick!.w, brick!.h, brick!.hp, brick!.max, brick!.home, brick!.sway)
    && ['plain', 'bomb', 'gift', 'core'].includes(brick!.kind)
    && brick!.w > 0 && brick!.h > 0 && brick!.hp >= 0 && brick!.max >= 1 && brick!.hp <= brick!.max
    && Number.isInteger(brick!.row) && brick!.row >= 0
}

/** Saves from before multi-ball held one ball and plain bricks. */
function upgrade(saved: unknown): Run | null {
  const run = saved as (Run & { ball?: Run['balls'][number] }) | null | undefined
  if (!run || !run.ball || run.balls || !Array.isArray(run.bricks)) return run ?? null
  const { ball, ...rest } = run
  const bricks = run.bricks.map(brick => brick && ({ ...brick, kind: 'plain' as const, home: brick.x, sway: 0 }))
  const next = { ...rest, balls: [ball], bricks, pickups: [], combo: 0, wide: 0, fire: 0, time: 0 }
  return run.stuck ? serve(next) : next
}

function valid(run: Run | null | undefined): run is Run {
  if (!run || !Number.isSafeInteger(run.level) || run.level < 1) return false
  if (!Number.isSafeInteger(run.score) || run.score < 0) return false
  if (!Number.isSafeInteger(run.lives) || run.lives < 1 || run.lives > 3) return false
  if (!Number.isFinite(run.paddle) || run.over) return false
  if (!Array.isArray(run.balls) || !run.balls.length || !run.balls.every(ball => ball && numbers(ball.x, ball.y, ball.vx, ball.vy))) return false
  if (!Array.isArray(run.pickups) || !run.pickups.every(item => item && numbers(item.x, item.y) && ['multi', 'wide', 'fire', 'heart'].includes(item.kind))) return false
  if (!numbers(run.combo, run.wide, run.fire, run.time)) return false
  if (!Array.isArray(run.bricks) || !run.bricks.length || !run.bricks.every(validBrick)) return false
  return typeof run.stuck === 'boolean' && Number.isSafeInteger(run.cleared)
}

export function loadBounce(): { best: number; level: number; saved: Run | null } {
  try {
    const data = JSON.parse(readSlot(KEY) ?? '{}') as { best?: number; level?: number; saved?: Run | null }
    const best = Number.isSafeInteger(data.best) && (data.best ?? 0) > 0 ? data.best! : 0
    const level = Number.isSafeInteger(data.level) && (data.level ?? 0) > 0 ? data.level! : 0
    const saved = upgrade(data.saved)
    return { best, level, saved: valid(saved) ? saved : null }
  } catch {
    return { best: 0, level: 0, saved: null }
  }
}

export function saveBounce(run: Run | null): { best: number; level: number } {
  const prev = loadBounce()
  const best = Math.max(prev.best, run?.score ?? 0)
  const level = Math.max(prev.level, run?.level ?? 0, run?.cleared ?? 0)
  const fresh = !run || run.over || run.lives < 1 || (run.score === 0 && run.lives === 3 && run.level === 1 && run.stuck)
  writeSlot(KEY, JSON.stringify({ best, level, saved: fresh || !valid(run) ? null : run }))
  return { best, level }
}

export function clearBounce(): void {
  saveBounce(startRun())
}
