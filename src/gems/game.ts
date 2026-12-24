import { random as roll } from '../slot.ts'

/** Gem Drop: falling four-gem pieces. Rows clear when they fill. */
export const COLS = 10
export const ROWS = 20
/** Hidden rows above the well where pieces appear. */
export const SPARE = 2
export const LOCK_DELAY = 0.5
export const MAX_RESETS = 15
export const PREVIEW = 3

export type Kind = 'I' | 'O' | 'T' | 'S' | 'Z' | 'J' | 'L'
export const KINDS: Kind[] = ['I', 'O', 'T', 'S', 'Z', 'J', 'L']

/** Each piece's cells in its spawn rotation, on a 4×4 or 3×3 grid, y down. */
const SHAPES: Record<Kind, [number, number][]> = {
  I: [[0, 1], [1, 1], [2, 1], [3, 1]],
  O: [[1, 0], [2, 0], [1, 1], [2, 1]],
  T: [[1, 0], [0, 1], [1, 1], [2, 1]],
  S: [[1, 0], [2, 0], [0, 1], [1, 1]],
  Z: [[0, 0], [1, 0], [1, 1], [2, 1]],
  J: [[0, 0], [0, 1], [1, 1], [2, 1]],
  L: [[2, 0], [0, 1], [1, 1], [2, 1]],
}
const SIZE: Record<Kind, number> = { I: 4, O: 4, T: 3, S: 3, Z: 3, J: 3, L: 3 }

/** Super Rotation System wall kicks, in screen coordinates (y down). */
const KICKS: Record<string, [number, number][]> = {
  '0>1': [[0, 0], [-1, 0], [-1, -1], [0, 2], [-1, 2]],
  '1>0': [[0, 0], [1, 0], [1, 1], [0, -2], [1, -2]],
  '1>2': [[0, 0], [1, 0], [1, 1], [0, -2], [1, -2]],
  '2>1': [[0, 0], [-1, 0], [-1, -1], [0, 2], [-1, 2]],
  '2>3': [[0, 0], [1, 0], [1, -1], [0, 2], [1, 2]],
  '3>2': [[0, 0], [-1, 0], [-1, 1], [0, -2], [-1, -2]],
  '3>0': [[0, 0], [-1, 0], [-1, 1], [0, -2], [-1, -2]],
  '0>3': [[0, 0], [1, 0], [1, -1], [0, 2], [1, 2]],
}
const I_KICKS: Record<string, [number, number][]> = {
  '0>1': [[0, 0], [-2, 0], [1, 0], [-2, 1], [1, -2]],
  '1>0': [[0, 0], [2, 0], [-1, 0], [2, -1], [-1, 2]],
  '1>2': [[0, 0], [-1, 0], [2, 0], [-1, -2], [2, 1]],
  '2>1': [[0, 0], [1, 0], [-2, 0], [1, 2], [-2, -1]],
  '2>3': [[0, 0], [2, 0], [-1, 0], [2, -1], [-1, 2]],
  '3>2': [[0, 0], [-2, 0], [1, 0], [-2, 1], [1, -2]],
  '3>0': [[0, 0], [1, 0], [-2, 0], [1, 2], [-2, -1]],
  '0>3': [[0, 0], [-1, 0], [2, 0], [-1, -2], [2, 1]],
}

export interface Piece { kind: Kind; rot: number; x: number; y: number }

export interface Run {
  /** Rows from the top, hidden rows first. '' is empty. */
  board: string[][]
  piece: Piece
  hold: Kind | null
  held: boolean
  queue: Kind[]
  score: number
  lines: number
  level: number
  /** The level the run began on. */
  start: number
  /** Clears in a row; -1 when the last piece cleared nothing. */
  combo: number
  /** Whether the last clear was a four-row clear or a spin, for the back-to-back bonus. */
  b2b: boolean
  fall: number
  lock: number
  resets: number
  /** The lowest row any gem of the piece has reached, so lock resets can't stall forever. */
  lowest: number
  /** Whether the last successful move was a rotation, for spotting T-spins. */
  spun: boolean
  pieces: number
  over: boolean
}

