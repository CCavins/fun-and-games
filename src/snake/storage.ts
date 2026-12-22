import { COLS, ROWS, startRun, type Cell, type Dir, type Run } from './game.ts'
import { readSlot, writeSlot } from '../slot.ts'

const KEY = 'fag.snake'
const DIRS: Dir[] = ['up', 'down', 'left', 'right']

function validCell(cell: Cell): boolean {
  return Number.isInteger(cell.x) && Number.isInteger(cell.y)
    && cell.x >= 0 && cell.y >= 0 && cell.x < COLS && cell.y < ROWS
}

/** Saves from before stones and treats get an empty garden. */
const upgrade = (run: Run | null | undefined): Run | null => run
  ? { ...run, treat: run.treat ?? null, stones: run.stones ?? [], slow: run.slow ?? 0, chain: run.chain ?? 0, since: run.since ?? 0 } : null

function valid(run: Run | null | undefined): run is Run {
  if (!run || run.over) return false
  if (!Array.isArray(run.snake) || run.snake.length < 3 || !run.snake.every(validCell)) return false
  const seen = new Set(run.snake.map(cell => `${cell.x},${cell.y}`))
  if (seen.size !== run.snake.length) return false
  if (!validCell(run.food) || seen.has(`${run.food.x},${run.food.y}`)) return false
  if (!Array.isArray(run.stones) || !run.stones.every(cell => cell && validCell(cell) && !seen.has(`${cell.x},${cell.y}`))) return false
  if (run.treat && (!validCell(run.treat) || !['gold', 'slow', 'shrink'].includes(run.treat.kind) || !Number.isFinite(run.treat.left))) return false
  if (![run.slow, run.chain, run.since].every(Number.isSafeInteger)) return false
  if (!DIRS.includes(run.dir) || !DIRS.includes(run.nextDir)) return false
  if (!Number.isSafeInteger(run.score) || run.score < 0) return false
  if (!Number.isSafeInteger(run.eaten) || run.eaten < 0) return false
  return typeof run.live === 'boolean'
}

export function loadSnake(): { best: number; length: number; saved: Run | null } {
  try {
    const data = JSON.parse(readSlot(KEY) ?? '{}') as { best?: number; length?: number; saved?: Run | null }
    const best = Number.isSafeInteger(data.best) && (data.best ?? 0) > 0 ? data.best! : 0
    const length = Number.isSafeInteger(data.length) && (data.length ?? 0) > 0 ? data.length! : 0
    const saved = upgrade(data.saved)
    return { best, length, saved: valid(saved) ? { ...saved, live: false } : null }
  } catch {
    return { best: 0, length: 0, saved: null }
  }
}

export function saveSnake(run: Run | null): { best: number; length: number } {
  const prev = loadSnake()
  const best = Math.max(prev.best, run?.score ?? 0)
  const length = Math.max(prev.length, run?.snake.length ?? 0)
  const fresh = !run || run.over || (run.score === 0 && run.eaten === 0 && !run.live)
  const saved = fresh || !valid({ ...run, over: false }) ? null : { ...run, live: false, over: false }
  writeSlot(KEY, JSON.stringify({ best, length, saved }))
  return { best, length }
}

export function clearSnake(): void {
  saveSnake(startRun())
}
