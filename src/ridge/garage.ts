/** Trucks, upgrades and goals: what a player earns across drives. */

export type TruckId = 'bolt' | 'ember' | 'bug' | 'bus' | 'ice' | 'rod' | 'fire' | 'moon' | 'dino'
export type PartId = 'engine' | 'tank' | 'shocks' | 'nitro'

export interface Truck {
  id: TruckId
  name: string
  perk: string
  cost: number
  /** Added to cruising speed. */
  speed: number
  /** Multiplies fuel use. */
  drain: number
  /** Multiplies flipping speed and jump height. */
  spin: number
  hop: number
  hearts: number
}

export const TRUCKS: Truck[] = [
  { id: 'bolt', name: 'Bolt', perk: 'A trusty all-rounder.', cost: 0, speed: 0, drain: 1, spin: 1, hop: 1, hearts: 3 },
  { id: 'ember', name: 'Ember', perk: 'Faster, so it flies farther.', cost: 250, speed: 22, drain: 1.04, spin: 1, hop: 1, hearts: 3 },
  { id: 'bug', name: 'Bug', perk: 'Light: flips and hops quicker.', cost: 600, speed: 8, drain: 0.95, spin: 1.2, hop: 1.1, hearts: 3 },
  { id: 'bus', name: 'Big Yellow', perk: 'Tough: an extra heart.', cost: 1100, speed: -8, drain: 0.92, spin: 0.92, hop: 1, hearts: 4 },
  { id: 'ice', name: 'Scoops', perk: 'Sips fuel, so it goes and goes.', cost: 4000, speed: 6, drain: 0.84, spin: 1, hop: 1, hearts: 3 },
  { id: 'rod', name: 'Hot Rod', perk: 'The fastest of them all.', cost: 8000, speed: 34, drain: 1.05, spin: 1.05, hop: 1, hearts: 3 },
  { id: 'fire', name: 'Engine 9', perk: 'Built tough: two extra hearts.', cost: 14000, speed: 4, drain: 0.94, spin: 1, hop: 1, hearts: 5 },
  { id: 'moon', name: 'Moon Rover', perk: 'Leaps high and flips fast.', cost: 22000, speed: 16, drain: 0.92, spin: 1.2, hop: 1.35, hearts: 3 },
  { id: 'dino', name: 'Rex', perk: 'Fast, tough and always hungry for flips.', cost: 40000, speed: 26, drain: 0.9, spin: 1.15, hop: 1.15, hearts: 4 },
]

export const PARTS: { id: PartId; name: string; what: string }[] = [
  { id: 'engine', name: 'Engine', what: 'More speed' },
  { id: 'tank', name: 'Fuel tank', what: 'Fuel lasts longer' },
  { id: 'shocks', name: 'Shocks', what: 'Softer landings' },
  { id: 'nitro', name: 'Nitro', what: 'Stronger boost' },
]
export const PART_COSTS = [50, 100, 180, 300, 450]
export const MAX_PART = PART_COSTS.length

/** Power-ups for one whole drive. They stack up in stock, but only one can be packed at a time. */
export type Pack = 'heart' | 'fuel' | 'nitro'
export type Item = Pack | 'rescue'
export type Stock = Record<Item, number>
export const PACKS: readonly { id: Pack; name: string; what: string; cost: number }[] = [
  { id: 'heart', name: 'Spare heart', what: 'One more heart', cost: 1800 },
  { id: 'fuel', name: 'Long-range fuel', what: 'Fuel lasts far longer', cost: 2200 },
  { id: 'nitro', name: 'Super nitro', what: 'Every boost lasts twice as long', cost: 2600 },
]
/** Called in mid-drive, as many times as the player has. */
export const RESCUE = { id: 'rescue', name: 'Rescue drop', what: 'Tap mid-drive: full tank and a heart back', cost: 5500 } as const
export const NO_STOCK: Stock = { heart: 0, fuel: 0, nitro: 0, rescue: 0 }
export const MAX_STOCK = 99