export type Event =
  | { type: 'move' | 'rotate' | 'hold' | 'land' | 'over' }
  | { type: 'lock'; cells: [number, number][]; kind: Kind; dropped: number }
  | { type: 'clear'; rows: number[]; count: number; points: number; spin: boolean; b2b: boolean; combo: number; perfect: boolean }
  | { type: 'level'; level: number }

export function cells(piece: Piece): [number, number][] {
  const n = SIZE[piece.kind]
  return SHAPES[piece.kind].map(([cx, cy]) => {
    let x = cx
    let y = cy
    for (let i = 0; i < ((piece.rot % 4) + 4) % 4; i++) [x, y] = [n - 1 - y, x]
    return [piece.x + x, piece.y + y] as [number, number]
  })
}

export function fits(board: string[][], piece: Piece): boolean {
  return cells(piece).every(([x, y]) => x >= 0 && x < COLS && y < ROWS + SPARE && (y < 0 || !board[y]![x]))
}

/** Seconds per row: the classic guideline curve, levelling off at 20 rows a second. */
export function gravity(level: number): number {
  return Math.max(0.05, (0.8 - (level - 1) * 0.007) ** (level - 1))
}

function bag(random: () => number): Kind[] {
  const out = [...KINDS]
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1))
    ;[out[i], out[j]] = [out[j]!, out[i]!]
  }
  return out
}

function spawn(kind: Kind): Piece {
  return { kind, rot: 0, x: 3, y: SPARE - 1 }
}

function next(run: Run, random: () => number): Kind {
  while (run.queue.length <= PREVIEW + 1) run.queue.push(...bag(random))
  return run.queue.shift()!
}

function enter(run: Run, kind: Kind, events: Event[]): void {
  run.piece = spawn(kind)
  run.fall = 0
  run.lock = 0
  run.resets = 0
  run.spun = false
  run.lowest = base(run.piece)
  // Drop one row straight away if there is room, so a new piece is visible at once.
  const lower = { ...run.piece, y: run.piece.y + 1 }
  if (fits(run.board, lower)) run.piece = lower
  if (!fits(run.board, run.piece)) {
    run.over = true
    events.push({ type: 'over' })
  }
}

export function startRun(random: () => number = roll, level = 1): Run {
  const run = {
    board: Array.from({ length: ROWS + SPARE }, () => Array<string>(COLS).fill('')),
    hold: null, held: false, queue: [], score: 0, lines: 0, level, start: level, combo: -1, b2b: false,
    fall: 0, lock: 0, resets: 0, lowest: 0, spun: false, pieces: 0, over: false,
  } as unknown as Run
  enter(run, next(run, random), [])
  return run
}

export const ghost = (run: Run): Piece => {
  let piece = run.piece
  while (fits(run.board, { ...piece, y: piece.y + 1 })) piece = { ...piece, y: piece.y + 1 }
  return piece
}

const base = (piece: Piece) => Math.max(...cells(piece).map(([, y]) => y))
const grounded = (run: Run) => !fits(run.board, { ...run.piece, y: run.piece.y + 1 })

/** Moving or turning a grounded piece buys more time, a limited number of times. */
function touched(run: Run): void {
  const bottom = base(run.piece)
  if (bottom > run.lowest) {
    run.lowest = bottom
    run.resets = 0
  }
  if (grounded(run) && run.resets < MAX_RESETS) {
    run.lock = 0
    run.resets++
  }
}

export function shift(run: Run, dx: number): Event[] {
  if (run.over) return []
  const moved = { ...run.piece, x: run.piece.x + dx }
  if (!fits(run.board, moved)) return []
  run.piece = moved
  run.spun = false
  touched(run)
  return [{ type: 'move' }]
}

export function rotate(run: Run, turn: 1 | -1 | 2): Event[] {
  if (run.over || run.piece.kind === 'O') return []
  const from = run.piece.rot
  const to = (from + turn + 4) % 4
  // A half turn has no kick table; try it in place and one step either side.
  const table = turn === 2 ? [[0, 0], [1, 0], [-1, 0], [0, -1]] as [number, number][]
    : (run.piece.kind === 'I' ? I_KICKS : KICKS)[`${from}>${to}`]!
  for (const [kx, ky] of table) {
    const moved = { ...run.piece, rot: to, x: run.piece.x + kx, y: run.piece.y + ky }
    if (fits(run.board, moved)) {
      run.piece = moved
      run.spun = true
      touched(run)
      return [{ type: 'rotate' }]
    }
  }
  return []
}

