import { readSlot, writeSlot } from '../slot.ts'
import { COLS, KINDS, PREVIEW, ROWS, SPARE, fits, startRun, type Kind, type Run } from './game.ts'

const KEY = 'fag.gems'

const kind = (value: unknown): value is Kind => KINDS.includes(value as Kind)
const within = (value: unknown, low: number, high: number) => Number.isSafeInteger(value) && (value as number) >= low && (value as number) <= high
const finite = (...values: unknown[]) => values.every(Number.isFinite)

function valid(run: Run | null | undefined): run is Run {
  if (!run || run.over || !within(run.score, 0, Number.MAX_SAFE_INTEGER) || !within(run.lines, 0, 1e6) || !within(run.level, 1, 999)) return false
  if (!within(run.combo, -1, 999) || !within(run.resets, 0, 99) || !within(run.lowest, -4, ROWS + SPARE) || !within(run.pieces, 0, 1e7)) return false
  if (!finite(run.fall, run.lock) || ![run.b2b, run.held, run.spun].every(flag => typeof flag === 'boolean')) return false
  if (run.hold !== null && !kind(run.hold)) return false
  if (!Array.isArray(run.queue) || run.queue.length < PREVIEW || !run.queue.every(kind)) return false
  if (!Array.isArray(run.board) || run.board.length !== ROWS + SPARE) return false
  if (!run.board.every(row => Array.isArray(row) && row.length === COLS && row.every(cell => cell === '' || kind(cell)))) return false
  const piece = run.piece
  if (!piece || !kind(piece.kind) || !within(piece.rot, 0, 3) || !within(piece.x, -2, COLS) || !within(piece.y, -2, ROWS + SPARE)) return false
  return fits(run.board, piece)
}

export function loadGems(): { best: number; lines: number; saved: Run | null } {
  try {
    const data = JSON.parse(readSlot(KEY) ?? '{}') as { best?: number; lines?: number; saved?: Run | null }
    const count = (value: unknown) => Number.isSafeInteger(value) && (value as number) > 0 ? value as number : 0
    return { best: count(data.best), lines: count(data.lines), saved: valid(data.saved) ? data.saved : null }
  } catch {
    return { best: 0, lines: 0, saved: null }
  }
}

export function saveGems(run: Run | null): { best: number; lines: number } {
  const before = loadGems()
  const best = Math.max(before.best, run?.score ?? 0)
  const lines = Math.max(before.lines, run?.lines ?? 0)
  const fresh = !run || run.over || run.pieces === 0
  writeSlot(KEY, JSON.stringify({ best, lines, saved: fresh || !valid(run) ? null : run }))
  return { best, lines }
}

export function clearGems(): void {
  saveGems(startRun())
}
