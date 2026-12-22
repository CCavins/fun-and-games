import { readSlot, writeSlot } from '../slot.ts'
import { FINAL, FOES, NAMES, PAIRS, startRun, type Run } from './game.ts'

const KEY = 'fag.swarm'
const isNumber = Number.isFinite as (value: unknown) => value is number

function valid(run: Run | null | undefined): run is Run {
  if (!run || run.over !== false) return false
  const blank = startRun()
  for (const key of Object.keys(blank) as (keyof Run)[]) if (isNumber(blank[key]) && !isNumber(run[key])) return false
  if (run.hp <= 0 || run.level < 1 || run.score < 0 || !Number.isSafeInteger(run.score)) return false
  if (![run.foes, run.shots, run.spits, run.orbs, run.patches, run.offers, run.evolved].every(Array.isArray)) return false
  if (!run.foes.every(foe => foe && foe.kind in FOES && [foe.x, foe.y, foe.hp, foe.max, foe.wait].every(isNumber))) return false
  if (!run.orbs.every(orb => orb && [orb.x, orb.y, orb.value].every(isNumber))) return false
  if (!run.evolved.every(id => id in FINAL)) return false
  if (!run.offers.every(id => id === 'rest' || id.replace('+', '') in NAMES)) return false
  if (run.owed > 0 !== run.offers.length > 0) return false
  return [run.powers, run.charms].every(set => set && Object.entries(set).every(([id, level]) => id in NAMES && isNumber(level)))
    && Object.keys(PAIRS).every(id => isNumber(run.ready?.[id as keyof Run['ready']]))
}

export function loadSwarm(): { best: number; time: number; saved: Run | null } {
  try {
    const data = JSON.parse(readSlot(KEY) ?? '{}') as { best?: number; time?: number; saved?: Run | null }
    const count = (value: unknown) => Number.isSafeInteger(value) && (value as number) > 0 ? value as number : 0
    return { best: count(data.best), time: count(data.time), saved: valid(data.saved) ? data.saved : null }
  } catch {
    return { best: 0, time: 0, saved: null }
  }
}

export function saveSwarm(run: Run | null): { best: number; time: number } {
  const previous = loadSwarm()
  const best = Math.max(previous.best, run?.score ?? 0)
  const time = Math.max(previous.time, Math.floor(run?.time ?? 0))
  writeSlot(KEY, JSON.stringify({ best, time, saved: run && !run.over && run.time > 0.5 ? run : null }))
  return { best, time }
}

export function clearSwarm(): void {
  saveSwarm(null)
}
