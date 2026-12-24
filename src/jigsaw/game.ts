import { random as roll } from '../slot.ts'
import { PICTURES } from './pictures.ts'

/** Cards along each side of the five boards in a run. */
export const LEVELS = {
  relaxed: [3, 4, 4, 5, 6],
  classic: [4, 5, 6, 7, 8],
  expert: [6, 7, 8, 8, 9],
} as const
export type Level = keyof typeof LEVELS
export const BOARDS = 5
export const HINTS = 3
/** Crowded pictures land on the second, fourth and last boards. */
const BUSY = [false, true, false, true, true]

export interface Run {
  level: Level
  /** The five picture ids for this run. */
  pictures: string[]
  board: number
  size: number
  /** The card lying in each cell. Card n belongs in cell n. */
  cards: number[]
  moves: number
  /** Hints left for this picture. */
  hints: number
  score: number
  /** Stars earned on each finished picture. */
  stars: number[]
  over: boolean
}

export const solved = (run: Pick<Run, 'cards'>) => run.cards.every((card, cell) => card === cell)
export const parFor = (size: number) => Math.round(size * size * 1.05)
export const starsFor = (moves: number, size: number) => moves <= parFor(size) ? 3 : moves <= parFor(size) * 1.6 ? 2 : 1

function shuffle<T>(list: T[], random: () => number): T[] {
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.min(i, Math.floor(random() * (i + 1)))
    ;[list[i], list[j]] = [list[j], list[i]]
  }
  return list
}

/** Cells above, right, below and left, or -1 past the edge. */
function around(cell: number, size: number): number[] {
  const col = cell % size
  return [cell - size, col < size - 1 ? cell + 1 : -1, cell + size < size * size ? cell + size : -1, col ? cell - 1 : -1]
}

/** True when the cards in two touching cells also touch in the picture, the same way round. */
function fits(cards: number[], size: number, cell: number, side: number): boolean {
  const next = around(cell, size)[side]
  return next >= 0 && around(cards[cell], size)[side] === cards[next]
}

/** Shuffled cards with no two neighbors already joined. */
export function deal(size: number, random: () => number = roll): number[] {
  const cards = shuffle(Array.from({ length: size * size }, (_, i) => i), random)
  for (let tries = 0; tries < 400; tries++) {
    const cell = cards.findIndex((_, i) => [0, 1, 2, 3].some(side => fits(cards, size, i, side)))
    if (cell < 0) break
    const other = Math.min(cards.length - 1, Math.floor(random() * cards.length))
    ;[cards[cell], cards[other]] = [cards[other], cards[cell]]
  }
  return cards
}

/** Stick some cards together before play, so a board opens with pieces of many sizes. */
export function clump(run: Run, random: () => number = roll): Run {
  const { size } = run
  const count = size * size
  let next = run
  for (let made = 0, tries = 0; made < Math.round(count / 5) && tries < count * 4; tries++) {
    const cell = Math.min(count - 1, Math.floor(random() * count))
    const side = random() < 0.5 ? 1 : 2
    const spot = around(cell, size)[side]
    const mate = around(next.cards[cell], size)[side]
    if (spot < 0 || mate < 0 || next.cards[spot] === mate) continue
    const from = next.cards.indexOf(mate)
    // Only loose cards are brought in and pushed out, so finished clumps stay whole.
    if (groupOf(next, from).length > 1 || groupOf(next, spot).length > 1 || groupOf(next, cell).length > 4) continue
    const moved = move(next, from, spot).run
    // Always leave at least one loose card to start with.
    if (!moved.cards.some((_, at) => groupOf(moved, at).length === 1)) continue
    next = moved
    made++
  }
  return { ...next, moves: run.moves }
}

function setUp(level: Level, board: number, random: () => number) {
  const size = LEVELS[level][board]
  const blank: Run = { level, pictures: [], board, size, cards: deal(size, random), moves: 0, hints: HINTS, score: 0, stars: [], over: false }
  return { board, size, cards: clump(blank, random).cards, moves: 0, hints: HINTS }
}

