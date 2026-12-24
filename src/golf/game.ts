import { random as roll } from '../slot.ts'
import { freshDeck, shuffle, type Card } from '../cards/deck.ts'

/** Card Golf: nine holes, each seven columns of five, one waste card and the rest in the stock. */
export const HOLES = 9
/** Cards left on the table that count as an ordinary hole. */
export const PAR = 6

export interface Run {
  columns: Card[][]
  stock: Card[]
  waste: Card[]
  score: number
  over: boolean
  /** Finished the course at or under par. */
  won: boolean
  hole: number
  /** Cards left on each finished hole, or less than zero for a hole cleared with cards still in the deck. */
  strokes: number[]
  /** This hole is finished and the next is waiting. */
  done: boolean
}

function dealHole(random: () => number) {
  const deck = shuffle(freshDeck(), random)
  const columns = Array.from({ length: 7 }, () => deck.splice(0, 5).map(card => ({ ...card, up: true })))
  const waste = [deck.pop()!]
  waste[0]!.up = true
  return { columns, stock: deck, waste }
}

export function startRun(random: () => number = roll): Run {
  return { ...dealHole(random), score: 0, over: false, won: false, hole: 1, strokes: [], done: false }
}

const nextTo = (a: number, b: number) => Math.abs(a - b) === 1

/** Columns whose bottom card can be played now. */
export function playable(run: Run): number[] {
  const waste = run.waste[run.waste.length - 1]!
  return run.columns.flatMap((pile, i) => pile.length && nextTo(pile[pile.length - 1]!.rank, waste.rank) ? [i] : [])
}

export const left = (run: Run) => run.columns.reduce((sum, column) => sum + column.length, 0)
export const total = (run: Run) => run.strokes.reduce((sum, n) => sum + n, 0)

/** Close the hole once the table is clear or nothing can move. */
function settle(run: Run): void {
  const cleared = !left(run)
  if (!cleared && (run.stock.length || playable(run).length)) return
  const strokes = cleared && run.stock.length ? -run.stock.length : left(run)
  if (cleared) run.score += 50 + run.stock.length * 5
  run.score += Math.max(0, PAR - strokes) * 10
  run.strokes.push(strokes)
  run.done = true
  if (run.hole >= HOLES) {
    run.over = true
    run.won = total(run) <= PAR * HOLES
  }
}

export function play(run: Run, column: number): boolean {
  if (run.over || run.done || !playable(run).includes(column)) return false
  run.waste.push(run.columns[column]!.pop()!)
  run.score += 10
  settle(run)
  return true
}

export function draw(run: Run): boolean {
  if (run.over || run.done || !run.stock.length) return false
  const card = run.stock.pop()!
  card.up = true
  run.waste.push(card)
  settle(run)
  return true
}

export function nextHole(run: Run, random: () => number = roll): boolean {
  if (run.over || !run.done) return false
  Object.assign(run, dealHole(random), { hole: run.hole + 1, done: false })
  return true
}
