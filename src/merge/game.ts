import { random as roll } from '../slot.ts'

export type Dir = 'left' | 'right' | 'up' | 'down'

export interface Tile {
  id: number
  value: number
}

export interface Board {
  cells: (Tile | null)[]
  score: number
  moves: number
  over: boolean
  crowned: boolean
  nextId: number
}

export interface Shift {
  id: number
  from: number
  to: number
}

const FRUITS = ['Cherry', 'Strawberry', 'Blueberry', 'Peach', 'Apple', 'Pear', 'Orange', 'Lemon', 'Melon', 'Pineapple', 'Starfruit']

export function fruitName(value: number): string {
  if (value < 2) return 'Empty'
  const tier = Math.round(Math.log2(value)) - 1
  return FRUITS[tier] ?? `Golden ${FRUITS[FRUITS.length - 1]}`
}

export function highest(board: Board): number {
  return board.cells.reduce((best, tile) => Math.max(best, tile?.value ?? 0), 0)
}

export function startBoard(random: () => number = roll): Board {
  const empty: Board = {
    cells: Array.from({ length: 16 }, () => null),
    score: 0,
    moves: 0,
    over: false,
    crowned: false,
    nextId: 1,
  }
  return spawn(spawn(empty, random), random)
}

export function spawn(board: Board, random: () => number = roll): Board {
  const empty = board.cells.flatMap((tile, index) => tile ? [] : [index])
  if (!empty.length) return board
  const at = empty[Math.min(empty.length - 1, Math.floor(random() * empty.length))]
  const cells = board.cells.slice()
  cells[at] = { id: board.nextId, value: random() < 0.9 ? 2 : 4 }
  return { ...board, cells, nextId: board.nextId + 1 }
}

function line(dir: Dir, index: number): number[] {
  return [0, 1, 2, 3].map(step => {
    if (dir === 'left') return index * 4 + step
    if (dir === 'right') return index * 4 + (3 - step)
    if (dir === 'up') return step * 4 + index
    return (3 - step) * 4 + index
  })
}

export function canMove(board: Board): boolean {
  if (board.cells.some(tile => !tile)) return true
  for (let row = 0; row < 4; row++) {
    for (let col = 0; col < 4; col++) {
      const value = board.cells[row * 4 + col]!.value
      if (col < 3 && board.cells[row * 4 + col + 1]!.value === value) return true
      if (row < 3 && board.cells[(row + 1) * 4 + col]!.value === value) return true
    }
  }
  return false
}

export function slide(board: Board, dir: Dir): { board: Board; moved: boolean; gained: number; shifts: Shift[]; pops: number[] } {
  const cells: (Tile | null)[] = Array.from({ length: 16 }, () => null)
  const shifts: Shift[] = []
  const pops: number[] = []
  let gained = 0
  let nextId = board.nextId

  for (let index = 0; index < 4; index++) {
    const spots = line(dir, index)
    const tiles = spots.flatMap(spot => board.cells[spot] ? [board.cells[spot]!] : [])
    let write = 0
    for (let i = 0; i < tiles.length; i++) {
      const tile = tiles[i]
      const pair = tiles[i + 1]
      const to = spots[write]
      if (pair && pair.value === tile.value) {
        const value = tile.value * 2
        cells[to] = { id: nextId++, value }
        shifts.push({ id: tile.id, from: board.cells.indexOf(tile), to })
        shifts.push({ id: pair.id, from: board.cells.indexOf(pair), to })
        pops.push(to)
        gained += value
        i++
      } else {
        cells[to] = tile
        shifts.push({ id: tile.id, from: board.cells.indexOf(tile), to })
      }
      write++
    }
  }

  const moved = cells.some((tile, index) => (tile?.value ?? 0) !== (board.cells[index]?.value ?? 0))
  return {
    board: { ...board, cells, nextId, score: board.score + gained, moves: board.moves + (moved ? 1 : 0) },
    moved,
    gained,
    shifts,
    pops,
  }
}

export function applyMove(board: Board, dir: Dir, random: () => number = roll) {
  if (board.over) return { board, moved: false, gained: 0, shifts: [] as Shift[], pops: [] as number[] }
  const result = slide(board, dir)
  if (!result.moved) return result
  const next = spawn(result.board, random)
  const crowned = next.crowned || highest(next) >= 2048
  return { ...result, board: { ...next, crowned, over: !canMove(next) } }
}

export function fromValues(values: number[], score = 0, moves = 1): Board {
  let nextId = 1
  const cells = values.map(value => value ? { id: nextId++, value } : null)
  const board: Board = { cells, score, moves, over: false, crowned: false, nextId }
  return { ...board, over: !canMove(board) }
}
