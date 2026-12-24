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

/** The levels a run can begin on. */
export const STARTS = [1, 3, 5, 7, 10]
export const FEELS = ['Low', 'Medium', 'High'] as const
export type Feel = typeof FEELS[number]

export interface Settings {
  start: number
  /** How far a finger travels to move a piece. */
  feel: Feel
  /** Show every button, for players who would rather not swipe. */
  all: boolean
}

interface Data { best: number; lines: number; settings: Settings; saved: Run | null }

export function loadGems(): Data {
  try {
    const data = JSON.parse(readSlot(KEY) ?? '{}') as { best?: number; lines?: number; settings?: Partial<Settings>; saved?: Run | null }
    const count = (value: unknown) => Number.isSafeInteger(value) && (value as number) > 0 ? value as number : 0
    const settings: Settings = {
      start: STARTS.includes(data.settings?.start as number) ? data.settings!.start! : 1,
      feel: FEELS.includes(data.settings?.feel as Feel) ? data.settings!.feel! : 'Medium',
      all: data.settings?.all === true,
    }
    const saved = valid(data.saved) ? { ...data.saved, start: STARTS.includes(data.saved.start) ? data.saved.start : 1 } : null
    return { best: count(data.best), lines: count(data.lines), settings, saved }
  } catch {
    return { best: 0, lines: 0, settings: { start: 1, feel: 'Medium', all: false }, saved: null }
  }
}

export function saveGems(run: Run | null): { best: number; lines: number } {
  const before = loadGems()
  const best = Math.max(before.best, run?.score ?? 0)
  const lines = Math.max(before.lines, run?.lines ?? 0)
  const fresh = !run || run.over || run.pieces === 0
  writeSlot(KEY, JSON.stringify({ best, lines, settings: before.settings, saved: fresh || !valid(run) ? null : run }))
  return { best, lines }
}

export function saveSettings(settings: Settings): void {
  writeSlot(KEY, JSON.stringify({ ...loadGems(), settings }))
}

export function clearGems(): void {
  saveGems(startRun())
}
