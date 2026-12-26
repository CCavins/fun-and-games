import { random, seeded } from '../slot.ts'

/** The view: x runs along the snow, y is height above it. */
export const VIEW_W = 360
export const VIEW_H = 520
export const RADIUS = 20
export const PER_METRE = 12
export const GRAVITY = 520
const CHUNK = 360
const START_Y = 70
/** Fast enough to feel wild, slow enough to still see what is coming. */
const TOP_SPEED = 1500
/** How fast a glide sinks, and the speed it stops adding to. */
const SINK = 190
const GLIDE_SPEED = 650
/** How much of the fall a glide turns into forward speed. */
const LIFT = 0.6
/** A shove forward: strong when slow, gentle when already flying, so flights still end. */
const push = (speed: number, most: number) => most * Math.max(0, 1 - speed / 1100)

export type Upgrade = 'cannon' | 'jetpack' | 'glider' | 'belly' | 'magnet'
export type Levels = Record<Upgrade, number>

export const UPGRADES: readonly { id: Upgrade; name: string; does: string }[] = [
  { id: 'cannon', name: 'Cannon', does: 'Fires harder' },
  { id: 'jetpack', name: 'Jetpack', does: 'More boost' },
  { id: 'glider', name: 'Scarf glider', does: 'Glides farther' },
  { id: 'belly', name: 'Bouncy belly', does: 'Bounces and slides further' },
  { id: 'magnet', name: 'Coin magnet', does: 'Pulls in coins' },
]
export const MAX_LEVEL = 8
export const PRICES = [20, 40, 75, 130, 210, 320, 470, 700] as const
export const NO_LEVELS: Levels = { cannon: 0, jetpack: 0, glider: 0, belly: 0, magnet: 0 }
export const price = (level: number) => level < MAX_LEVEL ? PRICES[level]! : null

/** Power-ups that change one whole flight. They stack up in stock, but only one can be packed per launch. */
export type Extra = 'mega' | 'tank' | 'wind'
/** Everything kept in stock. Rockets are fired mid-flight, as many as the player has. */
export type Item = Extra | 'rocket'
export type Stock = Record<Item, number>
export const EXTRAS: readonly { id: Extra; name: string; does: string; cost: number }[] = [
  { id: 'mega', name: 'Mega shot', does: 'A huge launch', cost: 4000 },
  { id: 'tank', name: 'Double tank', does: 'Twice the boost', cost: 4500 },
  { id: 'wind', name: 'Second wind', does: 'Back in the air when you stop', cost: 6000 },
]
export const ROCKET = { id: 'rocket', name: 'Rescue rocket', does: 'Fire it mid-flight: blast up with a full tank', cost: 12000 } as const
export const NO_STOCK: Stock = { mega: 0, tank: 0, wind: 0, rocket: 0 }
export const MAX_STOCK = 99

/** Who gets fired. Looks only, and kept for good. */
export type Skin = 'penguin' | 'bunny' | 'pig' | 'frog' | 'cat' | 'panda' | 'fox' | 'shark' | 'dragon'
export const SKINS: readonly { id: Skin; name: string; cost: number }[] = [
  { id: 'penguin', name: 'Penguin', cost: 0 }, { id: 'bunny', name: 'Bunny', cost: 5000 }, { id: 'pig', name: 'Pig', cost: 8000 },
  { id: 'frog', name: 'Frog', cost: 12000 }, { id: 'cat', name: 'Cat', cost: 16000 }, { id: 'panda', name: 'Panda', cost: 22000 },
  { id: 'fox', name: 'Fox', cost: 30000 }, { id: 'shark', name: 'Shark', cost: 45000 }, { id: 'dragon', name: 'Dragon', cost: 75000 },
]

/** Colours that follow the penguin. Looks only, and kept for good. */
export type Trail = 'frost' | 'rainbow' | 'gold'
export const TRAILS: readonly { id: Trail; name: string; cost: number; colors: string[] }[] = [
  { id: 'frost', name: 'Frost', cost: 2000, colors: ['#ffffff', '#bfefff', '#7ad0ff'] },
  { id: 'rainbow', name: 'Rainbow', cost: 6000, colors: ['#ff5d6c', '#ffb02e', '#ffe14d', '#5fd068', '#4aa8ff', '#b37bff'] },
  { id: 'gold', name: 'Gold dust', cost: 15000, colors: ['#ffd23f', '#fff7c2', '#ffaa00'] },
]

/** Distances worth a one-off reward, in metres. */
export const MILESTONES: readonly { metres: number; coins: number }[] = [
  { metres: 100, coins: 20 }, { metres: 500, coins: 20 }, { metres: 750, coins: 40 }, { metres: 1000, coins: 70 },
  { metres: 1500, coins: 100 }, { metres: 2000, coins: 150 }, { metres: 3000, coins: 250 },
  { metres: 4500, coins: 400 }, { metres: 6000, coins: 600 }, { metres: 10000, coins: 1000 },
]

