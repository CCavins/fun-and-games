import { random as roll } from '../slot.ts'

export const COLS = 7
export const ROWS = 9
export const COLORS = 5
/** Blocked pads never match. Pop something beside one to break it. */
export const STONE = 9
/** Special pads are a color plus one of these. */
export const ROW_PAD = 10
export const COLOR_PAD = 20

export interface Run {
  cells: number[]
  level: number
  /** Points earned toward this level's target. */
  progress: number
  left: number
  score: number
  pops: number
  over: boolean
}

export const colorOf = (cell: number) => cell === STONE ? 0 : cell % 10
export const markOf = (cell: number): '' | 'row' | 'color' => cell >= COLOR_PAD ? 'color' : cell >= ROW_PAD ? 'row' : ''

export function plan(level: number) {
  return {
    colors: level < 4 ? 4 : 5,
    stones: level < 3 ? 0 : Math.min(9, level),
    pops: Math.max(10, 15 - Math.floor(level / 3)),
    target: level < 4 ? 500 + level * 300 : 1000 + (level - 4) * 170,
  }
}

export function group(cells: number[], start: number): number[] {
  const color = colorOf(cells[start])
  if (!color) return []
  const seen = new Set<number>([start])
  const queue = [start]
  while (queue.length) {
    for (const next of beside(queue.pop()!)) {
      if (seen.has(next) || colorOf(cells[next]) !== color) continue
      seen.add(next)
      queue.push(next)
    }
  }
  return [...seen]
}

function beside(at: number): number[] {
  const x = at % COLS
  const spots: number[] = []
  if (x) spots.push(at - 1)
  if (x < COLS - 1) spots.push(at + 1)
  if (at >= COLS) spots.push(at - COLS)
  if (at < COLS * (ROWS - 1)) spots.push(at + COLS)
  return spots
}

export function hasMove(cells: number[]): boolean {
  return cells.some((_, i) => group(cells, i).length >= 3)
}

const pick = (count: number, random: () => number) => Math.min(count - 1, Math.floor(random() * count))

export function deal(level: number, random: () => number = roll): number[] {
  const { colors, stones } = plan(level)
  let cells: number[]
  let tries = 0
  do {
    cells = Array.from({ length: COLS * ROWS }, () => 1 + pick(colors, random))
    for (let i = 0; i < stones; i++) cells[pick(cells.length, random)] = STONE
  } while (!hasMove(cells) && ++tries < 40)
  return cells
}

export function startRun(random: () => number = roll): Run {
  return { cells: deal(1, random), level: 1, progress: 0, left: plan(1).pops, score: 0, pops: 0, over: false }
}

function collapse(cells: number[], colors: number, random: () => number): number[] {
  const next = cells.slice()
  for (let x = 0; x < COLS; x++) {
    const stack: number[] = []
    for (let y = ROWS - 1; y >= 0; y--) if (cells[y * COLS + x]) stack.push(cells[y * COLS + x])
    for (let y = ROWS - 1, i = 0; y >= 0; y--, i++) next[y * COLS + x] = stack[i] ?? 1 + pick(colors, random)
  }
  return next
}

export interface Popped {
  run: Run
  /** Every cell that emptied, including ones a special pad cleared. */
  removed: number[]
  gained: number
  made: '' | 'row' | 'color'
  /** Points for pops left over, when this one finished the level. */
  bonus: number
  cleared: boolean
  shuffled: boolean
}

export function pop(run: Run, at: number, random: () => number = roll): Popped {
  const nothing: Popped = { run, removed: [], gained: 0, made: '', bonus: 0, cleared: false, shuffled: false }
  if (run.over || at < 0 || at >= run.cells.length) return nothing
  const found = group(run.cells, at)
  if (found.length < 3) return nothing
  const { cells } = run
  const gone = new Set(found)
  for (const spot of found) for (const next of beside(spot)) if (cells[next] === STONE) gone.add(next)
  // A Set keeps growing while it's walked, so special pads set each other off.
  for (const spot of gone) {
    const mark = markOf(cells[spot])
    if (mark === 'row') for (let x = 0; x < COLS; x++) gone.add(spot - spot % COLS + x)
    else if (mark === 'color') cells.forEach((cell, i) => { if (colorOf(cell) === colorOf(cells[spot])) gone.add(i) })
  }
  const gained = found.length * found.length * 5 + (gone.size - found.length) * 20
  const made = found.length >= 9 ? 'color' : found.length >= 6 ? 'row' : ''
  if (made) gone.delete(at)
  const emptied = cells.map((cell, i) => gone.has(i) ? 0 : cell)
  if (made) emptied[at] = colorOf(cells[at]) + (made === 'color' ? COLOR_PAD : ROW_PAD)

  const { colors, target } = plan(run.level)
  const next: Run = {
    ...run, cells: collapse(emptied, colors, random),
    progress: run.progress + gained, score: run.score + gained, pops: run.pops + 1, left: run.left - 1,
  }
  const result = { ...nothing, run: next, removed: [...gone], gained, made } as Popped
  if (next.progress >= target) {
    result.cleared = true
    result.bonus = next.left * 40
    next.score += result.bonus
    next.level++
    next.progress = 0
    next.left = plan(next.level).pops
    next.cells = deal(next.level, random)
  } else if (next.left <= 0) next.over = true
  else if (!hasMove(next.cells)) {
    result.shuffled = true
    next.cells = deal(next.level, random)
  }
  return result
}
