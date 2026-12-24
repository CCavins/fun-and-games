import { readSlot, writeSlot } from '../slot.ts'
import { CATS, COLS, MAX_LIVES, MAZES, ROWS, TREATS, layout, open, startRun, type Run } from './game.ts'

const KEY = 'fag.pantry'
const DIRS = ['up', 'down', 'left', 'right']
const STATES = ['home', 'leaving', 'roam', 'eaten', 'entering']

const finite = (...values: unknown[]) => values.every(Number.isFinite)
const within = (value: number, low: number, high: number) => Number.isSafeInteger(value) && value >= low && value <= high
const cells = (list: unknown) => Array.isArray(list) && list.every(item => typeof item === 'string' && /^\d+,\d+$/.test(item))

function valid(run: Run | null | undefined): run is Run {
  if (!run || run.over || !within(run.lives, 1, MAX_LIVES) || !within(run.level, 1, 999) || !within(run.score, 0, Number.MAX_SAFE_INTEGER)) return false
  if (!finite(run.x, run.y, run.travel, run.phase, run.fright, run.ready, run.dying, run.clearing) || !within(run.eaten, 0, 999) || !within(run.combo, 0, 99) || !within(run.treats, 0, 9)) return false
  if (run.x < -1 || run.x > COLS || run.y < 0 || run.y >= ROWS || !DIRS.includes(run.dir) || !DIRS.includes(run.want)) return false
  if (!cells(run.crumbs) || !cells(run.cheese) || typeof run.extra !== 'boolean' || typeof run.moving !== 'boolean') return false
  // Every crumb left, and the mouse, must be somewhere in the maze this run is using.
  if (!within(run.maze, 0, MAZES.length - 1)) return false
  const full = layout(run.maze)
  if (!run.crumbs.every(at => full.crumbs.includes(at)) || !run.cheese.every(at => full.cheese.includes(at))) return false
  if (!open(run.maze, Math.round(run.x), Math.round(run.y))) return false
  if (run.treat && (!within(run.treat.kind, 0, TREATS.length - 1) || !finite(run.treat.left))) return false
  return Array.isArray(run.cats) && run.cats.length === CATS.length && run.cats.every((cat, i) => Boolean(cat) && cat.name === CATS[i]
    && finite(cat.x, cat.y, cat.wait) && DIRS.includes(cat.dir) && STATES.includes(cat.state) && typeof cat.scared === 'boolean')
}

export function loadPantry(): { best: number; level: number; saved: Run | null } {
  try {
    const data = JSON.parse(readSlot(KEY) ?? '{}') as { best?: number; level?: number; saved?: Run | null }
    const count = (value: unknown) => Number.isSafeInteger(value) && (value as number) > 0 ? value as number : 0
    // Runs saved before there was more than one maze were all on the first.
    const saved = data.saved ? { ...data.saved, maze: data.saved.maze ?? 0 } : null
    return { best: count(data.best), level: count(data.level), saved: valid(saved) ? saved : null }
  } catch {
    return { best: 0, level: 0, saved: null }
  }
}

export function savePantry(run: Run | null): { best: number; level: number } {
  const before = loadPantry()
  const best = Math.max(before.best, run?.score ?? 0)
  const level = Math.max(before.level, run && run.score > 0 ? run.level : 0)
  const fresh = !run || run.over || (run.score === 0 && run.level === 1)
  writeSlot(KEY, JSON.stringify({ best, level, saved: fresh || !valid(run) ? null : run }))
  return { best, level }
}

export function clearPantry(): void {
  savePantry(startRun())
}
