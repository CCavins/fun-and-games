import { readSlot, writeSlot } from '../slot.ts'
import { EXTRAS, MAX_LEVEL, NO_LEVELS, TRAILS, UPGRADES, type Extra, type Levels, type Trail } from './game.ts'

const KEY = 'fag.fling'

export interface Camp {
  best: number
  coins: number
  levels: Levels
  flights: number
  /** Extras bought and waiting for the next launch. */
  packed: Extra[]
  trails: Trail[]
  trail: Trail | null
}

const known = <T extends string>(list: readonly { id: T }[], saved: unknown): T[] =>
  list.map(item => item.id).filter(id => Array.isArray(saved) && saved.includes(id))

const count = (value: unknown) => Number.isSafeInteger(value) && (value as number) > 0 ? value as number : 0

export function loadCamp(): Camp {
  try {
    const data = JSON.parse(readSlot(KEY) ?? '{}') as Partial<Camp>
    const levels = { ...NO_LEVELS }
    for (const { id } of UPGRADES) levels[id] = Math.min(MAX_LEVEL, count(data.levels?.[id]))
    const trails = known(TRAILS, data.trails)
    return {
      best: count(data.best), coins: count(data.coins), levels, flights: count(data.flights),
      packed: known(EXTRAS, data.packed), trails, trail: trails.find(id => id === data.trail) ?? null,
    }
  } catch {
    return { best: 0, coins: 0, levels: { ...NO_LEVELS }, flights: 0, packed: [], trails: [], trail: null }
  }
}

export function saveCamp(camp: Camp): void {
  writeSlot(KEY, JSON.stringify(camp))
}

/** A reset keeps the record but starts the workshop again. */
export function clearCamp(): void {
  const { best } = loadCamp()
  saveCamp({ best, coins: 0, levels: { ...NO_LEVELS }, flights: 0, packed: [], trails: [], trail: null })
}
