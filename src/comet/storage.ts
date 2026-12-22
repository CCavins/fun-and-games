import { readSlot, writeSlot } from '../slot.ts'
import { H, HOLES, W, type Run } from './game.ts'

const KEY = 'fag.comet'
const isNumber = Number.isFinite as (value: unknown) => value is number

function valid(run: Run | null | undefined): run is Run {
  if (!run || run.over !== false) return false
  if (![run.seed, run.hole, run.strokes, run.score].every(value => Number.isSafeInteger(value) && value >= 0)) return false
  if (run.hole >= HOLES || !isNumber(run.clock) || run.clock < 0) return false
  if (!isNumber(run.ball?.x) || !isNumber(run.ball.y) || run.ball.x < -60 || run.ball.x > W + 60 || run.ball.y < -60 || run.ball.y > H + 60) return false
  if (!Array.isArray(run.stars) || run.stars.length !== 3 || !run.stars.every(star => typeof star === 'boolean')) return false
  return Array.isArray(run.card) && run.card.length === run.hole
    && run.card.every(line => line && [line.strokes, line.par, line.stars].every(value => Number.isSafeInteger(value) && value >= 0))
}

export function loadComet(): { best: number; card: number; saved: Run | null } {
  try {
    const data = JSON.parse(readSlot(KEY) ?? '{}') as { best?: number; card?: number; saved?: Run | null }
    const count = (value: unknown) => Number.isSafeInteger(value) && (value as number) > 0 ? value as number : 0
    return { best: count(data.best), card: count(data.card), saved: valid(data.saved) ? data.saved : null }
  } catch {
    return { best: 0, card: 0, saved: null }
  }
}

/** Also remembers the fewest strokes for a full nine holes. */
export function saveComet(run: Run | null): { best: number; card: number } {
  const previous = loadComet()
  const best = Math.max(previous.best, run?.score ?? 0)
  const strokes = run?.over ? run.card.reduce((sum, line) => sum + line.strokes, 0) : 0
  const card = strokes && (!previous.card || strokes < previous.card) ? strokes : previous.card
  const started = run && !run.over && (run.hole > 0 || run.strokes > 0)
  writeSlot(KEY, JSON.stringify({ best, card, saved: started ? run : null }))
  return { best, card }
}

export function clearComet(): void {
  saveComet(null)
}
