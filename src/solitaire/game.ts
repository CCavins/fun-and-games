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
  /** Seconds played. A quick win earns a bonus. */
  time?: number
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
    run.score += 200 + Math.max(0, 300 - (run.time ?? 0))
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
    // Taking a card back off a suit pile returns its points, so it cannot be earned twice.
    if (from.zone === 'foundation') run.score = Math.max(0, run.score - 10)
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

export type Hint = { from: Spot; to: Spot } | { draw: true }

/** Every card that turning the deck over and over could bring to the top of the waste. */
function reachable(run: Run): Card[] {
  const copy: Run = { ...run, over: false, stock: run.stock.map(card => ({ ...card })), waste: run.waste.map(card => ({ ...card })) }
  const seen = new Map<number, Card>()
  const note = () => { const card = top(copy.waste); if (card) seen.set(card.id, card) }
  note()
  const turns = 2 * (copy.stock.length + copy.waste.length) + 2
  for (let i = 0; i < turns && drawStock(copy); i++) note()
  return [...seen.values()]
}

/** The most useful thing to do next, or null when nothing can move the game forward. */
export function hint(run: Run): Hint | null {
  if (run.over) return null
  const foundationFor = (card: Card) => run.foundations.findIndex(pile => canFound(card, pile))
  const pileFor = (card: Card, not = -1) => run.tableau.findIndex((pile, i) => i !== not && canStack(card, top(pile)))
  const columns = run.tableau.map((pile, p) => ({ pile, p, first: pile.findIndex(card => card.up) }))
    .filter(column => column.first >= 0)
    .sort((a, b) => b.first - a.first)

  for (const { pile, p } of columns) {
    const found = foundationFor(top(pile)!)
    if (found >= 0) return { from: { zone: 'tableau', pile: p, index: pile.length - 1 }, to: { zone: 'foundation', pile: found } }
  }
  const waste = top(run.waste)
  if (waste && foundationFor(waste) >= 0) return { from: { zone: 'waste' }, to: { zone: 'foundation', pile: foundationFor(waste) } }

  const shift = (p: number, index: number): Hint | null => {
    const to = pileFor(run.tableau[p]![index]!, p)
    return to < 0 ? null : { from: { zone: 'tableau', pile: p, index }, to: { zone: 'tableau', pile: to, index: 0 } }
  }
  for (const { p, first } of columns) {
    const found = first > 0 ? shift(p, first) : null
    if (found) return found
  }
  if (waste && pileFor(waste) >= 0) return { from: { zone: 'waste' }, to: { zone: 'tableau', pile: pileFor(waste), index: 0 } }

  // Emptying a column only helps if there is a king waiting for it.
  const kingWaiting = [...run.stock, ...run.waste].some(card => card.rank === 13)
    || run.tableau.some(pile => pile.some((card, i) => i > 0 && card.rank === 13))
  for (const { pile, p, first } of columns) {
    const found = kingWaiting && first === 0 && pile[0]!.rank !== 13 ? shift(p, 0) : null
    if (found) return found
  }
  // Moving part of a run helps when it uncovers a card that can go to its suit pile.
  for (const { pile, p, first } of columns) {
    for (let index = first + 1; index < pile.length; index++) {
      const found = foundationFor(pile[index - 1]!) >= 0 ? shift(p, index) : null
      if (found) return found
    }
  }

  const later = reachable(run)
  if (later.some(card => foundationFor(card) >= 0 || pileFor(card) >= 0)) return { draw: true }

  // Last resort: bring a card back down so that something else can sit on it.
  const waiting = [...later, ...columns.filter(column => column.first > 0).map(column => column.pile[column.first]!)]
  for (let f = 0; f < 4; f++) {
    const card = top(run.foundations[f]!)
    const to = card ? pileFor(card) : -1
    if (card && to >= 0 && waiting.some(other => canStack(other, { ...card, up: true }))) {
      return { from: { zone: 'foundation', pile: f }, to: { zone: 'tableau', pile: to, index: 0 } }
    }
  }
  return null
}

export function clone(run: Run): Run {
  return structuredClone(run)
}
