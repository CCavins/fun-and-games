import { random as roll } from '../slot.ts'

export const COLS = 11
export const ROWS = 16

export type Dir = 'up' | 'down' | 'left' | 'right'

export interface Cell {
  x: number
  y: number
}

export interface Run {
  snake: Cell[]
  dir: Dir
  nextDir: Dir
  /** A second quick turn, taken on the step after next. */
  queued?: Dir
  food: Cell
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

export function pace(run: Run): number {
  return Math.max(88, 188 - run.eaten * 5)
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

export function step(run: Run, random: () => number = roll): { run: Run; event: 'idle' | 'move' | 'eat' | 'crash' } {
  if (run.over || !run.live) return { run, event: 'idle' }
  const dir = opposite(run.dir, run.nextDir) ? run.dir : run.nextDir
  const head = run.snake[0]
  const delta = STEP[dir]
  const next = { x: head.x + delta.x, y: head.y + delta.y }
  const eating = next.x === run.food.x && next.y === run.food.y
  const body = eating ? run.snake : run.snake.slice(0, -1)
  const wall = next.x < 0 || next.y < 0 || next.x >= COLS || next.y >= ROWS
  const self = body.some(cell => cell.x === next.x && cell.y === next.y)
  if (wall || self) return { run: { ...run, dir, nextDir: dir, over: true, live: false }, event: 'crash' }

  const snake = [next, ...body]
  const after = run.queued ?? dir
  if (!eating) return { run: { ...run, snake, dir, nextDir: after, queued: undefined }, event: 'move' }

  const eaten = run.eaten + 1
  const score = run.score + 10 + Math.floor(run.eaten / 4) * 5
  if (snake.length >= COLS * ROWS) {
    return { run: { ...run, snake, dir, nextDir: after, queued: undefined, eaten, score, over: true, live: false }, event: 'eat' }
  }
  return {
    run: { ...run, snake, dir, nextDir: after, queued: undefined, food: placeFood(snake, random), eaten, score },
    event: 'eat',
  }
}
