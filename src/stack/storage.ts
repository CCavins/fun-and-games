import { startRun, type Run, type Slab } from './game.ts'
import { readSlot, writeSlot } from '../slot.ts'

const KEY = 'fag.stack'

function validSlab(slab: Slab): boolean {
  return [slab.x, slab.w].every(Number.isFinite) && slab.w >= 10 && slab.x >= -1 && slab.x + slab.w <= 361
    && Number.isInteger(slab.tone) && slab.tone >= 0
}

function valid(run: Run | null | undefined): run is Run {
  if (!run || run.over) return false
  if (!Array.isArray(run.slabs) || run.slabs.length < 1 || !run.slabs.every(validSlab)) return false
  if (![run.moverX, run.moverW].every(Number.isFinite) || run.moverW < 10) return false
  if (run.dir !== 1 && run.dir !== -1) return false
  if (!Number.isSafeInteger(run.score) || run.score < 0) return false
  if (!['plain', 'dash', 'pulse'].includes(run.kind) || !Number.isFinite(run.time)) return false
  return Number.isSafeInteger(run.combo) && run.combo >= 0
}

export function loadStack(): { best: number; height: number; saved: Run | null } {
  try {
    const data = JSON.parse(readSlot(KEY) ?? '{}') as { best?: number; height?: number; saved?: Run | null }
    const best = Number.isSafeInteger(data.best) && (data.best ?? 0) > 0 ? data.best! : 0
    const height = Number.isSafeInteger(data.height) && (data.height ?? 0) > 0 ? data.height! : 0
    // Saves from before special blocks only had plain ones.
    const saved = data.saved ? { ...data.saved, kind: data.saved.kind ?? 'plain', time: data.saved.time ?? 0 } : null
    return { best, height, saved: valid(saved) ? saved : null }
  } catch {
    return { best: 0, height: 0, saved: null }
  }
}

export function saveStack(run: Run | null): { best: number; height: number } {
  const prev = loadStack()
  const stacked = run ? Math.max(0, run.slabs.length - 1) : 0
  const best = Math.max(prev.best, run?.score ?? 0)
  const height = Math.max(prev.height, stacked)
  const fresh = !run || run.over || (run.score === 0 && run.slabs.length === 1)
  writeSlot(KEY, JSON.stringify({ best, height, saved: fresh || !valid(run) ? null : run }))
  return { best, height }
}

export function clearStack(): void {
  saveStack(startRun())
}
