import { random as roll } from '../slot.ts'
import { PICTURES, type Picture } from './pictures.ts'

/** Cards along each side of the five boards in a run. */
export const LEVELS = {
  relaxed: [3, 4, 4, 5, 6],
  classic: [4, 5, 6, 7, 8],
  expert: [6, 7, 8, 8, 9],
} as const
export type Level = keyof typeof LEVELS
export const BOARDS = 5
export const HINTS = 3
/** Where new pictures come from: one theme of the album, or all of them. */
export type Theme = Picture['set'] | 'any'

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
export const parFor = (size: number) => Math.round(size * size * 1.35)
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

/** True when a card sits in its home cell or touches a matching neighbor. */
function bad(cards: number[], size: number, cell: number): boolean {
  return cards[cell] === cell || [0, 1, 2, 3].some(side => fits(cards, size, cell, side))
}

/** Fifteen distinct starting layouts, each broken up so every board feels fresh. */
function patternDeal(size: number, random: () => number): number[] {
  const count = size * size
  const base = Array.from({ length: count }, (_, i) => i)
  const pick = Math.floor(random() * 15)
  if (pick === 0) return shuffle(base, random)
  if (pick === 1) {
    // Staggered rows: each row shifted by a different amount and permuted.
    const rows = shuffle(Array.from({ length: size }, (_, r) => r), random)
    return rows.flatMap((r, idx) => {
      const shift = 1 + Math.floor(random() * (size - 1))
      const rev = (idx + Math.floor(random() * 2)) % 2 === 1
      const row = Array.from({ length: size }, (_, c) => r * size + (c + shift) % size)
      return rev ? row.reverse() : row
    })
  }
  if (pick === 2) {
    // Staggered columns: transpose, shift each column, then lay back out.
    const cols = shuffle(Array.from({ length: size }, (_, c) => c), random)
    const out = new Array<number>(count)
    cols.forEach((c, idx) => {
      const shift = 1 + Math.floor(random() * (size - 1))
      const rev = (idx + Math.floor(random() * 2)) % 2 === 1
      for (let r = 0; r < size; r++) {
        const sr = rev ? size - 1 - r : r
        out[r * size + idx] = ((sr + shift) % size) * size + c
      }
    })
    return out
  }
  if (pick === 3) {
    // Checkerboard split: light and dark cells scrambled separately and swapped.
    const even = shuffle(base.filter(i => (Math.floor(i / size) + i % size) % 2 === 0), random)
    const odd = shuffle(base.filter(i => (Math.floor(i / size) + i % size) % 2 === 1), random)
    let ei = 0, oi = 0
    return base.map(i => (Math.floor(i / size) + i % size) % 2 === 0 ? odd[oi++] ?? even[ei++]! : even[ei++] ?? odd[oi++]!)
  }
  if (pick === 4) {
    // Spiral peel: read in a spiral, reverse, and break into alternating halves.
    const ring: number[] = []
    let top = 0, bottom = size - 1, left = 0, right = size - 1
    while (top <= bottom && left <= right) {
      for (let c = left; c <= right; c++) ring.push(top * size + c)
      top++
      for (let r = top; r <= bottom; r++) ring.push(r * size + right)
      right--
      if (top <= bottom) { for (let c = right; c >= left; c--) ring.push(bottom * size + c); bottom-- }
      if (left <= right) { for (let r = bottom; r >= top; r--) ring.push(r * size + left); left++ }
    }
    ring.reverse()
    const mid = Math.floor(count / 2)
    return shuffle(ring.slice(0, mid), random).concat(shuffle(ring.slice(mid), random))
  }
  if (pick === 5) {
    // Quadrant swap: split into four blocks, rotate the blocks, and scramble inside each.
    const half = Math.floor(size / 2)
    const quads: number[][] = [[], [], [], []]
    for (let i = 0; i < count; i++) {
      const q = (Math.floor(i / size) < half ? 0 : 2) + (i % size < half ? 0 : 1)
      quads[q]!.push(i)
    }
    const order = shuffle([0, 1, 2, 3], random)
    const pool = order.map(q => shuffle(quads[q]!, random))
    const out = new Array<number>(count)
    for (let i = 0; i < count; i++) {
      const q = (Math.floor(i / size) < half ? 0 : 2) + (i % size < half ? 0 : 1)
      out[i] = pool[q]!.pop() ?? pool.find(p => p.length)!.pop()!
    }
    return out
  }
  if (pick === 6) {
    // Diagonal stripes: group by (r + c) % size, permute stripes, and scramble within.
    const stripes = Array.from({ length: size }, (_, s) => shuffle(base.filter(i => (Math.floor(i / size) + i % size) % size === s), random))
    return shuffle(stripes, random).flat()
  }
  if (pick === 7) {
    // Anti-diagonal stripes: group by (r - c + size) % size, permute and interleave.
    const stripes = Array.from({ length: size }, (_, s) => shuffle(base.filter(i => (Math.floor(i / size) - i % size + size) % size === s), random))
    return shuffle(stripes, random).flat()
  }
  if (pick === 8) {
    // Snake path: zig-zag across rows, reverse, and shift by a random offset.
    const snake = Array.from({ length: size }, (_, r) => {
      const row = Array.from({ length: size }, (_, c) => r * size + (r % 2 ? size - 1 - c : c))
      return row
    }).flat().reverse()
    const shift = 1 + Math.floor(random() * (count - 1))
    return snake.map((_, i) => snake[(i + shift) % count]!)
  }
  if (pick === 9) {
    // Inside-out rings: group by Chebyshev ring from the border, reverse ring order, and shuffle each ring.
    const depth = (i: number) => {
      const r = Math.floor(i / size), c = i % size
      return Math.min(r, c, size - 1 - r, size - 1 - c)
    }
    const maxD = Math.floor((size - 1) / 2)
    const rings = Array.from({ length: maxD + 1 }, (_, d) => shuffle(base.filter(i => depth(i) === d), random)).reverse()
    return rings.flat()
  }
  if (pick === 10) {
    // Transpose and mirror across both axes, then shift rows.
    const shift = 1 + Math.floor(random() * (size - 1))
    return base.map(i => {
      const r = Math.floor(i / size), c = i % size
      return ((size - 1 - c + shift) % size) * size + (size - 1 - r)
    })
  }
  if (pick === 11) {
    // Stride walk: step through the board by a stride coprime to count.
    const gcd = (a: number, b: number): number => b ? gcd(b, a % b) : a
    const strides = Array.from({ length: count - 2 }, (_, i) => i + 2).filter(s => gcd(s, count) === 1 && s !== size)
    const stride = strides[Math.floor(random() * strides.length)] ?? 2
    const start = 1 + Math.floor(random() * (count - 1))
    return base.map((_, i) => (start + i * stride) % count)
  }
  if (pick === 12) {
    // Riffle shuffle: split into top and bottom halves, reverse each, and interleave.
    const mid = Math.floor(count / 2)
    const a = shuffle(base.slice(0, mid), random)
    const b = shuffle(base.slice(mid), random)
    const out: number[] = []
    for (let i = 0; i < Math.max(a.length, b.length); i++) {
      if (i < b.length) out.push(b[i]!)
      if (i < a.length) out.push(a[i]!)
    }
    return out
  }
  if (pick === 13) {
    // Pinwheel: rotate 90° or 270°, then shift alternating rows.
    const cw = random() < 0.5
    const shift = 1 + Math.floor(random() * (size - 1))
    return base.map(i => {
      const r = Math.floor(i / size), c = (i % size + (r % 2 ? shift : 0)) % size
      return cw ? (size - 1 - c) * size + r : c * size + (size - 1 - r)
    })
  }
  // Corner-to-center scatter: sort by distance from center, reverse, and pair opposite ends.
  const mid = (size - 1) / 2
  const byDist = base.slice().sort((a, b) => {
    const da = Math.hypot(Math.floor(a / size) - mid, a % size - mid)
    const db = Math.hypot(Math.floor(b / size) - mid, b % size - mid)
    return db - da || (random() - 0.5)
  })
  const out: number[] = []
  for (let l = 0, r = count - 1; l <= r; l++, r--) {
    out.push(byDist[l]!)
    if (l < r) out.push(byDist[r]!)
  }
  return out
}

