import { startRun, type Brick, type Run } from './game.ts'
import { readSlot, writeSlot } from '../slot.ts'

const KEY = 'fag.bounce'

function validBrick(brick: Brick): boolean {
  return [brick.x, brick.y, brick.w, brick.h, brick.hp, brick.max].every(Number.isFinite)
    && brick.w > 0 && brick.h > 0 && brick.hp >= 0 && brick.max >= 1 && brick.hp <= brick.max
    && Number.isInteger(brick.row) && brick.row >= 0
}

function valid(run: Run | null | undefined): run is Run {
  if (!run || !Number.isSafeInteger(run.level) || run.level < 1) return false
  if (!Number.isSafeInteger(run.score) || run.score < 0) return false
  if (!Number.isSafeInteger(run.lives) || run.lives < 1 || run.lives > 3) return false
  if (!Number.isFinite(run.paddle) || run.over) return false
  if (!run.ball || ![run.ball.x, run.ball.y, run.ball.vx, run.ball.vy].every(Number.isFinite)) return false
  if (!Array.isArray(run.bricks) || !run.bricks.length || !run.bricks.every(validBrick)) return false
  return typeof run.stuck === 'boolean' && Number.isSafeInteger(run.cleared)
}

export function loadBounce(): { best: number; level: number; saved: Run | null } {
  try {
    const data = JSON.parse(readSlot(KEY) ?? '{}') as { best?: number; level?: number; saved?: Run | null }
    const best = Number.isSafeInteger(data.best) && (data.best ?? 0) > 0 ? data.best! : 0
    const level = Number.isSafeInteger(data.level) && (data.level ?? 0) > 0 ? data.level! : 0
    return { best, level, saved: valid(data.saved) ? data.saved : null }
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
