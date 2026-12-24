import { random as roll } from '../slot.ts'
import { SUITS, freshDeck, red, shuffle, type Card } from '../cards/deck.ts'

export const COLUMNS = 8
export const CELLS = 4

export interface Run {
  cells: (Card | null)[]
  /** One pile per suit, in the order of `SUITS`. */
  foundations: Card[][]
  tableau: Card[][]
  score: number
  moves: number
  over: boolean
  won: boolean
  /** Seconds played. A quick win earns a bonus. */
  time?: number
}

export type Spot =
  | { zone: 'cell'; pile: number }
  | { zone: 'foundation'; pile: number }
  | { zone: 'tableau'; pile: number; index: number }

export interface Move { from: Spot; to: Spot }

const top = (pile: Card[]) => pile[pile.length - 1]

export function startRun(random: () => number = roll): Run {
  const deck = shuffle(freshDeck(), random)
  const tableau: Card[][] = Array.from({ length: COLUMNS }, () => [])
  deck.forEach((card, i) => tableau[i % COLUMNS]!.push({ ...card, up: true }))
  return { cells: [null, null, null, null], foundations: [[], [], [], []], tableau, score: 0, moves: 0, over: false, won: false }
}

export function canStack(card: Card, onto: Card | undefined): boolean {
  return !onto || (red(card) !== red(onto) && card.rank === onto.rank - 1)
}

export const canFound = (card: Card, run: Run) => card.rank === run.foundations[SUITS.indexOf(card.suit)]!.length + 1

/** Alternating colors counting down, so the cards can travel together. */
export const isRun = (cards: Card[]) => cards.every((card, i) => !i || canStack(card, cards[i - 1]))

/** How many cards can be moved at once, using the free cells and empty columns as stepping stones. */
export function capacity(run: Run, toEmpty: boolean): number {
  const cells = run.cells.filter(cell => !cell).length
  const columns = run.tableau.filter(pile => !pile.length).length - (toEmpty ? 1 : 0)
  return (cells + 1) * 2 ** Math.max(0, columns)
}

export function take(run: Run, from: Spot): Card[] | null {
  if (from.zone === 'cell') {
    const card = run.cells[from.pile]
    return card ? [card] : null
  }
  if (from.zone === 'foundation') return null
  const pile = run.tableau[from.pile]
  if (!pile || from.index < 0 || from.index >= pile.length) return null
  const cards = pile.slice(from.index)
  return isRun(cards) ? cards : null
}

export function canMove(run: Run, from: Spot, to: Spot): boolean {
  const cards = take(run, from)
  if (run.over || !cards) return false
  const card = cards[0]!
  if (to.zone === 'foundation') return cards.length === 1 && canFound(card, run)
  if (to.zone === 'cell') return cards.length === 1 && from.zone !== 'cell' && run.cells[to.pile] === null
  if (from.zone === 'tableau' && from.pile === to.pile) return false
  const target = run.tableau[to.pile]!
  return canStack(card, top(target)) && cards.length <= capacity(run, !target.length)
}

function apply(run: Run, from: Spot, to: Spot): void {
  const cards = take(run, from)!
  if (from.zone === 'cell') run.cells[from.pile] = null
  else if (from.zone === 'tableau') run.tableau[from.pile]!.splice(from.index)
  if (to.zone === 'cell') run.cells[to.pile] = cards[0]!
  else if (to.zone === 'foundation') run.foundations[SUITS.indexOf(cards[0]!.suit)]!.push(cards[0]!)
  else run.tableau[to.pile]!.push(...cards)
}

function tally(run: Run): void {
  const home = run.foundations.reduce((sum, pile) => sum + pile.length, 0)
  run.won = home === 52
  run.over = run.won
  run.score = home * 10 + (run.won ? 300 + Math.max(0, 600 - (run.time ?? 0)) : 0)
}

export function move(run: Run, from: Spot, to: Spot): boolean {
  if (!canMove(run, from, to)) return false
  apply(run, from, to)
  run.moves++
  tally(run)
  return true
}

/** A card can go home for good once nothing still in play could need to sit on it. */
function safe(card: Card, run: Run): boolean {
  if (!canFound(card, run)) return false
  if (card.rank <= 2) return true
  return SUITS.every((suit, s) => red({ ...card, suit }) === red(card) || run.foundations[s]!.length >= card.rank - 1)
}

/** Every card resting on top of a column or in a free cell. */
function loose(run: Run): { card: Card; from: Spot }[] {
  return [
    ...run.cells.flatMap((card, pile) => card ? [{ card, from: { zone: 'cell', pile } as Spot }] : []),
    ...run.tableau.flatMap((cards, pile) => cards.length ? [{ card: top(cards)!, from: { zone: 'tableau', pile, index: cards.length - 1 } as Spot }] : []),
  ]
}

/** Send one card home if it can never be wanted again. Says which one went. */
export function autoHome(run: Run): Card | null {
  if (run.over) return null
  const next = loose(run).find(({ card }) => safe(card, run))
  if (!next) return null
  apply(run, next.from, { zone: 'foundation', pile: 0 })
  tally(run)
  return next.card
}

