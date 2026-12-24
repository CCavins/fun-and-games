import { readSlot, writeSlot } from '../slot.ts'
import { restore, type Run } from './game.ts'
import { TABLES, type TableId } from './tables.ts'

const KEY = 'fag.pinball'

export interface Pinball { best: number; tables: Record<TableId, number>; saved: Run | null }

const count = (value: unknown) => Number.isSafeInteger(value) && (value as number) > 0 ? value as number : 0

function valid(run: Run): boolean {
  if (!run || run.over || !TABLES.some(table => table.id === run.table)) return false
  if (![run.score, run.locked, run.mission, run.progress, run.stage, run.extra, run.nextId].every(value => Number.isSafeInteger(value) && value >= 0)) return false
  if (!(run.ball >= 1 && run.ball <= 3 && run.mult >= 1 && run.mult <= 5) || !Number.isFinite(run.time) || !Number.isFinite(run.ghost) || !Number.isFinite(run.wheel)) return false
  return Array.isArray(run.lanes) && run.lanes.length === 3 && Array.isArray(run.down) && run.down.length === 2
    && Array.isArray(run.reset) && run.reset.length === 2 && Boolean(run.tally) && [run.tally.bumpers, run.tally.ramps, run.tally.targets].every(Number.isFinite)
}

export function loadPinball(): Pinball {
  const none = { orbit: 0, manor: 0, temple: 0 }
  try {
    const data = JSON.parse(readSlot(KEY) ?? '{}') as Partial<Pinball>
    const tables = Object.fromEntries(TABLES.map(table => [table.id, count(data.tables?.[table.id])])) as Pinball['tables']
    return { best: count(data.best), tables, saved: data.saved && valid(data.saved) ? restore(data.saved) : null }
  } catch {
    return { best: 0, tables: none, saved: null }
  }
}

export function savePinball(run: Run | null): Pinball {
  const before = loadPinball()
  const best = Math.max(before.best, run?.score ?? 0)
  const tables = { ...before.tables }
  if (run) tables[run.table] = Math.max(tables[run.table], run.score)
  // A game that hasn't scored yet isn't worth coming back to.
  const saved = run && !run.over && run.score > 0 ? run : null
  writeSlot(KEY, JSON.stringify({ best, tables, saved }))
  return { best, tables, saved }
}

export function clearPinball(): void {
  savePinball(null)
}