export type Kind = 'coin' | 'balloon' | 'trampoline' | 'snowman'
export interface Thing { kind: Kind; x: number; y: number; hit: boolean }

export type Phase = 'aim' | 'power' | 'flight' | 'done'

export interface Flight {
  phase: Phase
  levels: Levels
  seed: number
  /** Runs while aiming so the needle and meter swing. */
  swing: number
  angle: number
  power: number
  x: number
  y: number
  vx: number
  vy: number
  fuel: number
  tank: number
  coins: number
  things: Thing[]
  /** Chunks of the course made so far. */
  made: number
  time: number
  spin: number
  sliding: boolean
  boosting: boolean
  gliding: boolean
  extras: Extra[]
  /** A second wind still waiting to be used. */
  wind: boolean
}

export type Event = { type: 'launch' | 'coin' | 'balloon' | 'trampoline' | 'snowman' | 'bounce' | 'wind' | 'rocket' | 'done'; x: number; y: number }

export const metres = (flight: Flight) => Math.max(0, Math.floor(flight.x / PER_METRE))
/** What the needle and the meter read right now. */
export const aimAngle = (swing: number) => 20 + (0.5 - Math.cos(swing * 2.4) / 2) * 55
export const aimPower = (swing: number) => 0.5 - Math.cos(swing * 3.6) / 2

export function startFlight(levels: Levels = NO_LEVELS, seed = Math.floor(random() * 1e9), extras: readonly Extra[] = []): Flight {
  const tank = (1.6 + levels.jetpack * 0.4) * (extras.includes('tank') ? 2 : 1)
  const flight: Flight = {
    phase: 'aim', levels: { ...levels }, seed, swing: 0, angle: 45, power: 1,
    x: 0, y: START_Y, vx: 0, vy: 0, fuel: tank, tank, coins: 0, things: [], made: 0,
    time: 0, spin: 0, sliding: false, boosting: false, gliding: false, extras: [...extras], wind: extras.includes('wind'),
  }
  extend(flight, 4)
  return flight
}

/** Lay out the course ahead. Each chunk comes from the seed, so a seed always makes the same course. */
export function extend(flight: Flight, upTo: number): void {
  while (flight.made < upTo) {
    const n = flight.made++
    const rand = seeded(flight.seed + n * 7919)
    const from = n * CHUNK + 140
    const add = (kind: Kind, x: number, y: number) => flight.things.push({ kind, x, y, hit: false })
    // A trail of coins, sometimes high up for long flights.
    const high = rand() < 0.3
    const base = high ? 340 + rand() * 300 : 70 + rand() * 220
    const rise = (rand() - 0.5) * 110
    for (let i = 0; i < 6; i++) add('coin', from + i * 32, base + Math.sin(i / 5 * Math.PI) * rise)
    if (rand() < 0.75) add('balloon', from + 100 + rand() * 190, 90 + rand() * 230)
    const ground = rand()
    if (ground < 0.6) add('trampoline', from + 30 + rand() * (CHUNK - 60), 0)
    else if (ground < 0.69 && n > 6) add('snowman', from + 40 + rand() * (CHUNK - 80), 0)
  }
}

/** A tap: lock the angle, then lock the power and fire. */
export function tap(flight: Flight): Event[] {
  if (flight.phase === 'aim') {
    flight.angle = aimAngle(flight.swing)
    flight.phase = 'power'
    flight.swing = 0
  } else if (flight.phase === 'power') {
    flight.power = aimPower(flight.swing)
    flight.phase = 'flight'
    const speed = (960 + flight.levels.cannon * 55) * (0.78 + flight.power * 0.22) * (flight.extras.includes('mega') ? 1.3 : 1)
    flight.vx = Math.cos(flight.angle * Math.PI / 180) * speed
    flight.vy = Math.sin(flight.angle * Math.PI / 180) * speed
    return [{ type: 'launch', x: flight.x, y: flight.y }]
  }
  return []
}

/** Fire a rescue rocket: up, onward, and a full tank. */
export function rocket(flight: Flight): Event[] {
  if (flight.phase !== 'flight') return []
  flight.sliding = false
  flight.fuel = flight.tank
  flight.vy = Math.max(flight.vy, 0) + 700
  flight.vx = Math.min(TOP_SPEED, Math.max(flight.vx + 150, 600))
  return [{ type: 'rocket', x: flight.x, y: flight.y }]
}

/** What the player is holding: boost spends fuel whenever they like, glide is free. */
export interface Hold { boost: boolean; glide: boolean }

