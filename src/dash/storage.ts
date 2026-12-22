import { LANES, type Rock, type Run } from './game.ts'
import { readSlot, writeSlot } from '../slot.ts'

const KEY = 'fag.dash'

function validRock(rock: Rock): boolean {
  return Number.isInteger(rock.lane) && rock.lane >= 0 && rock.lane < LANES && Number.isFinite(rock.y)
}

function valid(run: Run | null | undefined): run is Run {
  if (!run || run.over) return false
  if (!Number.isInteger(run.lane) || run.lane < 0 || run.lane >= LANES) return false
  if (!Array.isArray(run.rocks) || !run.rocks.every(validRock)) return false
  if (!Number.isSafeInteger(run.score) || run.score < 0) return false
  if (!Number.isSafeInteger(run.lives) || run.lives < 1 || run.lives > 3) return false
  return Number.isFinite(run.distance) && Number.isFinite(run.spawn)
}

export function loadDash(): { best: number; saved: Run | null } {
  try {
    const data = JSON.parse(readSlot(KEY) ?? '{}') as { best?: number; saved?: Run | null }
    const best = Number.isSafeInteger(data.best) && (data.best ?? 0) > 0 ? data.best! : 0
    return { best, saved: valid(data.saved) ? data.saved : null }
  } catch {
    return { best: 0, saved: null }
  }
}

export function saveDash(run: Run | null): { best: number } {
  const prev = loadDash()
  const best = Math.max(prev.best, run?.score ?? 0)
  const fresh = !run || run.over || (run.score === 0 && run.lives === 3 && run.distance < 8)
  writeSlot(KEY, JSON.stringify({ best, saved: fresh || !valid(run) ? null : run }))
  return { best }
}

export function clearDash(): void {
  saveDash(null)
}
