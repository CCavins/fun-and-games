import { random as roll } from '../slot.ts'

/** A run is five boards. Each one starts this many slides from solved. */
export const BOARDS = [
  { size: 3, par: 12 }, { size: 3, par: 20 }, { size: 4, par: 24 }, { size: 4, par: 34 }, { size: 4, par: 46 },
] as const
export const PICTURES = 12

export interface Run {
  size: number
  tiles: number[]
  moves: number
  par: number
  /** Which painting this board is cut from. */
  picture: number
  score: number
  /** Stars earned on each finished board. */
  stars: number[]
  over: boolean
}

export function solved(tiles: number[]): boolean {
  return tiles.every((tile, index) => tile === (index === tiles.length - 1 ? 0 : index + 1))
}

export function solvable(tiles: number[], size: number): boolean {
  const values = tiles.filter(Boolean)
  let odd = false
  for (let i = 0; i < values.length; i++) for (let j = i + 1; j < values.length; j++) if (values[i] > values[j]) odd = !odd
  if (size % 2) return !odd
  return (size - Math.floor(tiles.indexOf(0) / size)) % 2 === 0 ? odd : !odd
}

function neighbors(gap: number, size: number): number[] {
  return [gap % size ? gap - 1 : -1, gap % size < size - 1 ? gap + 1 : -1, gap - size, gap + size].filter(at => at >= 0 && at < size * size)
}

/** Walk the gap around a solved board, never straight back, so par is always enough. */
export function scramble(size: number, slides: number, random: () => number = roll): number[] {
  const tiles = Array.from({ length: size * size }, (_, index) => (index + 1) % (size * size))
  let gap = tiles.length - 1
  let last = -1
  for (let i = 0; i < slides; i++) {
    const options = neighbors(gap, size).filter(at => at !== last)
    const to = options[Math.min(options.length - 1, Math.floor(random() * options.length))]
    tiles[gap] = tiles[to]
    tiles[to] = 0
    last = gap
    gap = to
  }
  // A short loop can come back to the start.
  if (solved(tiles)) return scramble(size, slides + 1, random)
  return tiles
}

function board(index: number, first: number, random: () => number) {
  const { size, par } = BOARDS[index]
  return { size, par, tiles: scramble(size, par, random), moves: 0, picture: (first + index * 5) % PICTURES }
}

export function startRun(random: () => number = roll): Run {
  return { ...board(0, Math.floor(random() * PICTURES), random), score: 0, stars: [], over: false }
}

export const starsFor = (moves: number, par: number) => moves <= par * 1.4 ? 3 : moves <= par * 2.6 ? 2 : 1

/** Every tile between the tapped one and the gap moves together, as one move. */
export function slide(run: Run, index: number): { run: Run; moved: boolean; solvedNow: boolean; gained: number } {
  const { size } = run
  const gap = run.tiles.indexOf(0)
  const row = Math.floor(index / size) === Math.floor(gap / size)
  const nothing = { run, moved: false, solvedNow: false, gained: 0 }
  if (run.over || index === gap || index < 0 || index >= run.tiles.length || (!row && index % size !== gap % size) || solved(run.tiles)) return nothing
  const by = (row ? 1 : size) * Math.sign(index - gap)
  const tiles = run.tiles.slice()
  for (let at = gap; at !== index; at += by) tiles[at] = tiles[at + by]
  tiles[index] = 0
  const moves = run.moves + 1
  if (!solved(tiles)) return { ...nothing, run: { ...run, tiles, moves }, moved: true }
  const stars = starsFor(moves, run.par)
  const gained = stars * 100 + Math.max(0, run.par * 3 - moves) * 2
  return {
    run: { ...run, tiles, moves, score: run.score + gained, stars: [...run.stars, stars], over: run.stars.length + 1 >= BOARDS.length },
    moved: true, solvedNow: true, gained,
  }
}

/** Deal the next board once the finished picture has been shown. */
export function advance(run: Run, random: () => number = roll): Run {
  if (run.over || !solved(run.tiles)) return run
  return { ...run, ...board(run.stars.length, run.picture - (run.stars.length - 1) * 5 + PICTURES * 5, random) }
}