/** Every legal move, without the ones that change nothing. */
export function moves(run: Run): Move[] {
  const out: Move[] = []
  const emptyColumn = run.tableau.findIndex(pile => !pile.length)
  const emptyCell = run.cells.indexOf(null)
  const sources: Spot[] = run.cells.flatMap((card, pile) => card ? [{ zone: 'cell', pile } as Spot] : [])
  run.tableau.forEach((cards, pile) => {
    for (let index = cards.length - 1; index >= 0 && isRun(cards.slice(index)); index--) sources.push({ zone: 'tableau', pile, index })
  })
  for (const from of sources) {
    if (canMove(run, from, { zone: 'foundation', pile: 0 })) out.push({ from, to: { zone: 'foundation', pile: 0 } })
    run.tableau.forEach((cards, pile) => {
      const to: Spot = { zone: 'tableau', pile, index: cards.length }
      // All empty columns are alike, and shifting a whole column into one does nothing.
      if (!cards.length && (pile !== emptyColumn || (from.zone === 'tableau' && from.index === 0))) return
      if (canMove(run, from, to)) out.push({ from, to })
    })
    if (emptyCell >= 0 && canMove(run, from, { zone: 'cell', pile: emptyCell })) out.push({ from, to: { zone: 'cell', pile: emptyCell } })
  }
  return out
}

export const stuck = (run: Run) => !run.over && !moves(run).length

const code = (card: Card) => String.fromCharCode(48 + SUITS.indexOf(card.suit) * 13 + card.rank)

/** Positions that differ only in which column or cell is which count as one. */
function key(run: Run): string {
  return `${run.foundations.map(pile => pile.length).join()}|${run.cells.map(card => card ? code(card) : '').sort().join('')}|${
    run.tableau.map(pile => pile.map(code).join('')).sort().join('/')}`
}

/** Lower is better: cards still out, how deeply the next ones are buried, and clutter. */
function cost(run: Run): number {
  let out = 0
  for (const pile of run.foundations) out += 13 - pile.length
  let buried = 0
  let breaks = 0
  run.tableau.forEach(pile => {
    pile.forEach((card, i) => {
      if (canFound(card, run)) buried += pile.length - 1 - i
      if (i && !canStack(card, pile[i - 1])) breaks++
    })
  })
  const cells = run.cells.filter(Boolean).length
  const columns = run.tableau.filter(pile => !pile.length).length
  return out * 4 + buried + breaks * 2 + cells * 3 - columns * 4
}

interface Node { run: Run; path: Move[]; rank: number }

function push(heap: Node[], node: Node): void {
  heap.push(node)
  for (let i = heap.length - 1; i > 0;) {
    const up = (i - 1) >> 1
    if (heap[up]!.rank <= heap[i]!.rank) break
    ;[heap[up], heap[i]] = [heap[i]!, heap[up]!]
    i = up
  }
}

function pop(heap: Node[]): Node {
  const first = heap[0]!
  const last = heap.pop()!
  if (heap.length) {
    heap[0] = last
    for (let i = 0; ;) {
      let low = i
      for (const next of [2 * i + 1, 2 * i + 2]) if (next < heap.length && heap[next]!.rank < heap[low]!.rank) low = next
      if (low === i) break
      ;[heap[low], heap[i]] = [heap[i]!, heap[low]!]
      i = low
    }
  }
  return first
}

const copy = (run: Run): Run => ({ ...run, cells: [...run.cells], foundations: run.foundations.map(pile => [...pile]), tableau: run.tableau.map(pile => [...pile]) })

/**
 * Search ahead for a way to finish. Returns the moves to make: the whole way
 * home when one is found in time, otherwise the road to the best position seen.
 */
export function solve(start: Run, limit = 12000): { path: Move[]; solved: boolean } {
  const seen = new Set([key(start)])
  const heap: Node[] = [{ run: copy(start), path: [], rank: cost(start) }]
  let best: Node = heap[0]!
  let bestCost = Infinity
  for (let visited = 0; heap.length && visited < limit; visited++) {
    const node = pop(heap)
    for (const step of moves(node.run)) {
      const next = copy(node.run)
      apply(next, step.from, step.to)
      tally(next)
      const path = [...node.path, step]
      while (autoHome(next)) { /* Safe cards go home by themselves, as they do in play. */ }
      if (next.won) return { path, solved: true }
      const id = key(next)
      if (seen.has(id)) continue
      seen.add(id)
      const value = cost(next)
      const child: Node = { run: next, path, rank: value + path.length * 0.5 }
      if (value < bestCost) {
        bestCost = value
        best = child
      }
      push(heap, child)
    }
  }
  return { path: best.path, solved: false }
}

/** Where a card tapped twice should go: home, onto a column, then a free cell. */
export function bestTarget(run: Run, from: Spot): Spot | null {
  const home: Spot = { zone: 'foundation', pile: 0 }
  if (canMove(run, from, home)) return home
  const columns = run.tableau.map((cards, pile) => ({ cards, to: { zone: 'tableau', pile, index: cards.length } as Spot }))
    .filter(({ to }) => canMove(run, from, to))
  const onCard = columns.find(({ cards }) => cards.length)
  if (onCard) return onCard.to
  const cell = run.cells.indexOf(null)
  if (cell >= 0 && canMove(run, from, { zone: 'cell', pile: cell })) return { zone: 'cell', pile: cell }
  // Only break up a column into an empty one when something stays behind.
  return from.zone !== 'tableau' || from.index > 0 ? columns[0]?.to ?? null : null
}
