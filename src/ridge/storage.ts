import { readSlot, writeSlot } from '../slot.ts'
import { MAX_PART, PARTS, STOCK, TRUCKS, emptyGarage, truckOf, type Garage, type Rig } from './garage.ts'
import { KINDS, meters, sectionCount, type Run } from './game.ts'

const KEY = 'fag.ridge'
const count = (value: number) => Number.isSafeInteger(value) && value > 0 ? value : 0

function valid(run: Run): boolean {
  return run && run.over === false && typeof run.grounded === 'boolean' && typeof run.ramped === 'boolean'
    && Number.isSafeInteger(run.seed) && Number.isFinite(run.x) && run.x >= 0 && run.x < 1e7
    && run.section === sectionCount(run.x)
    && [run.y, run.vy, run.angle, run.spun, run.speed, run.boost, run.safe, run.fuel].every(Number.isFinite)
    && run.speed > 0 && run.speed <= 400 && run.fuel > 0 && run.fuel <= 100
    && count(run.lives) > 0 && run.lives <= truckOf(run.rig).hearts
    && [run.score, run.flips, run.streak, run.smashed, run.coins, run.stars, run.doubles, run.rocks].every(n => count(n) === n)
    && Array.isArray(run.props) && run.props.length <= 50
    && run.props.every(prop => prop && Number.isFinite(prop.x) && Number.isFinite(prop.height)
      && KINDS.includes(prop.kind))
}

const level = (value: unknown) => Number.isSafeInteger(value) ? Math.min(MAX_PART, Math.max(0, value as number)) : 0

function readRig(rig: Partial<Rig> | undefined): Rig {
  const truck = TRUCKS.find(item => item.id === rig?.truck)?.id ?? STOCK.truck
  return { truck, ...Object.fromEntries(PARTS.map(part => [part.id, level(rig?.[part.id])])) } as Rig
}

/** Drives saved before there was a garage were in the first truck with nothing fitted. */
function upgrade(run: Run | null | undefined): Run | null {
  return run ? { ...run, rig: readRig(run.rig), coins: run.coins ?? 0, stars: run.stars ?? 0, doubles: run.doubles ?? 0, rocks: run.rocks ?? 0 } : null
}

interface Data { best?: number; distance?: number; saved?: Run | null; garage?: Partial<Garage> }
const read = (): Data => {
  try {
    return JSON.parse(readSlot(KEY) ?? '{}') as Data ?? {}
  } catch {
    return {}
  }
}

export function loadRidge(): { best: number; distance: number; saved: Run | null } {
  const data = read()
  const saved = upgrade(data.saved)
  return { best: count(data.best!), distance: count(data.distance!), saved: saved && valid(saved) ? saved : null }
}

export function loadGarage(): Garage {
  const data = read().garage
  if (!data) return emptyGarage()
  const owned = TRUCKS.map(truck => truck.id).filter(id => id === 'bolt' || data.owned?.includes(id))
  const rig = readRig(data.rig)
  if (!owned.includes(rig.truck)) rig.truck = 'bolt'
  const goals = Object.fromEntries(Object.entries(data.goals ?? {}).filter(([, tier]) => count(tier) === tier))
  return { coins: count(data.coins!), owned, rig, goals }
}

export function saveGarage(garage: Garage): void {
  writeSlot(KEY, JSON.stringify({ ...read(), garage }))
}

export function saveRidge(run: Run | null) {
  const before = loadRidge()
  const best = Math.max(before.best, run?.score ?? 0)
  const distance = Math.max(before.distance, run ? meters(run) : 0)
  const saved = run && run.score && valid(run) ? run : null
  writeSlot(KEY, JSON.stringify({ best, distance, saved, garage: read().garage }))
  return best
}

export function clearRidge() {
  saveRidge(null)
}