export function hold(run: Run, random: () => number = roll): Event[] {
  if (run.over || run.held) return []
  const events: Event[] = [{ type: 'hold' }]
  const kind = run.piece.kind
  if (run.hold) enter(run, run.hold, events)
  else enter(run, next(run, random), events)
  run.hold = kind
  run.held = true
  return events
}

/** A T that turned into place with three of its four corners filled. */
function tSpin(run: Run): boolean {
  if (run.piece.kind !== 'T' || !run.spun) return false
  const { x, y } = run.piece
  const filled = [[0, 0], [2, 0], [0, 2], [2, 2]].filter(([cx, cy]) => {
    const px = x + cx!
    const py = y + cy!
    return px < 0 || px >= COLS || py >= ROWS + SPARE || (py >= 0 && Boolean(run.board[py]![px]))
  })
  return filled.length >= 3
}

const LINE_POINTS = [0, 100, 300, 500, 800]
const SPIN_POINTS = [400, 800, 1200, 1600]

function settle(run: Run, events: Event[], random: () => number, dropped: number): void {
  const spin = tSpin(run)
  const placed = cells(run.piece)
  for (const [x, y] of placed) run.board[y]![x] = run.piece.kind
  events.push({ type: 'lock', cells: placed, kind: run.piece.kind, dropped })
  run.pieces++
  // Locking entirely above the well ends the game.
  if (placed.every(([, y]) => y < SPARE)) {
    run.over = true
    events.push({ type: 'over' })
    return
  }
  const rows = run.board.flatMap((row, y) => row.every(Boolean) ? [y] : [])
  const count = rows.length
  if (count || spin) {
    const hard = count === 4 || (spin && count > 0)
    const b2b = hard && run.b2b
    let points = (spin ? SPIN_POINTS[count]! : LINE_POINTS[count]!) * run.level
    if (b2b) points = Math.floor(points * 1.5)
    if (count) {
      run.combo++
      points += 50 * Math.max(0, run.combo) * run.level
      run.b2b = hard
    }
    for (const y of rows) {
      run.board.splice(y, 1)
      run.board.unshift(Array<string>(COLS).fill(''))
    }
    const perfect = count > 0 && run.board.every(row => row.every(cell => !cell))
    if (perfect) points += 2000 * run.level
    run.score += points
    run.lines += count
    events.push({ type: 'clear', rows, count, points, spin, b2b, combo: Math.max(0, run.combo), perfect })
    const level = run.start + Math.floor(run.lines / 10)
    if (level > run.level) {
      run.level = level
      events.push({ type: 'level', level })
    }
  } else run.combo = -1
  run.held = false
  enter(run, next(run, random), events)
}

export function hardDrop(run: Run, random: () => number = roll): Event[] {
  if (run.over) return []
  const events: Event[] = []
  const landed = ghost(run)
  const dropped = landed.y - run.piece.y
  if (dropped) run.spun = false
  run.piece = landed
  run.score += dropped * 2
  settle(run, events, random, dropped)
  return events
}

/** Pull the piece down one row by hand, for a point. */
export function nudge(run: Run): Event[] {
  if (run.over || grounded(run)) return []
  run.piece = { ...run.piece, y: run.piece.y + 1 }
  run.fall = 0
  run.spun = false
  run.score++
  touched(run)
  return grounded(run) ? [{ type: 'land' }] : []
}

/** Advance by `dt` seconds. Soft drop falls twenty times faster and scores a point a row. */
export function step(run: Run, input: { soft?: boolean }, dt: number, random: () => number = roll): Event[] {
  const events: Event[] = []
  if (run.over) return events
  const rate = input.soft ? Math.min(gravity(run.level), 0.03) : gravity(run.level)
  if (grounded(run)) {
    run.lock += dt
    if (run.lock >= LOCK_DELAY) settle(run, events, random, 0)
    return events
  }
  run.fall += dt
  while (run.fall >= rate && !run.over) {
    run.fall -= rate
    if (grounded(run)) {
      run.fall = 0
      events.push({ type: 'land' })
      break
    }
    run.piece = { ...run.piece, y: run.piece.y + 1 }
    run.spun = false
    if (input.soft) run.score++
    touched(run)
  }
  return events
}
