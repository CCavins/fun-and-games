import { PADS, type Run } from './game.ts'
import { readSlot, writeSlot } from '../slot.ts'

const KEY = 'fag.echo'

function valid(run: Run | null | undefined): run is Run {
  if (!run || run.over) return false
  if (!Array.isArray(run.sequence) || run.sequence.length < 1) return false
  if (!run.sequence.every(pad => Number.isInteger(pad) && pad >= 0 && pad < PADS)) return false
  if (!Number.isSafeInteger(run.step) || run.step < 0 || run.step >= run.sequence.length) return false
  if (!Number.isSafeInteger(run.lives) || run.lives < 1 || run.lives > 3) return false
  if (!Number.isSafeInteger(run.score) || run.score < 0) return false
  return Number.isSafeInteger(run.round) && run.round === run.sequence.length
}

export function loadEcho(): { best: number; round: number; saved: Run | null } {
  try {
    const data = JSON.parse(readSlot(KEY) ?? '{}') as { best?: number; round?: number; saved?: Run | null }
    const best = Number.isSafeInteger(data.best) && (data.best ?? 0) > 0 ? data.best! : 0
    const round = Number.isSafeInteger(data.round) && (data.round ?? 0) > 0 ? data.round! : 0
    if (!valid(data.saved)) return { best, round, saved: null }
    return { best, round, saved: { ...data.saved, step: 0, replay: data.saved.replay !== false } }
  } catch {
    return { best: 0, round: 0, saved: null }
  }
}

export function saveEcho(run: Run | null): { best: number; round: number } {
  const prev = loadEcho()
  const best = Math.max(prev.best, run?.score ?? 0)
  const round = Math.max(prev.round, run?.round ?? 0)
  const fresh = !run || run.over || (run.score === 0 && run.round === 1 && run.lives === 3)
  const saved = !fresh && run && valid({ ...run, step: 0, over: false }) ? { ...run, step: 0, over: false } : null
  writeSlot(KEY, JSON.stringify({ best, round, saved }))
  return { best, round }
}

export function clearEcho(): void {
  saveEcho(null)
}