/** What a truck is carrying on a drive. */
export interface Rig { truck: TruckId; engine: number; tank: number; shocks: number; nitro: number }
export const STOCK: Rig = { truck: 'bolt', engine: 0, tank: 0, shocks: 0, nitro: 0 }
export const truckOf = (rig: Rig) => TRUCKS.find(truck => truck.id === rig.truck) ?? TRUCKS[0]!

export interface Garage {
  coins: number
  owned: TruckId[]
  rig: Rig
  /** How many times each goal has been beaten. */
  goals: Record<string, number>
  stock: Stock
  /** The power-up going on the next drive. */
  armed: Pack | null
}

export const emptyGarage = (): Garage => ({ coins: 0, owned: ['bolt'], rig: { ...STOCK }, goals: {}, stock: { ...NO_STOCK }, armed: null })

export function buyTruck(garage: Garage, id: TruckId): boolean {
  const truck = TRUCKS.find(item => item.id === id)
  if (!truck) return false
  if (!garage.owned.includes(id)) {
    if (garage.coins < truck.cost) return false
    garage.coins -= truck.cost
    garage.owned.push(id)
  }
  garage.rig.truck = id
  return true
}

export function buyPart(garage: Garage, id: PartId): boolean {
  const cost = PART_COSTS[garage.rig[id]]
  if (cost === undefined || garage.coins < cost) return false
  garage.coins -= cost
  garage.rig[id]++
  return true
}

export function buyItem(garage: Garage, id: Item): boolean {
  const item = [...PACKS, RESCUE].find(item => item.id === id)
  if (!item || garage.coins < item.cost || garage.stock[id] >= MAX_STOCK) return false
  garage.coins -= item.cost
  garage.stock[id]++
  return true
}

/** What one drive has done so far, which goals are measured against. */
export interface Stats { meters: number; flips: number; smashed: number; stars: number; doubles: number; rocks: number }

const GOALS: { id: keyof Stats; text: (n: number) => string; steps: number[]; then: number }[] = [
  { id: 'meters', text: n => `Drive ${n.toLocaleString()} m`, steps: [300, 600, 1000, 1500, 2200, 3000], then: 1000 },
  { id: 'flips', text: n => `Land ${n} flips`, steps: [2, 5, 8, 12, 16], then: 5 },
  { id: 'smashed', text: n => `Smash ${n} things`, steps: [5, 10, 18, 25, 35], then: 10 },
  { id: 'stars', text: n => `Grab ${n} stars`, steps: [8, 18, 30, 45, 60], then: 20 },
  { id: 'doubles', text: n => n === 1 ? 'Land a double flip' : `Land ${n} double flips`, steps: [1, 2, 3, 5], then: 2 },
]

export interface Goal { id: keyof Stats; text: string; need: number; pay: number; tier: number }

function goalAt(id: keyof Stats, tier: number): Goal {
  const goal = GOALS.find(item => item.id === id)!
  const last = goal.steps.length - 1
  const need = tier <= last ? goal.steps[tier]! : goal.steps[last]! + (tier - last) * goal.then
  return { id, text: goal.text(need), need, pay: 25 + tier * 15, tier }
}

/** Three goals at a time, the least beaten first so they keep changing. */
export function activeGoals(garage: Garage): Goal[] {
  return GOALS.map((goal, order) => ({ goal: goalAt(goal.id, garage.goals[goal.id] ?? 0), order }))
    .sort((a, b) => a.goal.tier - b.goal.tier || a.order - b.order)
    .slice(0, 3)
    .map(item => item.goal)
}

/** Pay out any goal this drive has reached, and return them. */
export function claimGoals(garage: Garage, stats: Stats): Goal[] {
  const done: Goal[] = []
  for (const goal of activeGoals(garage)) {
    if (stats[goal.id] < goal.need) continue
    garage.goals[goal.id] = goal.tier + 1
    garage.coins += goal.pay
    done.push(goal)
  }
  return done
}
