import { random as roll } from '../slot.ts'

export const COLS = 7
export const ROWS = 9
export const COLORS = 4

export interface Run {
  cells: number[]
  score: number
  pops: number
  over: boolean
}

function index(x: number, y: number): number {
  return y * COLS + x
}

export function group(cells: number[], start: number): number[] {
  const color = cells[start]
  if (!color) return []
  const seen = new Set<number>([start])
  const queue = [start]
  while (queue.length) {
    const at = queue.pop()!
    const x = at % COLS
    const y = Math.floor(at / COLS)
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx
      const ny = y + dy
      if (nx < 0 || ny < 0 || nx >= COLS || ny >= ROWS) continue
      const next = index(nx, ny)
      if (seen.has(next) || cells[next] !== color) continue
      seen.add(next)
      queue.push(next)
    }
  }
  return [...seen]
}

export function hasMove(cells: number[]): boolean {
  const seen = new Set<number>()
  for (let i = 0; i < cells.length; i++) {
    if (!cells[i] || seen.has(i)) continue
    const found = group(cells, i)
    found.forEach(cell => seen.add(cell))
    if (found.length >= 3) return true
  }
  return false
}

function fill(random: () => number): number[] {
  return Array.from({ length: COLS * ROWS }, () => 1 + Math.floor(random() * COLORS))
}

export function startRun(random: () => number = roll): Run {
  let cells = fill(random)
  for (let attempt = 0; attempt < 12 && !hasMove(cells); attempt++) cells = fill(random)
  return { cells, score: 0, pops: 0, over: !hasMove(cells) }
}

function collapse(cells: number[], random: () => number): number[] {
  const next = Array.from({ length: COLS * ROWS }, () => 0)
  for (let x = 0; x < COLS; x++) {
    const stack: number[] = []
    for (let y = ROWS - 1; y >= 0; y--) {
      const color = cells[index(x, y)]
      if (color) stack.push(color)
    }
    for (let y = ROWS - 1, i = 0; y >= 0; y--, i++) {
      next[index(x, y)] = stack[i] ?? (1 + Math.floor(random() * COLORS))
    }
  }
  return next
}

export function pop(run: Run, at: number, random: () => number = roll): { run: Run; removed: number; gained: number } {
  if (run.over || at < 0 || at >= run.cells.length) return { run, removed: 0, gained: 0 }
  const found = group(run.cells, at)
  if (found.length < 3) return { run, removed: 0, gained: 0 }
  const cells = run.cells.slice()
  for (const cell of found) cells[cell] = 0
  const settled = collapse(cells, random)
  const gained = found.length * found.length * 5
  const next = {
    cells: settled,
    score: run.score + gained,
    pops: run.pops + 1,
    over: false,
  }
  return { run: { ...next, over: !hasMove(settled) }, removed: found.length, gained }
}