/** Shuffled cards: none in its home cell, and no two matching neighbors touching. */
export function deal(size: number, random: () => number = roll): number[] {
  for (let attempt = 0; attempt < 8; attempt++) {
    const cards = attempt === 0 ? patternDeal(size, random) : shuffle(Array.from({ length: size * size }, (_, i) => i), random)
    for (let tries = 0; tries < 600; tries++) {
      const cell = cards.findIndex((_, i) => bad(cards, size, i))
      if (cell < 0) return cards
      const other = Math.min(cards.length - 1, Math.floor(random() * cards.length))
      if (other === cell) continue
      ;[cards[cell], cards[other]] = [cards[other], cards[cell]]
    }
    if (!cards.some((_, i) => bad(cards, size, i))) return cards
  }
  // Not seen in practice: every attempt above was unlucky, so take a plain shuffle.
  return shuffle(Array.from({ length: size * size }, (_, i) => i), random)
}

function setUp(level: Level, board: number, random: () => number) {
  const size = LEVELS[level][board]
  return { board, size, cards: deal(size, random), moves: 0, hints: HINTS }
}

/**
 * Every picture in random order, best choice first: unsolved ones from the
 * theme, then any other unsolved one, then ones solved before.
 */
function queue(seen: readonly string[], theme: Theme, without: readonly string[], random: () => number): string[] {
  const rank = (picture: Picture) => {
    const own = theme === 'any' || picture.set === theme
    return seen.includes(picture.id) ? (own ? 2 : 3) : own ? 0 : 1
  }
  return shuffle(PICTURES.filter(picture => !without.includes(picture.id)), random)
    .sort((a, b) => rank(a) - rank(b)).map(picture => picture.id)
}

