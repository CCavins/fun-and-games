import { random as roll } from '../slot.ts'

/** Burrow Sweep: uncover a meadow without waking the buried boom-seeds. */
export type SizeId = 'small' | 'medium' | 'large'
export type DifficultyId = 'easy' | 'normal' | 'hard'

export const SIZES: Record<SizeId, { name: string; cols: number; rows: number }> = {
  small: { name: 'Small', cols: 9, rows: 9 },
  medium: { name: 'Medium', cols: 12, rows: 12 },
  large: { name: 'Large', cols: 16, rows: 16 },
}

export const DIFFICULTIES: Record<DifficultyId, { name: string; share: number }> = {
  easy: { name: 'Easy', share: 0.1 },
  normal: { name: 'Normal', share: 0.14 },
  hard: { name: 'Hard', share: 0.2 },
}

export const SIZE_IDS = Object.keys(SIZES) as SizeId[]
export const DIFFICULTY_IDS = Object.keys(DIFFICULTIES) as DifficultyId[]

/** Older saves used one combined level. */
export const LEGACY_LEVELS: Record<string, { size: SizeId; difficulty: DifficultyId }> = {
  meadow: { size: 'small', difficulty: 'normal' },
  grove: { size: 'medium', difficulty: 'normal' },
  thicket: { size: 'large', difficulty: 'normal' },
}

export function mineCount(size: SizeId, difficulty: DifficultyId): number {
  const { cols, rows } = SIZES[size]
  const room = cols * rows - 9
  return Math.max(1, Math.min(room, Math.round(cols * rows * DIFFICULTIES[difficulty].share)))
}

export function setupName(size: SizeId, difficulty: DifficultyId): string {
  return `${SIZES[size].name} · ${DIFFICULTIES[difficulty].name}`
}

export interface Cell {
  mine: boolean
  open: boolean
  flag: boolean
  /** How many mines touch this cell. */
  near: number
}

export interface Run {
  size: SizeId
  difficulty: DifficultyId
  cols: number
  rows: number
  mines: number
  cells: Cell[]
  /** Mines are planted on the first dig, so that dig is always safe. */
  planted: boolean
  opened: number
  flags: number
  time: number
  score: number
  over: boolean
  won: boolean
  /** The mine that ended the run, or -1. */
  boom: number
}

export type Event =
  | { type: 'dig'; index: number; opened: number[] }
  | { type: 'flag'; index: number; on: boolean }
  | { type: 'chord'; index: number; opened: number[] }
  | { type: 'boom'; index: number }
  | { type: 'win'; bonus: number }
  | { type: 'deny' }

const at = (run: Run, x: number, y: number) => y * run.cols + x
const inside = (run: Run, x: number, y: number) => x >= 0 && y >= 0 && x < run.cols && y < run.rows

export function neighbors(run: Run, index: number): number[] {
  const x = index % run.cols
  const y = Math.floor(index / run.cols)
  const out: number[] = []
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
    if (!dx && !dy) continue
    if (inside(run, x + dx, y + dy)) out.push(at(run, x + dx, y + dy))
  }
  return out
}

function blank(size: SizeId, difficulty: DifficultyId): Run {
  const { cols, rows } = SIZES[size]
  const mines = mineCount(size, difficulty)
  return {
    size, difficulty, cols, rows, mines,
    cells: Array.from({ length: cols * rows }, () => ({ mine: false, open: false, flag: false, near: 0 })),
    planted: false, opened: 0, flags: 0, time: 0, score: 0, over: false, won: false, boom: -1,
  }
}

export function startRun(size: SizeId = 'small', difficulty: DifficultyId = 'normal'): Run {
  return blank(size, difficulty)
}

function countNear(run: Run): void {
  for (let i = 0; i < run.cells.length; i++) {
    run.cells[i]!.near = neighbors(run, i).filter(n => run.cells[n]!.mine).length
  }
}

/** Place mines after the first dig, keeping that cell and its neighbors clear when there is room. */
export function plant(run: Run, safe: number, random: () => number = roll): void {
  if (run.planted) return
  const blocked = new Set([safe, ...neighbors(run, safe)])
  let spots = run.cells.map((_, i) => i).filter(i => !blocked.has(i))
  if (spots.length < run.mines) spots = run.cells.map((_, i) => i).filter(i => i !== safe)
  for (let i = spots.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1))
    ;[spots[i], spots[j]] = [spots[j]!, spots[i]!]
  }
  for (const i of spots.slice(0, run.mines)) run.cells[i]!.mine = true
  countNear(run)
  run.planted = true
}

function flood(run: Run, start: number): number[] {
  const opened: number[] = []
  const stack = [start]
  while (stack.length) {
    const i = stack.pop()!
    const cell = run.cells[i]!
    if (cell.open || cell.flag || cell.mine) continue
    cell.open = true
    run.opened++
    run.score += 10
    opened.push(i)
    if (cell.near === 0) stack.push(...neighbors(run, i))
  }
  return opened
}

function finish(run: Run, events: Event[]): void {
  if (run.opened !== run.cols * run.rows - run.mines) return
  run.won = true
  run.over = true
  for (const cell of run.cells) if (cell.mine) cell.flag = true
  run.flags = run.mines
  const pace = run.difficulty === 'hard' ? 8 : run.difficulty === 'normal' ? 5 : 3
  const bonus = 200 + run.mines * 20 + Math.max(0, 240 - Math.floor(run.time)) * pace
  run.score += bonus
  events.push({ type: 'win', bonus })
}

function lose(run: Run, index: number, events: Event[]): void {
  run.cells[index]!.open = true
  run.over = true
  run.boom = index
  events.push({ type: 'boom', index })
}

export function dig(run: Run, index: number, random: () => number = roll): Event[] {
  if (run.over || index < 0 || index >= run.cells.length) return [{ type: 'deny' }]
  const cell = run.cells[index]!
  if (cell.open) return chord(run, index, random)
  if (cell.flag) return [{ type: 'deny' }]
  plant(run, index, random)
  if (cell.mine) {
    const events: Event[] = []
    lose(run, index, events)
    return events
  }
  const opened = flood(run, index)
  const events: Event[] = [{ type: 'dig', index, opened }]
  finish(run, events)
  return events
}

export function flag(run: Run, index: number): Event[] {
  if (run.over || index < 0 || index >= run.cells.length) return [{ type: 'deny' }]
  const cell = run.cells[index]!
  if (cell.open) return [{ type: 'deny' }]
  cell.flag = !cell.flag
  run.flags += cell.flag ? 1 : -1
  return [{ type: 'flag', index, on: cell.flag }]
}

/** Open every unflagged neighbor of a number once the right number of flags touch it. */
export function chord(run: Run, index: number, random: () => number = roll): Event[] {
  if (run.over) return [{ type: 'deny' }]
  const cell = run.cells[index]
  if (!cell?.open || cell.near === 0) return [{ type: 'deny' }]
  const around = neighbors(run, index)
  if (around.filter(i => run.cells[i]!.flag).length !== cell.near) return [{ type: 'deny' }]
  const opened: number[] = []
  const events: Event[] = []
  for (const i of around) {
    const next = run.cells[i]!
    if (next.open || next.flag) continue
    if (!run.planted) plant(run, i, random)
    if (next.mine) {
      lose(run, i, events)
      return events
    }
    opened.push(...flood(run, i))
  }
  if (!opened.length) return [{ type: 'deny' }]
  events.push({ type: 'chord', index, opened })
  finish(run, events)
  return events
}

export function tick(run: Run, dt: number): void {
  if (run.planted && !run.over) run.time += dt
}

export const left = (run: Run) => run.mines - run.flags
