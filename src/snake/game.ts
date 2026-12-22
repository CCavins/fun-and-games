import { random as roll } from '../slot.ts'

export const COLS = 11
export const ROWS = 16

export type Dir = 'up' | 'down' | 'left' | 'right'

export interface Cell {
  x: number
  y: number
}

export interface Treat extends Cell {
  kind: 'gold' | 'slow' | 'shrink'
  /** Steps before it disappears. */
  left: number
}

export const TREAT_STEPS = 34
export const SLOW_STEPS = 45
/** Eat the next berry within this many steps to keep a chain going. */
export const CHAIN_STEPS = 20
export const GARDEN_BERRIES = 8

export interface Run {
  snake: Cell[]
  dir: Dir
  nextDir: Dir
  /** A second quick turn, taken on the step after next. */
  queued?: Dir
  food: Cell
  treat: Treat | null
  stones: Cell[]
  /** Steps left at the slower pace. */
  slow: number
  chain: number
  /** Steps since the last berry. */
  since: number
  score: number
  eaten: number
  live: boolean
  over: boolean
}

const STEP: Record<Dir, Cell> = {
  up: { x: 0, y: -1 },
  down: { x: 0, y: 1 },
  left: { x: -1, y: 0 },
  right: { x: 1, y: 0 },
}

export function opposite(a: Dir, b: Dir): boolean {
  return (a === 'up' && b === 'down') || (a === 'down' && b === 'up')
    || (a === 'left' && b === 'right') || (a === 'right' && b === 'left')
}

// Each garden has room to get around every stone. The first one is empty.
const LAYOUTS = [
  [],
  ['2,3', '8,3', '2,12', '8,12', '5,5', '5,10'],
  ['3,4', '4,4', '6,4', '7,4', '3,11', '4,11', '6,11', '7,11'],
  ['2,2', '8,2', '5,4', '2,7', '8,7', '5,11', '2,13', '8,13'],
  ['3,2', '3,3', '3,4', '3,5', '7,10', '7,11', '7,12', '7,13', '7,4', '3,11'],
  ['2,4', '3,4', '7,4', '8,4', '2,11', '3,11', '7,11', '8,11', '5,7', '5,8'],
].map(cells => cells.map(cell => ({ x: Number(cell.split(',')[0]), y: Number(cell.split(',')[1]) })))

export const gardenOf = (eaten: number) => Math.floor(eaten / GARDEN_BERRIES)

/** Stones for a garden, skipping any that would land on or right by the snake. */
export function stonesFor(garden: number, snake: Cell[]): Cell[] {
  const cells = garden ? LAYOUTS[1 + (garden - 1) % (LAYOUTS.length - 1)] : []
  const near = (stone: Cell) => Math.abs(stone.x - snake[0].x) + Math.abs(stone.y - snake[0].y) < 5
  return cells.filter(stone => !near(stone) && !snake.some(part => same(part, stone)))
}

const same = (a: Cell, b: Cell) => a.x === b.x && a.y === b.y

export const chainMultiplier = (chain: number) => Math.min(4, 1 + Math.floor(chain / 3))

export function pace(run: Pick<Run, 'eaten' | 'slow'>): number {
  return Math.max(96, 190 - run.eaten * 3.2) * (run.slow > 0 ? 1.5 : 1)
}

function freeCells(snake: Cell[]): Cell[] {
  const taken = new Set(snake.map(cell => `${cell.x},${cell.y}`))
  const cells: Cell[] = []
  for (let y = 0; y < ROWS; y++) {
    for (let x = 0; x < COLS; x++) {
      if (!taken.has(`${x},${y}`)) cells.push({ x, y })
    }
  }
  return cells
}

export function placeFood(snake: Cell[], random: () => number = roll): Cell {
  const cells = freeCells(snake)
  if (!cells.length) return { x: 0, y: 0 }
  return cells[Math.min(cells.length - 1, Math.floor(random() * cells.length))]
}

export function startRun(random: () => number = roll): Run {
  const snake = [{ x: 5, y: 8 }, { x: 4, y: 8 }, { x: 3, y: 8 }]
  return {
    snake,
    dir: 'right',
    nextDir: 'right',
    food: placeFood(snake, random),
    treat: null,
    stones: [],
    slow: 0,
    chain: 0,
    since: 0,
    score: 0,
    eaten: 0,
    live: false,
    over: false,
  }
}

export function turn(run: Run, dir: Dir): Run {
  if (run.over) return run
  // Hold a second quick turn instead of letting it replace the first.
  if (run.live && run.nextDir !== run.dir) {
    if (dir === run.nextDir || opposite(run.nextDir, dir)) return run
    return { ...run, queued: dir }
  }
  if (opposite(run.dir, dir)) return run
  return { ...run, nextDir: dir, live: true }
}

export type Event = 'idle' | 'move' | 'eat' | 'gold' | 'slow' | 'shrink' | 'crash'

export function step(run: Run, random: () => number = roll): { run: Run; event: Event; garden: boolean } {
  if (run.over || !run.live) return { run, event: 'idle', garden: false }
  const dir = opposite(run.dir, run.nextDir) ? run.dir : run.nextDir
  const head = run.snake[0]
  const next = { x: head.x + STEP[dir].x, y: head.y + STEP[dir].y }
  const eating = same(next, run.food)
  const treat = run.treat && same(next, run.treat) ? run.treat : null
  let body = eating ? run.snake : run.snake.slice(0, -1)
  const wall = next.x < 0 || next.y < 0 || next.x >= COLS || next.y >= ROWS
  if (wall || [...body, ...run.stones].some(cell => same(cell, next))) {
    return { run: { ...run, dir, nextDir: dir, over: true, live: false }, event: 'crash', garden: false }
  }
  if (treat?.kind === 'shrink') body = body.slice(0, Math.max(2, body.length - 4))

  const since = run.since + 1
  const moved: Run = {
    ...run,
    snake: [next, ...body],
    dir, nextDir: run.queued ?? dir, queued: undefined,
    since,
    chain: since > CHAIN_STEPS ? 0 : run.chain,
    slow: treat?.kind === 'slow' ? SLOW_STEPS : Math.max(0, run.slow - 1),
    treat: treat || !run.treat || run.treat.left <= 1 ? null : { ...run.treat, left: run.treat.left - 1 },
  }
  if (treat) {
    // Gold is worth more the sooner you reach it.
    moved.score += treat.kind === 'gold' ? 30 + treat.left * 2 : 15
    return { run: moved, event: treat.kind, garden: false }
  }
  if (!eating) return { run: moved, event: 'move', garden: false }

  moved.eaten++
  moved.since = 0
  moved.chain++
  moved.score += (10 + Math.floor(run.eaten / 4) * 5) * chainMultiplier(moved.chain)
  const garden = moved.eaten % GARDEN_BERRIES === 0
  if (garden) {
    moved.stones = stonesFor(gardenOf(moved.eaten), moved.snake)
    moved.treat = null
  }
  const taken = [...moved.snake, ...moved.stones]
  if (taken.length >= COLS * ROWS) return { run: { ...moved, over: true, live: false }, event: 'eat', garden }
  moved.food = placeFood(moved.treat ? [...taken, moved.treat] : taken, random)
  if (!moved.treat && moved.eaten % 3 === 0) {
    const pick = random()
    const kind = moved.eaten < 6 || pick < 0.5 ? 'gold' : moved.snake.length > 9 && pick > 0.72 ? 'shrink' : 'slow'
    moved.treat = { ...placeFood([...taken, moved.food], random), kind, left: TREAT_STEPS }
  }
  return { run: moved, event: 'eat', garden }
}
