import { random as roll } from '../slot.ts'
import { freshDeck, red, shuffle, type Card } from '../cards/deck.ts'

export interface Run {
  stock: Card[]
  waste: Card[]
  foundations: Card[][]
  tableau: Card[][]
  draw: 1 | 3
  score: number
  moves: number
  over: boolean
  won: boolean
}

export type Spot =
  | { zone: 'waste' }
  | { zone: 'foundation'; pile: number }
  | { zone: 'tableau'; pile: number; index: number }

const top = (pile: Card[]) => pile[pile.length - 1]

export function startRun(draw: 1 | 3 = 1, random: () => number = roll): Run {
  const deck = shuffle(freshDeck(), random)
  const tableau: Card[][] = Array.from({ length: 7 }, () => [])
  for (let pile = 0; pile < 7; pile++) {
    for (let n = 0; n <= pile; n++) {
      const card = deck.pop()!
      card.up = n === pile
      tableau[pile]!.push(card)
    }
  }
  return { stock: deck, waste: [], foundations: [[], [], [], []], tableau, draw, score: 0, moves: 0, over: false, won: false }
}

export function canStack(card: Card, onto: Card | undefined): boolean {
  if (!onto) return card.rank === 13
  return onto.up && red(card) !== red(onto) && card.rank === onto.rank - 1
}

export function canFound(card: Card, pile: Card[]): boolean {
  const onto = top(pile)
  return onto ? card.suit === onto.suit && card.rank === onto.rank + 1 : card.rank === 1
}

function reveal(run: Run, pile: number): void {
  const card = top(run.tableau[pile]!)
  if (card && !card.up) {
    card.up = true
    run.score += 5
  }
}

function finish(run: Run): void {
  if (run.foundations.every(pile => pile.length === 13)) {
    run.won = true
    run.over = true
    run.score += 200
  }
}

export function drawStock(run: Run): boolean {
  if (run.over) return false
  if (!run.stock.length) {
    if (!run.waste.length) return false
    run.stock = run.waste.reverse().map(card => ({ ...card, up: false }))
    run.waste = []
    run.moves++
    return true
  }
  for (let i = 0; i < run.draw && run.stock.length; i++) {
    const card = run.stock.pop()!
    card.up = true
    run.waste.push(card)
  }
  run.moves++
  return true
}

function take(run: Run, from: Spot): Card[] | null {
  if (from.zone === 'waste') {
    const card = top(run.waste)
    return card ? [card] : null
  }
  if (from.zone === 'foundation') {
    const card = top(run.foundations[from.pile]!)
    return card ? [card] : null
  }
  const pile = run.tableau[from.pile]
  if (!pile || from.index < 0 || from.index >= pile.length || !pile[from.index]!.up) return null
  return pile.slice(from.index)
}

function remove(run: Run, from: Spot, count: number): void {
  if (from.zone === 'waste') run.waste.pop()
  else if (from.zone === 'foundation') run.foundations[from.pile]!.pop()
  else {
    run.tableau[from.pile]!.splice(from.index, count)
    reveal(run, from.pile)
  }
}

export function move(run: Run, from: Spot, to: Spot): boolean {
  if (run.over || to.zone === 'waste') return false
  const cards = take(run, from)
  if (!cards?.length) return false
  if (to.zone === 'foundation') {
    if (cards.length !== 1 || !canFound(cards[0]!, run.foundations[to.pile]!)) return false
    remove(run, from, 1)
    run.foundations[to.pile]!.push(cards[0]!)
    run.score += 10
  } else {
    if (from.zone === 'tableau' && from.pile === to.pile) return false
    if (!canStack(cards[0]!, top(run.tableau[to.pile]!))) return false
    remove(run, from, cards.length)
    run.tableau[to.pile]!.push(...cards)
    if (from.zone === 'waste') run.score += 5
  }
  run.moves++
  finish(run)
  return true
}

/** Send a card to its foundation when that is legal. */
export function toFoundation(run: Run, from: Spot): boolean {
  const cards = take(run, from)
  if (cards?.length !== 1) return false
  const pile = run.foundations.findIndex(foundation => canFound(cards[0]!, foundation))
  return pile >= 0 && move(run, from, { zone: 'foundation', pile })
}

export function clone(run: Run): Run {
  return structuredClone(run)
}