export function step(flight: Flight, hold: Hold, dt: number): Event[] {
  const events: Event[] = []
  if (flight.phase === 'aim' || flight.phase === 'power') {
    flight.swing += dt
    return events
  }
  if (flight.phase !== 'flight') return events
  const { levels } = flight
  flight.time += dt
  // Bounces and glides are strongest early on and ease off in very long flights, so every flight ends.
  const fresh = 1 - Math.min(1, Math.max(0, metres(flight) - 5000) / 7000)
  flight.boosting = hold.boost && flight.fuel > 0
  flight.gliding = (hold.glide || hold.boost) && !flight.boosting && !flight.sliding
  if (flight.boosting) {
    // A saved boost can lift a slide back off the snow.
    flight.sliding = false
    flight.fuel = Math.max(0, flight.fuel - dt)
    flight.vy += 1060 * dt
    flight.vx += 225 * dt
  }
  if (!flight.sliding) {
    flight.vy -= GRAVITY * dt
    if (flight.gliding) {
      // The scarf levels the flight out at once, and turns height into forward speed.
      const sink = -(SINK - levels.glider * 8)
      const turned = flight.vy > 0 ? flight.vy * 0.4 * dt : Math.min(Math.max(0, sink - flight.vy), 1700 * dt)
      flight.vy += flight.vy > 0 ? -turned : turned
      flight.vx += turned * LIFT * fresh * Math.max(0, 1 - flight.vx / GLIDE_SPEED)
    }
    const drag = Math.max(0.03, 0.095 - levels.glider * 0.007) * dt
    flight.vx -= flight.vx * drag
    flight.vy -= flight.vy * drag
  }
  flight.vx = Math.min(TOP_SPEED, flight.vx)
  flight.x += flight.vx * dt
  flight.y += flight.vy * dt
  flight.spin += flight.sliding ? 0 : dt * Math.min(9, flight.vx / 90)
  extend(flight, Math.floor(flight.x / CHUNK) + 4)

  const reach = RADIUS + 8 + levels.magnet * 14
  for (const thing of flight.things) {
    if (thing.hit || Math.abs(thing.x - flight.x) > 160) continue
    const dx = thing.x - flight.x
    const dy = thing.y - flight.y
    if (thing.kind === 'coin' && Math.hypot(dx, dy) < reach) {
      thing.hit = true
      flight.coins++
      events.push({ type: 'coin', x: thing.x, y: thing.y })
    } else if (thing.kind === 'balloon' && Math.hypot(dx, dy - 4) < RADIUS + 24) {
      thing.hit = true
      flight.vy = Math.max(flight.vy, 0) + 280 + 150 * fresh
      flight.vx += push(flight.vx, 60 + 130 * fresh)
      flight.sliding = false
      events.push({ type: 'balloon', x: thing.x, y: thing.y })
    } else if (thing.kind === 'trampoline' && Math.abs(dx) < 50 && flight.y < 48 && flight.vy <= 0) {
      flight.vy = Math.max(-flight.vy * (0.85 + 0.1 * fresh), 400 + 200 * fresh)
      flight.vx += push(flight.vx, 20 + 100 * fresh)
      flight.y = 48
      flight.sliding = false
      events.push({ type: 'trampoline', x: thing.x, y: 0 })
    } else if (thing.kind === 'snowman' && Math.abs(dx) < 28 && flight.y < 64) {
      thing.hit = true
      flight.vx *= 0.82
      flight.vy = Math.abs(flight.vy) * 0.25
      events.push({ type: 'snowman', x: thing.x, y: 30 })
    }
  }

  if (flight.y <= RADIUS) {
    flight.y = RADIUS
    if (flight.vy < -130) {
      flight.vy = -flight.vy * (0.5 + levels.belly * 0.03)
      flight.vx *= 0.87 + levels.belly * 0.01
      events.push({ type: 'bounce', x: flight.x, y: 0 })
    } else {
      flight.sliding = true
      flight.vy = 0
    }
  } else if (flight.y > RADIUS + 1) flight.sliding = false
  if (flight.sliding) flight.vx -= (180 - levels.belly * 14) * dt
  if (flight.vx < 24 && flight.y <= RADIUS + 1 && !flight.boosting) {
    if (flight.wind) {
      flight.wind = false
      flight.sliding = false
      flight.vx = 850
      flight.vy = 700
      events.push({ type: 'wind', x: flight.x, y: flight.y })
    } else {
      flight.vx = 0
      flight.phase = 'done'
      events.push({ type: 'done', x: flight.x, y: flight.y })
    }
  }
  return events
}

/** Coins earned by a finished flight: picked up, plus one for every twelve metres flown. */
export function earnings(flight: Flight, best: number): { picked: number; distance: number; bonus: number } {
  const far = metres(flight)
  const bonus = MILESTONES.filter(goal => far >= goal.metres && best < goal.metres).reduce((sum, goal) => sum + goal.coins, 0)
  return { picked: flight.coins, distance: Math.floor(far / 12), bonus }
}
