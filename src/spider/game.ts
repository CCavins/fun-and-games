import { random as roll } from '../slot.ts'
import { SUITS, shuffle, type Card } from '../cards/deck.ts'

export type Suits = 1 | 2 | 4
/** Harder deals are worth more. */
export const FACTOR: Record<Suits, number> = { 1: 1, 2: 2, 4: 3 }
export const COLUMNS = 10
export const SEQUENCES = 8

export interface Run {
  stock: Card[]
  tableau: Card[][]
  /** Suits of the finished sequences, in the order they left the table. */
  done: Card['suit'][]
  suits: Suits
  score: number
  moves: number
  over: boolean
  won: boolean
  /** Seconds played. */
  time?: number
}

export interface Move { from: number; index: number; to: number }

const top = (pile: Card[]) => pile[pile.length - 1]

export function deck(suits: Suits): Card[] {
  // Spades alone, then hearts, then all four.
  const used = suits === 1 ? SUITS.slice(0, 1) : suits === 2 ? SUITS.slice(0, 2) : SUITS
  return Array.from({ length: 104 }, (_, id) => ({ id, suit: used[Math.floor(id / 13) % used.length]!, rank: (id % 13) + 1, up: false }))
}

export function startRun(suits: Suits = 1, random: () => number = roll): Run {
  const stock = shuffle(deck(suits), random)
  const tableau: Card[][] = Array.from({ length: COLUMNS }, (_, i) => stock.splice(0, i < 4 ? 6 : 5))
  for (const pile of tableau) top(pile)!.up = true
  return { stock, tableau, done: [], suits, score: 0, moves: 0, over: false, won: false }
}

/** The cards from `index` down can be picked up together: one suit, counting down. */
export function movable(pile: Card[], index: number): boolean {
  if (index < 0 || index >= pile.length || !pile[index]!.up) return false
  for (let i = index + 1; i < pile.length; i++) {
    if (pile[i]!.suit !== pile[i - 1]!.suit || pile[i]!.rank !== pile[i - 1]!.rank - 1) return false
  }
  return true
}

export function canPlace(card: Card, onto: Card | undefined): boolean {
  return !onto || (onto.up && onto.rank === card.rank + 1)
}

/** Take finished sequences off the table and turn up whatever they covered. */
function collect(run: Run): void {
  for (const pile of run.tableau) {
    const start = pile.length - 13
    if (start >= 0 && pile[start]!.rank === 13 && movable(pile, start)) {
      run.done.push(pile[start]!.suit)
      pile.splice(start, 13)
      run.score += 100 * FACTOR[run.suits]
    }
    const card = top(pile)
    if (card && !card.up) {
      card.up = true
      run.score += 5 * FACTOR[run.suits]
    }
  }
  if (run.done.length === SEQUENCES) {
    run.won = true
    run.over = true
    run.score += FACTOR[run.suits] * (500 + Math.max(0, 500 - run.moves))
  }
}

export function move(run: Run, { from, index, to }: Move): boolean {
  const pile = run.tableau[from]
  const target = run.tableau[to]
  if (run.over || !pile || !target || from === to || !movable(pile, index) || !canPlace(pile[index]!, top(target))) return false
  target.push(...pile.splice(index))
  run.moves++
  collect(run)
  return true
}

/** One new card on every column. Every column has to hold something first. */
export function dealRow(run: Run): boolean {
  if (run.over || !run.stock.length || run.tableau.some(pile => !pile.length)) return false
  for (const pile of run.tableau) {
    const card = run.stock.pop()
    if (!card) break
    card.up = true
    pile.push(card)
  }
  run.moves++
  collect(run)
  return true
}

/** How much a move helps. Zero or less is not worth suggesting. */
function worth(run: Run, { from, index, to }: Move): number {
  const pile = run.tableau[from]!
  const card = pile[index]!
  const under = pile[index - 1]
  const onto = top(run.tableau[to]!)
  const empties = !under
  const reveals = Boolean(under && !under.up)
  // Already sitting on a card of the right rank and suit: moving it gains nothing.
  const settled = Boolean(under?.up && under.rank === card.rank + 1)
  const sameBelow = settled && under!.suit === card.suit
  if (!onto) {
    // An empty column is precious. Only fill it to turn a card up, or to free a card from the wrong suit.
    if (empties) return 0
    if (reveals) return 20 + pile.length - index
    return 0
  }
  const joins = onto.suit === card.suit
  if (sameBelow) return 0
  if (settled && !joins) return 0
  // Emptying a column just to fill it again before the next row is no help.
  if (run.stock.length && empties && !joins) return 0
  let value = 0
  if (joins) value += 100 + (pile.length - index)
  if (reveals) value += 60
  if (empties) value += 45
  if (!joins && (reveals || empties)) value += 10
  if (!joins && !reveals && !empties) value += under && canPlace(card, under) ? 0 : 8
  return value
}

/** The longest run that can be lifted from each column, and everywhere it could go. */
export function moves(run: Run): Move[] {
  const out: Move[] = []
  run.tableau.forEach((pile, from) => {
    for (let index = pile.length - 1; index >= 0 && movable(pile, index); index--) {
      run.tableau.forEach((target, to) => {
        if (to !== from && canPlace(pile[index]!, top(target))) out.push({ from, index, to })
      })
    }
  })
  return out
}

/** The most useful next step: a move, dealing a row, or nothing at all. */
export function hint(run: Run): Move | 'deal' | null {
  if (run.over) return null
  const best = moves(run).map(entry => ({ entry, value: worth(run, entry) })).sort((a, b) => b.value - a.value)[0]
  if (best && best.value > 0) return best.entry
  if (run.stock.length) {
    if (run.tableau.every(pile => pile.length)) return 'deal'
    // Something has to go into the empty column before the next row. Move a whole
    // run, never part of one, so the next hint does not send it straight back.
    const fill = moves(run)
      .filter(entry => !run.tableau[entry.to]!.length && entry.index > 0 && !movable(run.tableau[entry.from]!, entry.index - 1))
      .sort((a, b) => run.tableau[b.from]![b.index]!.rank - run.tableau[a.from]![a.index]!.rank)[0]
    if (fill) return fill
  }
  return null
}

/** Nothing left to deal and no card can move anywhere. */
export function stuck(run: Run): boolean {
  return !run.over && !run.stock.length && !moves(run).length
}

/** Where a tapped run should go: onto its own suit, then any fit, then an empty column. */
export function bestTarget(run: Run, from: number, index: number): number {
  const card = run.tableau[from]?.[index]
  if (!card || !movable(run.tableau[from]!, index)) return -1
  const options = run.tableau.map((pile, to) => ({ to, onto: top(pile) }))
    .filter(({ to, onto }) => to !== from && canPlace(card, onto))
    // A whole column moved to an empty one changes nothing.
    .filter(({ onto }) => onto || index > 0)
  const rank = (onto: Card | undefined) => !onto ? 2 : onto.suit === card.suit ? 0 : 1
  return options.sort((a, b) => rank(a.onto) - rank(b.onto))[0]?.to ?? -1
}
