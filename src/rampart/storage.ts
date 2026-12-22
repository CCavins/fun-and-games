import { readSlot, writeSlot } from '../slot.ts'
import { ENEMIES, TROOPS, UPGRADES, campHealth, startRun, type Run, type Unit } from './game.ts'

const KEY = 'fag.rampart'
const isNumber = Number.isFinite as (value: unknown) => value is number

function validUnit(unit: Unit | null | undefined, kinds: object): boolean {
  return Boolean(unit) && unit!.kind in kinds
    && [unit!.id, unit!.x, unit!.hp, unit!.max, unit!.wait, unit!.swing, unit!.hurt, unit!.stun].every(isNumber)
    && (unit!.facing === 1 || unit!.facing === -1)
}

/** Battles saved before the enemy camp had health get a fresh one. */
function upgrade(run: Run | null | undefined): Run | null | undefined {
  return run && run.camp === undefined ? { ...run, camp: campHealth(0), campMax: campHealth(0), razed: 0 } : run
}

function valid(run: Run | null | undefined): run is Run {
  if (!run || (run.phase !== 'battle' && run.phase !== 'pick')) return false
  if (![run.wave, run.nextId, run.kills, run.score, run.razed].every(Number.isSafeInteger) || run.wave < 1 || run.score < 0) return false
  if (![run.time, run.castle, run.castleMax, run.supplies, run.clock, run.rallied, run.camp, run.campMax].every(isNumber) || run.castle <= 0) return false
  if (!validUnit(run.hero, { hero: 1 }) || ![run.hero.down, run.hero.slam, run.hero.rally].every(isNumber)) return false
  if (![run.allies, run.foes, run.shots, run.outposts, run.queue, run.picks, run.offers].every(Array.isArray)) return false
  if (!run.allies.every(unit => validUnit(unit, TROOPS)) || !run.foes.every(unit => validUnit(unit, ENEMIES))) return false
  if (!run.shots.every(shot => shot && [shot.x, shot.to, shot.from, shot.target, shot.damage].every(isNumber))) return false
  if (run.outposts.length !== 3 || !run.outposts.every(post => post && isNumber(post.x) && isNumber(post.hold) && ['none', 'ally', 'enemy'].includes(post.owner))) return false
  if (!run.queue.every(item => item && item.kind in ENEMIES && isNumber(item.at))) return false
  if (run.phase === 'pick' && (!run.offers.length || !run.offers.every(id => id in UPGRADES))) return false
  const blank = startRun(() => 0)
  return Object.keys(blank.mods).every(key => isNumber(run.mods?.[key as keyof Run['mods']]))
    && Object.keys(blank.ready).every(key => isNumber(run.ready?.[key as keyof Run['ready']]))
}

export function loadRampart(): { best: number; wave: number; saved: Run | null } {
  try {
    const data = JSON.parse(readSlot(KEY) ?? '{}') as { best?: number; wave?: number; saved?: Run | null }
    const count = (value: unknown) => Number.isSafeInteger(value) && (value as number) > 0 ? value as number : 0
    const saved = upgrade(data.saved)
    return { best: count(data.best), wave: count(data.wave), saved: valid(saved) ? saved : null }
  } catch {
    return { best: 0, wave: 0, saved: null }
  }
}

export function saveRampart(run: Run | null): { best: number; wave: number } {
  const previous = loadRampart()
  const best = Math.max(previous.best, run?.score ?? 0)
  const wave = Math.max(previous.wave, run && run.score ? run.wave : 0)
  const saved = run && run.phase !== 'over' && run.time > 0.5 ? run : null
  writeSlot(KEY, JSON.stringify({ best, wave, saved }))
  return { best, wave }
}

export function clearRampart(): void {
  saveRampart(null)
}