export function startRun(level: Level = 'classic', seen: readonly string[] = [], random: () => number = roll, theme: Theme = 'any'): Run {
  const pictures = queue(seen, theme, [], random).slice(0, BOARDS)
  return { level, pictures, ...setUp(level, 0, random), score: 0, stars: [], over: false }
}

/** Choose the pictures after this one again, as when the theme changes or one of them has been solved. */
export function refill(run: Run, seen: readonly string[], theme: Theme = 'any', random: () => number = roll): Run {
  const kept = run.pictures.slice(0, run.board + 1)
  return { ...run, pictures: [...kept, ...queue(seen, theme, kept, random)].slice(0, BOARDS) }
}

/** Trade the picture in play for another. The score and the earlier pictures stay. */
export function skipPicture(run: Run, seen: readonly string[], theme: Theme = 'any', random: () => number = roll): Run {
  if (run.over || solved(run)) return run
  const [id] = queue(seen, theme, run.pictures.slice(0, run.board + 1), random)
  return refill(choosePicture(run, id!, random), seen, theme, random)
}

/** Play a chosen picture now, or next if this one is finished. A board already begun is dealt again. */
export function choosePicture(run: Run, id: string, random: () => number = roll): Run {
  if (run.over) return run
  const done = solved(run)
  const slot = done ? run.board + 1 : run.board
  const pictures = [...run.pictures]
  const later = pictures.indexOf(id, slot)
  if (later >= 0) pictures[later] = pictures[slot]!
  pictures[slot] = id
  // Always deal a fresh shuffle when switching the active board.
  return { ...run, pictures, ...(done ? {} : setUp(run.level, run.board, random)) }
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

/**
 * Which way the picture is pulled at each corner of a cell (top left, top right,
 * bottom right, bottom left) to clear the frame on open sides: -1, 0 or 1 across and down.
 * Joined cards get the same pull at a corner they share, so the picture runs on unbroken.
 */
export function pulls(run: Run, cell: number): [number, number][] {
  // A finished picture has no frames left to clear.
  if (solved(run)) return [[0, 0], [0, 0], [0, 0], [0, 0]]
  const own = joins(run, cell)
  const sides = around(cell, run.size)
  /** The pull along one axis, from the frame on `side`; `beside` is the corner's other side. */
  const pull = (side: number, beside: number) => {
    const inward = side === 0 || side === 3 ? 1 : -1
    if (!own[side]) return inward
    if (own[beside] && !joins(run, sides[beside])[side]) return inward
    // An inner corner: the card diagonally across has its frame on the other side of the line.
    const past = sides[side]
    if (joins(run, past)[beside] && !joins(run, around(past, run.size)[beside])[(side + 2) % 4]) return -inward
    return 0
  }
  return [[0, 3], [0, 1], [2, 1], [2, 3]].map(([down, across]) => [pull(across, down), pull(down, across)])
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
