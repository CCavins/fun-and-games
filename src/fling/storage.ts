import { readSlot, writeSlot } from '../slot.ts'
import {
  EXTRAS, MAX_LEVEL, MAX_STOCK, NO_LEVELS, NO_STOCK, SKINS, TRAILS, UPGRADES,
  type Extra, type Item, type Levels, type Skin, type Stock, type Trail,
} from './game.ts'

const KEY = 'fag.fling'

export interface Camp {
  best: number
  coins: number
  levels: Levels
  flights: number
  stock: Stock
  /** The one power-up going on the next launch. */
  armed: Extra | null
  skins: Skin[]
  skin: Skin
  trails: Trail[]
  trail: Trail | null
}

const known = <T extends string>(list: readonly { id: T }[], saved: unknown): T[] =>
  list.map(item => item.id).filter(id => Array.isArray(saved) && saved.includes(id))

const count = (value: unknown) => Number.isSafeInteger(value) && (value as number) > 0 ? value as number : 0

const fresh = (): Camp => ({
  best: 0, coins: 0, levels: { ...NO_LEVELS }, flights: 0, stock: { ...NO_STOCK }, armed: null,
  skins: ['penguin'], skin: 'penguin', trails: [], trail: null,
})

export function loadCamp(): Camp {
  try {
    const data = JSON.parse(readSlot(KEY) ?? '{}') as Partial<Camp> & { packed?: unknown }
    const camp = fresh()
    for (const { id } of UPGRADES) camp.levels[id] = Math.min(MAX_LEVEL, count(data.levels?.[id]))
    if (data.stock) for (const id of Object.keys(NO_STOCK) as Item[]) camp.stock[id] = Math.min(MAX_STOCK, count(data.stock[id]))
    // Extras used to be packed one by one. Any still waiting go into stock.
    else for (const id of known(EXTRAS, data.packed)) camp.stock[id] = 1
    camp.armed = EXTRAS.find(item => item.id === data.armed && camp.stock[item.id])?.id ?? null
    camp.skins = SKINS.map(item => item.id).filter(id => id === 'penguin' || known(SKINS, data.skins).includes(id))
    camp.skin = camp.skins.find(id => id === data.skin) ?? 'penguin'
    camp.trails = known(TRAILS, data.trails)
    camp.trail = camp.trails.find(id => id === data.trail) ?? null
    return { ...camp, best: count(data.best), coins: count(data.coins), flights: count(data.flights) }
  } catch {
    return fresh()
  }
}

export function saveCamp(camp: Camp): void {
  writeSlot(KEY, JSON.stringify(camp))
}

/** A reset keeps the record and everything collected, but starts the workshop again. */
export function clearCamp(): void {
  const { best, skins, skin, trails, trail } = loadCamp()
  saveCamp({ ...fresh(), best, skins, skin, trails, trail })
}