/** Pictures the player has not finished yet come first. */
export function startRun(level: Level = 'classic', seen: readonly string[] = [], random: () => number = roll): Run {
  const pile = (busy: boolean) => {
    const ids = shuffle(PICTURES.filter(picture => picture.busy === busy).map(picture => picture.id), random)
    return [...ids.filter(id => !seen.includes(id)), ...ids.filter(id => seen.includes(id))]
  }
  const piles = [pile(false), pile(true)]
  const pictures = BUSY.map(busy => piles[Number(busy)].shift()!)
  return { level, pictures, ...setUp(level, 0, random), score: 0, stars: [], over: false }
}

/** The board a picture picked from the album can go on without undoing any work, or -1. */
export function openSlot(run: Run): number {
  if (solved(run)) return run.board + 1 < BOARDS ? run.board + 1 : -1
  return run.moves ? -1 : run.board
}

/** Put a chosen picture on an open board. One already in the run trades places. */
export function choosePicture(run: Run, id: string): Run {
  const slot = openSlot(run)
  if (slot < 0) return run
  const pictures = [...run.pictures]
  const other = pictures.indexOf(id)
  if (other >= 0) pictures[other] = pictures[slot]
  pictures[slot] = id
  return { ...run, pictures }
}

/** Which sides of a cell (above, right, below, left) are joined to a neighbor. */
export function joins(run: Run, cell: number): boolean[] {
  return [0, 1, 2, 3].map(side => fits(run.cards, run.size, cell, side))
}

/** Every cell joined to this one, itself first. They move together. */
export function groupOf(run: Run, cell: number): number[] {
  const group = [cell]
  for (const at of group) {
    const sides = around(at, run.size)
    joins(run, at).forEach((joined, side) => { if (joined && !group.includes(sides[side])) group.push(sides[side]) })
  }
  return group
}

export interface Moved { run: Run; moved: boolean; solvedNow: boolean; gained: number }

/**
 * Carry a card, and everything joined to it, so the card lands on another cell.
 * A group stops at the edge of the board. The cards it covers fill the cells it left.
 */
export function move(run: Run, from: number, to: number): Moved {
  const nothing = { run, moved: false, solvedNow: false, gained: 0 }
  const { size } = run
  const inside = (cell: number) => Number.isInteger(cell) && cell >= 0 && cell < size * size
  if (run.over || solved(run) || !inside(from) || !inside(to)) return nothing
  const group = groupOf(run, from)
  const rows = group.map(cell => Math.floor(cell / size))
  const cols = group.map(cell => cell % size)
  const hold = (by: number, list: number[]) => Math.max(-Math.min(...list), Math.min(size - 1 - Math.max(...list), by))
  const by = hold(Math.floor(to / size) - Math.floor(from / size), rows) * size + hold(to % size - from % size, cols)
  if (!by) return nothing

  const cards = run.cards.slice()
  const targets = new Set(group.map(cell => cell + by))
  for (const cell of group) cards[cell + by] = run.cards[cell]
  for (const cell of targets) {
    if (group.includes(cell)) continue
    // Step back the way the group came until reaching a cell it has left empty.
    let back = cell - by
    while (targets.has(back)) back -= by
    cards[back] = run.cards[cell]
  }
  const next: Run = { ...run, cards, moves: run.moves + 1 }
  if (!solved(next)) return { run: next, moved: true, solvedNow: false, gained: 0 }

  const stars = starsFor(next.moves, size)
  const gained = size * size * 10 + stars * 50 + Math.max(0, parFor(size) - next.moves) * 5 - (HINTS - run.hints) * 20
  next.score += gained
  next.stars = [...run.stars, stars]
  next.over = next.stars.length >= BOARDS
  return { run: next, moved: true, solvedNow: true, gained }
}

/** A card that is out of place and where it goes, starting beside finished parts. */
export function hint(run: Run): { from: number; to: number } | null {
  let best: { from: number; to: number; near: number } | null = null
  run.cards.forEach((card, cell) => {
    if (card === cell) return
    const near = around(card, run.size).filter(next => next >= 0 && run.cards[next] === next).length
    if (!best || near > best.near || (near === best.near && card < best.to)) best = { from: cell, to: card, near }
  })
  return best
}

export function spendHint(run: Run): Run {
  return !run.hints || run.over || solved(run) ? run : { ...run, hints: run.hints - 1 }
}

/** Lay out the next picture once the finished one has been admired. */
export function advance(run: Run, random: () => number = roll): Run {
  return run.over || !solved(run) ? run : { ...run, ...setUp(run.level, run.board + 1, random) }
}
