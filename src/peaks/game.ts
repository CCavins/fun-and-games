import { random as roll } from '../slot.ts'
import { freshDeck, shuffle, type Card } from '../cards/deck.ts'

/** TriPeaks: 28 cards in three peaks, the rest in the stock. A game is three deals with one running score. */
export const PEAKS = 28
export const ROUNDS = 3
export const MAX_WILDS = 3
/** Cards played in a row to earn a wild card. */
export const WILD_STREAK = 7

export interface Run {
  tableau: (Card | null)[]
  stock: Card[]
  waste: Card[]
  streak: number
  score: number
  over: boolean
  won: boolean
  round: number
  wilds: number
  /** Rounds cleared so far. */
  cleared: number
  /** How this round ended, while waiting for the next one. */
  done: '' | 'cleared' | 'stuck'
}

/** The two cards that overlap this one from the row below. */
const COVER: number[][] = [
  [3, 4], [5, 6], [7, 8],
  [9, 10], [10, 11], [12, 13], [13, 14], [15, 16], [16, 17],
  [18, 19], [19, 20], [20, 21], [21, 22], [22, 23], [23, 24], [24, 25], [25, 26], [26, 27],
]

/** Where each card sits: across in card widths, and which row down. */
export const PLACES: [number, number][] = [
  ...[1.5, 4.5, 7.5].map(x => [x, 0] as [number, number]),
  ...[1, 2, 4, 5, 7, 8].map(x => [x, 1] as [number, number]),
  ...[0.5, 1.5, 2.5, 3.5, 4.5, 5.5, 6.5, 7.5, 8.5].map(x => [x, 2] as [number, number]),
  ...[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map(x => [x, 3] as [number, number]),
]

export function covers(index: number): number[] {
  return COVER[index] ?? []
}

export function free(run: Run, index: number): boolean {
  const card = run.tableau[index]
  return Boolean(card?.up) && covers(index).every(child => !run.tableau[child])
}

function dealRound(random: () => number) {
  const deck = shuffle(freshDeck(), random)
  const tableau: (Card | null)[] = deck.splice(0, PEAKS)
  for (let i = 18; i < PEAKS; i++) tableau[i]!.up = true
  const waste = [deck.pop()!]
  waste[0]!.up = true
  return { tableau, stock: deck, waste }
}

export function startRun(random: () => number = roll): Run {
  return { ...dealRound(random), streak: 0, score: 0, over: false, won: false, round: 1, wilds: 1, cleared: 0, done: '' }
}

const adjacent = (card: number, onto: number) => onto === 0 || Math.abs(card - onto) === 1 || (card === 1 && onto === 13) || (card === 13 && onto === 1)

/** Table positions that can be played right now. */
export function playable(run: Run): number[] {
  const waste = run.waste[run.waste.length - 1]!
  return run.tableau.flatMap((card, index) => card && free(run, index) && adjacent(card.rank, waste.rank) ? [index] : [])
}

export function stuck(run: Run): boolean {
  return !run.stock.length && !run.wilds && !playable(run).length
}

/** End the round when the peaks are gone or nothing can move, and the game after the last round. */
function settle(run: Run): void {
  if (run.tableau.every(card => !card)) {
    run.done = 'cleared'
    run.cleared++
    run.score += 100 * run.round + run.stock.length * 10
  } else if (stuck(run)) run.done = 'stuck'
  if (run.done && run.round >= ROUNDS) {
    run.over = true
    run.won = run.cleared === ROUNDS
  }
}

export function play(run: Run, index: number): boolean {
  if (run.over || run.done || !playable(run).includes(index)) return false
  const card = run.tableau[index]!
  run.tableau[index] = null
  run.waste.push(card)
  run.streak++
  run.score += 10 * run.streak
  if (run.streak % WILD_STREAK === 0) run.wilds = Math.min(MAX_WILDS, run.wilds + 1)
  for (let i = 0; i < PEAKS; i++) if (run.tableau[i] && covers(i).every(child => !run.tableau[child])) run.tableau[i]!.up = true
  settle(run)
  return true
}

export function draw(run: Run): boolean {
  if (run.over || run.done || !run.stock.length) return false
  const card = run.stock.pop()!
  card.up = true
  run.waste.push(card)
  run.streak = 0
  settle(run)
  return true
}

/** A wild card takes any card, and keeps the streak going. */
export function useWild(run: Run): boolean {
  if (run.over || run.done || !run.wilds || run.waste[run.waste.length - 1]!.rank === 0) return false
  run.wilds--
  run.waste.push({ id: 100 + run.waste.length, suit: 'spades', rank: 0, up: true })
  return true
}

export function nextRound(run: Run, random: () => number = roll): boolean {
  if (run.over || !run.done) return false
  Object.assign(run, dealRound(random), { round: run.round + 1, streak: 0, done: '', wilds: Math.max(1, run.wilds) })
  return true
}
