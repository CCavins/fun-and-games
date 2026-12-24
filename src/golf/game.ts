import { random as roll } from '../slot.ts'
import { freshDeck, shuffle, type Card } from '../cards/deck.ts'

/** Card Golf: seven columns of five, one waste card, and the rest in the stock. */
export interface Run {
  columns: Card[][]
  stock: Card[]
  waste: Card[]
  score: number
  over: boolean
  won: boolean
}

export function startRun(random: () => number = roll): Run {
  const deck = shuffle(freshDeck(), random)
  const columns = Array.from({ length: 7 }, () => deck.splice(0, 5).map(card => ({ ...card, up: true })))
  const waste = [deck.pop()!]
  waste[0]!.up = true
  return { columns, stock: deck, waste, score: 0, over: false, won: false }
}

const nextTo = (a: number, b: number) => Math.abs(a - b) === 1

export function play(run: Run, column: number): boolean {
  if (run.over) return false
  const pile = run.columns[column]
  const card = pile?.[pile.length - 1]
  const waste = run.waste[run.waste.length - 1]
  if (!card || !waste || !nextTo(card.rank, waste.rank)) return false
  pile.pop()
  run.waste.push(card)
  run.score += 10
  if (run.columns.every(column => !column.length)) {
    run.won = true
    run.over = true
    run.score += 50 + run.stock.length * 5
  }
  return true
}

export function draw(run: Run): boolean {
  if (run.over || !run.stock.length) return false
  const card = run.stock.pop()!
  card.up = true
  run.waste.push(card)
  if (!run.stock.length && !run.columns.some(pile => pile.length && nextTo(pile[pile.length - 1]!.rank, card.rank))) run.over = true
  return true
}
