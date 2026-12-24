import { readSlot, writeSlot } from '../slot.ts'
import { MAX_LEVEL, NO_LEVELS, UPGRADES, type Levels } from './game.ts'

const KEY = 'fag.fling'

export interface Camp { best: number; coins: number; levels: Levels; flights: number }

const count = (value: unknown) => Number.isSafeInteger(value) && (value as number) > 0 ? value as number : 0

export function loadCamp(): Camp {
  try {
    const data = JSON.parse(readSlot(KEY) ?? '{}') as Partial<Camp>
    const levels = { ...NO_LEVELS }
    for (const { id } of UPGRADES) levels[id] = Math.min(MAX_LEVEL, count(data.levels?.[id]))
    return { best: count(data.best), coins: count(data.coins), levels, flights: count(data.flights) }
  } catch {
    return { best: 0, coins: 0, levels: { ...NO_LEVELS }, flights: 0 }
  }
}

export function saveCamp(camp: Camp): void {
  writeSlot(KEY, JSON.stringify(camp))
}

/** A reset keeps the record but starts the workshop again. */
export function clearCamp(): void {
  const { best } = loadCamp()
  saveCamp({ best, coins: 0, levels: { ...NO_LEVELS }, flights: 0 })
}
