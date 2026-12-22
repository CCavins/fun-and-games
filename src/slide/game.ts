import { random as roll } from '../slot.ts'

export interface Run {
  size: number
  tiles: number[]
  moves: number
  score: number
  solvedCount: number
  over: boolean
}

export function solved(tiles: number[]): boolean {
  return tiles.every((tile, index) => tile === (index === tiles.length - 1 ? 0 : index + 1))
}

function inversions(tiles: number[]): number {
  const values = tiles.filter(Boolean)
  let count = 0
  for (let i = 0; i < values.length; i++) {
    for (let j = i + 1; j < values.length; j++) if (values[i] > values[j]) count++
  }
  return count
}

export function solvable(tiles: number[], size: number): boolean {
  const odd = inversions(tiles) % 2 === 1
  if (size % 2 === 1) return !odd
  const blankRow = Math.floor(tiles.indexOf(0) / size)
  const blankFromBottom = size - blankRow
  return blankFromBottom % 2 === 0 ? odd : !odd
}

export function shuffle(size: number, random: () => number = roll): number[] {
  const tiles = Array.from({ length: size * size }, (_, index) => (index + 1) % (size * size))
  do {
    for (let i = tiles.length - 1; i > 0; i--) {
      const j = Math.min(i, Math.floor(random() * (i + 1)))
      const swap = tiles[i]
      tiles[i] = tiles[j]
      tiles[j] = swap
    }
  } while (!solvable(tiles, size) || solved(tiles))
  return tiles
}

export function startRun(random: () => number = roll): Run {
  return { size: 3, tiles: shuffle(3, random), moves: 0, score: 0, solvedCount: 0, over: false }
}

export function slide(run: Run, index: number, random: () => number = roll): { run: Run; moved: boolean; solvedNow: boolean } {
  if (run.over) return { run, moved: false, solvedNow: false }
  const empty = run.tiles.indexOf(0)
  const size = run.size
  const sameRow = Math.floor(index / size) === Math.floor(empty / size) && Math.abs(index - empty) === 1
  const sameCol = index % size === empty % size && Math.abs(index - empty) === size
  if (!sameRow && !sameCol) return { run, moved: false, solvedNow: false }
  const tiles = run.tiles.slice()
  tiles[empty] = tiles[index]
  tiles[index] = 0
  const moves = run.moves + 1
  if (!solved(tiles)) return { run: { ...run, tiles, moves }, moved: true, solvedNow: false }
  const gained = 120 + Math.max(0, 80 - moves) + run.solvedCount * 20
  const solvedCount = run.solvedCount + 1
  const nextSize = solvedCount >= 2 ? 4 : 3
  return {
    run: {
      size: nextSize,
      tiles: shuffle(nextSize, random),
      moves: 0,
      score: run.score + gained,
      solvedCount,
      over: false,
    },
    moved: true,
    solvedNow: true,
  }
}
