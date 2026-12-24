import { readSlot, writeSlot } from '../slot.ts'
import { FOES, MAX_BOMBS, MAX_DRONES, MAX_POWER, WEAPONS, type Run, type Weapon } from './game.ts'

const KEY = 'fag.nova'

const finite = (...values: unknown[]) => values.every(Number.isFinite)
const within = (value: number, low: number, high: number) => Number.isSafeInteger(value) && value >= low && value <= high

function valid(run: Run): boolean {
  if (!run || run.over || !WEAPONS.includes(run.weapon) || !within(run.lives, 1, 3) || !within(run.power, 1, MAX_POWER) || !within(run.drones, 0, MAX_DRONES) || !within(run.bombs, 0, MAX_BOMBS)) return false
  if (!within(run.stage, 1, 999) || !within(run.score, 0, Number.MAX_SAFE_INTEGER) || typeof run.shield !== 'boolean') return false
  if (!finite(run.x, run.y, run.chain, run.chainTime, run.safe, run.cool, run.nextId, run.time, run.spawn) || !run.groups || typeof run.groups !== 'object') return false
  return Array.isArray(run.bolts) && run.bolts.every(bolt => Boolean(bolt) && finite(bolt.x, bolt.y, bolt.vy))
    && Array.isArray(run.shots) && run.shots.every(shot => Boolean(shot) && finite(shot.x, shot.y, shot.vx, shot.vy))
    && Array.isArray(run.drops) && run.drops.every(drop => Boolean(drop) && finite(drop.x, drop.y, drop.age)
      && ['power', 'drone', 'shield', 'bomb', 'heart', ...WEAPONS].includes(drop.kind))
    && Array.isArray(run.foes) && run.foes.every(foe => Boolean(foe) && Object.hasOwn(FOES, foe.kind) && finite(foe.id, foe.x, foe.y, foe.hp, foe.max, foe.base, foe.age, foe.wait, foe.group))
}

export function loadNova(): { best: number; stage: number; saved: Run | null } {
  try {
    const data = JSON.parse(readSlot(KEY) ?? '{}') as { best?: number; stage?: number; saved?: Run | null }
    const count = (value: unknown) => Number.isSafeInteger(value) && (value as number) > 0 ? value as number : 0
    return { best: count(data.best), stage: count(data.stage), saved: data.saved && valid(Object.assign(data.saved, { weapon: data.saved.weapon ?? 'blaster' })) ? data.saved : null }
  } catch {
    return { best: 0, stage: 0, saved: null }
  }
}

export function saveNova(run: Run | null): { best: number; stage: number } {
  const before = loadNova()
  const best = Math.max(before.best, run?.score ?? 0)
  const stage = Math.max(before.stage, run && run.score > 0 ? run.stage : 0)
  const fresh = !run || run.over || (run.time === 0 && run.score === 0 && run.bombs === 2)
  writeSlot(KEY, JSON.stringify({ best, stage, saved: fresh || !valid(run) ? null : run }))
  return { best, stage }
}

export function clearNova(): void {
  saveNova(null)
}

/** Choices that outlast a run. Drag is how far the ship moves for each bit of finger travel. */
export const DRAGS = [{ name: 'Calm', gain: 1 }, { name: 'Normal', gain: 1.3 }, { name: 'Quick', gain: 1.7 }] as const
export interface Settings { weapon: Weapon; drag: number }

export function loadSettings(): Settings {
  try {
    const data = JSON.parse(localStorage.getItem(`${KEY}.settings`) ?? '{}') as Partial<Settings>
    return { weapon: WEAPONS.includes(data.weapon!) ? data.weapon! : 'blaster', drag: DRAGS[data.drag!] ? data.drag! : 1 }
  } catch {
    return { weapon: 'blaster', drag: 1 }
  }
}

export function saveSettings(settings: Settings): void {
  localStorage.setItem(`${KEY}.settings`, JSON.stringify(settings))
}
