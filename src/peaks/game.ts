import { random as roll } from '../slot.ts'
import { freshDeck, shuffle, type Card } from '../cards/deck.ts'

/** TriPeaks: 28 cards in three peaks, the rest in the stock. */
export const PEAKS = 28

export interface Run {
  tableau: (Card | null)[]
  stock: Card[]
  waste: Card[]
  streak: number
  score: number
  over: boolean
  won: boolean
}

/** The two cards that overlap this one from the row below. */
const COVER: number[][] = [
  [3, 4], [5, 6], [7, 8],
  [9, 10], [10, 11], [12, 13], [13, 14], [15, 16], [16, 17],
  [18, 19], [19, 20], [20, 21], [21, 22], [22, 23], [23, 24], [24, 25], [25, 26], [26, 27],
]

export function covers(index: number): number[] {
  return COVER[index] ?? []
}

export function free(run: Run, index: number): boolean {
  const card = run.tableau[index]
  return Boolean(card?.up) && covers(index).every(child => !run.tableau[child])
}

export function startRun(random: () => number = roll): Run {
  const deck = shuffle(freshDeck(), random)
  const tableau = deck.splice(0, PEAKS)
  for (let i = 18; i < PEAKS; i++) tableau[i]!.up = true
  const waste = [deck.pop()!]
  waste[0]!.up = true
  return { tableau, stock: deck, waste, streak: 0, score: 0, over: false, won: false }
}

const adjacent = (a: number, b: number) => Math.abs(a - b) === 1 || (a === 1 && b === 13) || (a === 13 && b === 1)

export function play(run: Run, index: number): boolean {
  if (run.over || !free(run, index)) return false
  const card = run.tableau[index]!
  const waste = run.waste[run.waste.length - 1]!
  if (!adjacent(card.rank, waste.rank)) return false
  run.tableau[index] = null
  card.up = true
  run.waste.push(card)
  run.streak++
  run.score += 10 * run.streak
  for (let i = 0; i < PEAKS; i++) if (run.tableau[i] && free(run, i)) run.tableau[i]!.up = true
  if (run.tableau.every(card => !card)) {
    run.won = true
    run.over = true
    run.score += 100 + run.stock.length * 5
  }
  return true
}

export function draw(run: Run): boolean {
  if (run.over || !run.stock.length) return false
  const card = run.stock.pop()!
  card.up = true
  run.waste.push(card)
  run.streak = 0
  if (!run.stock.length && !run.tableau.some((card, index) => card && free(run, index) && adjacent(card.rank, run.waste[run.waste.length - 1]!.rank))) {
    run.over = true
  }
  return true
}

export function stuck(run: Run): boolean {
  if (run.stock.length) return false
  const waste = run.waste[run.waste.length - 1]!
  return !run.tableau.some((card, index) => card && free(run, index) && adjacent(card.rank, waste.rank))
}
