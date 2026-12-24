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
  /** Lay mines so the board can be solved without guessing. */
  fair: boolean
  /** A hint was used, so the time does not count as a best. */
  hinted: boolean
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

function blank(size: SizeId, difficulty: DifficultyId, fair: boolean): Run {
  const { cols, rows } = SIZES[size]
  const mines = mineCount(size, difficulty)
  return {
    size, difficulty, cols, rows, mines,
    cells: Array.from({ length: cols * rows }, () => ({ mine: false, open: false, flag: false, near: 0 })),
    planted: false, opened: 0, flags: 0, time: 0, score: 0, over: false, won: false, boom: -1, fair, hinted: false,
  }
}

export function startRun(size: SizeId = 'small', difficulty: DifficultyId = 'normal', fair = false): Run {
  return blank(size, difficulty, fair)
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
  const shuffle = () => {
    for (let i = spots.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1))
      ;[spots[i], spots[j]] = [spots[j]!, spots[i]!]
    }
  }
  shuffle()
  for (let layout = 0; layout < 8; layout++) {
    if (layout) {
      shuffle()
      for (const cell of run.cells) cell.mine = false
    }
    for (const i of spots.slice(0, run.mines)) run.cells[i]!.mine = true
    countNear(run)
    if (!run.fair || untangle(run, safe, random)) break
  }
  run.planted = true
}

/** What can be proved from the numbers showing, without looking at where the mines are. */
export function deduce(run: Run, seen: boolean[], mined: boolean[]): { safe: Set<number>; mines: Set<number> } {
  const safe = new Set<number>()
  const mines = new Set<number>()
  const rules: { cells: number[]; count: number }[] = []
  const touching = new Map<number, number[]>()
  for (let i = 0; i < run.cells.length; i++) {
    if (!seen[i] || !run.cells[i]!.near) continue
    const around = neighbors(run, i)
    const cells = around.filter(n => !seen[n] && !mined[n])
    if (!cells.length) continue
    const count = run.cells[i]!.near - around.filter(n => mined[n]).length
    for (const n of cells) touching.set(n, [...touching.get(n) ?? [], rules.length])
    rules.push({ cells, count })
  }
  const settle = (cells: number[], count: number) => {
    if (count === 0) for (const n of cells) safe.add(n)
    else if (count === cells.length) for (const n of cells) mines.add(n)
  }
  rules.forEach((rule, at) => {
    settle(rule.cells, rule.count)
    // If every tile of this number also touches another, the difference between them is known.
    for (const other of new Set(rule.cells.flatMap(n => touching.get(n)!))) {
      if (other === at) continue
      const wider = rules[other]!
      if (wider.cells.length <= rule.cells.length || !rule.cells.every(n => wider.cells.includes(n))) continue
      settle(wider.cells.filter(n => !rule.cells.includes(n)), wider.count - rule.count)
    }
  })
  if (!safe.size && !mines.size) {
    const unknown = run.cells.flatMap((_, i) => seen[i] || mined[i] ? [] : [i])
    settle(unknown, run.mines - mined.filter(Boolean).length)
  }
  return { safe, mines }
}

/** Play the board by logic alone from the first dig. Returns what was still unknown where it got stuck. */
export function solve(run: Run, start: number): { solved: boolean; seen: boolean[]; mined: boolean[] } {
  const seen = Array<boolean>(run.cells.length).fill(false)
  const mined = Array<boolean>(run.cells.length).fill(false)
  let count = 0
  const reveal = (from: number) => {
    const stack = [from]
    while (stack.length) {
      const i = stack.pop()!
      if (seen[i] || run.cells[i]!.mine) continue
      seen[i] = true
      count++
      if (!run.cells[i]!.near) stack.push(...neighbors(run, i))
    }
  }
  reveal(start)
  while (count < run.cells.length - run.mines) {
    const found = deduce(run, seen, mined)
    if (!found.safe.size && !found.mines.size) return { solved: false, seen, mined }
    for (const i of found.mines) mined[i] = true
    for (const i of found.safe) reveal(i)
  }
  return { solved: true, seen, mined }
}

/** Where logic runs out, move a mine out of the way and try again. */
function untangle(run: Run, safe: number, random: () => number): boolean {
  const keep = new Set([safe, ...neighbors(run, safe)])
  const pick = (list: number[]) => list[Math.floor(random() * list.length)]!
  for (let attempt = 0; attempt < 400; attempt++) {
    const { solved, seen, mined } = solve(run, safe)
    if (solved) return true
    const beside = (i: number) => neighbors(run, i).some(n => seen[n])
    const stuck = run.cells.flatMap((cell, i) => cell.mine && !mined[i] && beside(i) ? [i] : [])
    const free = run.cells.flatMap((cell, i) => !cell.mine && !seen[i] && !keep.has(i) ? [i] : [])
    const away = free.filter(i => !beside(i))
    const from = stuck.length ? pick(stuck) : pick(run.cells.flatMap((cell, i) => cell.mine && !mined[i] ? [i] : []))
    const to = away.length ? pick(away) : pick(free)
    if (from === undefined || to === undefined) break
    run.cells[from]!.mine = false
    run.cells[to]!.mine = true
    countNear(run)
  }
  return false
}

/** Point out a tile that is certainly safe, at a small cost. Flags are not trusted. */
export function hint(run: Run): number | null {
  if (run.over) return null
  if (!run.planted) return Math.floor(run.rows / 2) * run.cols + Math.floor(run.cols / 2)
  const seen = run.cells.map(cell => cell.open)
  const mined = Array<boolean>(run.cells.length).fill(false)
  for (;;) {
    const found = deduce(run, seen, mined)
    const safe = [...found.safe].find(i => !seen[i])
    if (safe !== undefined) {
      run.hinted = true
      run.score = Math.max(0, run.score - 25)
      return safe
    }
    const news = [...found.mines].filter(i => !mined[i])
    if (!news.length) return null
    for (const i of news) mined[i] = true
  }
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
