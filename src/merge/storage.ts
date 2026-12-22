import { canMove, fromValues, highest, type Board } from './game.ts'
import { readSlot, writeSlot } from '../slot.ts'

const KEY = 'fag.merge'

interface Saved {
  cells: number[]
  score: number
  moves: number
  crowned: boolean
}

function valid(saved: Saved | null | undefined): saved is Saved {
  if (!saved || !Array.isArray(saved.cells) || saved.cells.length !== 16) return false
  if (!saved.cells.every(value => value === 0 || (Number.isInteger(value) && value >= 2 && value <= 1 << 20 && (value & (value - 1)) === 0))) return false
  if (!Number.isSafeInteger(saved.score) || saved.score < 0) return false
  if (!Number.isSafeInteger(saved.moves) || saved.moves < 1) return false
  return typeof saved.crowned === 'boolean'
}

export function loadMerge(): { best: number; tile: number; saved: Board | null } {
  try {
    const data = JSON.parse(readSlot(KEY) ?? '{}') as { best?: number; tile?: number; saved?: Saved | null }
    const best = Number.isSafeInteger(data.best) && (data.best ?? 0) > 0 ? data.best! : 0
    const tile = Number.isSafeInteger(data.tile) && (data.tile ?? 0) > 0 ? data.tile! : 0
    if (!valid(data.saved)) return { best, tile, saved: null }
    const board = fromValues(data.saved.cells, data.saved.score, data.saved.moves)
    board.crowned = data.saved.crowned || highest(board) >= 2048
    return { best, tile, saved: canMove(board) ? board : null }
  } catch {
    return { best: 0, tile: 0, saved: null }
  }
}

export function saveMerge(board: Board | null): { best: number; tile: number } {
  const prev = loadMerge()
  const best = Math.max(prev.best, board?.score ?? 0)
  const tile = Math.max(prev.tile, board ? highest(board) : 0)
  const keep = board && board.moves > 0 && !board.over && canMove(board)
  const saved = keep ? {
    cells: board.cells.map(cell => cell?.value ?? 0),
    score: board.score,
    moves: board.moves,
    crowned: board.crowned,
  } : null
  writeSlot(KEY, JSON.stringify({ best, tile, saved }))
  return { best, tile }
}
