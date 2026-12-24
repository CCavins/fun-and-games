import { readSlot, writeSlot } from '../slot.ts'
import { DIFFICULTY_IDS, LEGACY_LEVELS, SIZE_IDS, SIZES, mineCount, type Cell, type DifficultyId, type Run, type SizeId } from './game.ts'

const KEY = 'fag.sweep'

const within = (value: unknown, low: number, high: number) => Number.isSafeInteger(value) && (value as number) >= low && (value as number) <= high
const sizeId = (value: unknown): value is SizeId => SIZE_IDS.includes(value as SizeId)
const difficultyId = (value: unknown): value is DifficultyId => DIFFICULTY_IDS.includes(value as DifficultyId)

function validCell(cell: Cell | null | undefined): cell is Cell {
  return Boolean(cell) && typeof cell!.mine === 'boolean' && typeof cell!.open === 'boolean' && typeof cell!.flag === 'boolean' && within(cell!.near, 0, 8)
}

/** Accept a current save, or an older one that only stored meadow, grove or thicket. */
function normalize(run: Run | null | undefined): Run | null {
  if (!run) return null
  const legacy = LEGACY_LEVELS[(run as Run & { level?: string }).level ?? '']
  const size = sizeId(run.size) ? run.size : legacy?.size
  const difficulty = difficultyId(run.difficulty) ? run.difficulty : legacy?.difficulty
  if (!size || !difficulty) return null
  return { ...run, size, difficulty, fair: run.fair === true, hinted: run.hinted === true }
}

function valid(run: Run | null | undefined): run is Run {
  const saved = normalize(run)
  if (!saved || saved.over) return false
  const spec = SIZES[saved.size]
  if (saved.cols !== spec.cols || saved.rows !== spec.rows || !within(saved.mines, 1, saved.cols * saved.rows - 9)) return false
  if (!(run as Run & { level?: string }).level && saved.mines !== mineCount(saved.size, saved.difficulty)) return false
  if (!within(saved.score, 0, Number.MAX_SAFE_INTEGER) || !within(saved.opened, 0, saved.cols * saved.rows) || !within(saved.flags, 0, saved.cols * saved.rows)) return false
  if (!Number.isFinite(saved.time) || saved.time < 0 || typeof saved.planted !== 'boolean' || typeof saved.won !== 'boolean' || saved.boom !== -1) return false
  if (!Array.isArray(saved.cells) || saved.cells.length !== saved.cols * saved.rows || !saved.cells.every(validCell)) return false
  const mines = saved.cells.filter(cell => cell.mine).length
  if (saved.planted ? mines !== saved.mines : mines !== 0) return false
  if (saved.cells.some(cell => cell.open && cell.mine)) return false
  if (saved.cells.filter(cell => cell.open).length !== saved.opened) return false
  return saved.cells.filter(cell => cell.flag).length === saved.flags
}

export interface Setup { size: SizeId; difficulty: DifficultyId }

function readSetup(data: { size?: unknown; difficulty?: unknown; level?: unknown }): Setup {
  const legacy = LEGACY_LEVELS[String(data.level ?? '')]
  return {
    size: sizeId(data.size) ? data.size : legacy?.size ?? 'small',
    difficulty: difficultyId(data.difficulty) ? data.difficulty : legacy?.difficulty ?? 'normal',
  }
}

export interface Saved {
  best: number
  wins: number
  size: SizeId
  difficulty: DifficultyId
  /** Boards that never need a guess. */
  fair: boolean
  /** Fastest win in seconds for each size and difficulty. */
  times: Record<string, number>
  saved: Run | null
}

export function loadSweep(): Saved {
  try {
    const data = JSON.parse(readSlot(KEY) ?? '{}') as { best?: number; wins?: number; size?: unknown; difficulty?: unknown; level?: unknown; fair?: unknown; times?: unknown; saved?: Run | null }
    const count = (value: unknown) => Number.isSafeInteger(value) && (value as number) > 0 ? value as number : 0
    const times = Object.fromEntries(Object.entries(data.times && typeof data.times === 'object' ? data.times : {})
      .filter(([, value]) => Number.isFinite(value) && (value as number) > 0)) as Record<string, number>
    const saved = valid(data.saved) ? normalize(data.saved) : null
    return { best: count(data.best), wins: count(data.wins), ...readSetup(data), fair: data.fair !== false, times, saved }
  } catch {
    return { best: 0, wins: 0, size: 'small', difficulty: 'normal', fair: true, times: {}, saved: null }
  }
}

function write(data: Saved): void {
  writeSlot(KEY, JSON.stringify(data))
}

export function saveSweep(run: Run | null, setup: Setup = run ? { size: run.size, difficulty: run.difficulty } : { size: 'small', difficulty: 'normal' }, won = false): { best: number; wins: number } {
  const before = loadSweep()
  const best = Math.max(before.best, run?.score ?? 0)
  const wins = before.wins + (won ? 1 : 0)
  const fresh = !run || run.over || (!run.planted && run.flags === 0)
  write({ ...before, best, wins, size: setup.size, difficulty: setup.difficulty, saved: fresh || !valid(run) ? null : run })
  return { best, wins }
}

export const timeKey = (setup: Setup) => `${setup.size}-${setup.difficulty}`

/** Keep the fastest unaided win. Returns true when this one is it. */
export function recordTime(run: Run): boolean {
  if (!run.won || run.hinted) return false
  const before = loadSweep()
  const key = timeKey(run)
  const time = Math.max(1, Math.round(run.time))
  if (before.times[key] !== undefined && before.times[key]! <= time) return false
  write({ ...before, times: { ...before.times, [key]: time } })
  return true
}

export function saveFair(fair: boolean): void {
  write({ ...loadSweep(), fair })
}

export function clearSweep(): void {
  write({ ...loadSweep(), saved: null })
}
