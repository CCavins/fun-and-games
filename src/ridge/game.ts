import { random as roll, seeded } from '../slot.ts'
import { STOCK, truckOf, type Pack, type Rig, type Stats } from './garage.ts'

export const TURN = Math.PI * 2
export const TIRE = 16
const SECTION = 560
const GRAVITY = 1050
/** Each landscape lasts this many meters. */
export const LAND = 1000
export const LANDS = ['Red Canyon', 'Snow Pass', 'Lost Jungle']
export const landOf = (x: number) => Math.floor(Math.max(0, x) / (LAND * 10)) % LANDS.length

export const KINDS = ['car', 'crate', 'star', 'fuel', 'ramp', 'kicker', 'mega', 'rock', 'barrel', 'mud'] as const

export interface Prop {
  kind: typeof KINDS[number]
  x: number
  /** Height above the road. */
  height: number
  /** Already splashed through. */
  done?: boolean
}

export interface Run {
  seed: number
  section: number
  props: Prop[]
  x: number
  /** Height and upward velocity of the truck above the baseline. */
  y: number
  vy: number
  angle: number
  speed: number
  grounded: boolean
  /** Whether the current flight began on a ramp rather than with a jump. */
  ramped: boolean
  /** How far the truck has turned since it left the ground, in radians. */
  spun: number
  fuel: number
  lives: number
  boost: number
  safe: number
  score: number
  flips: number
  /** Flip landings in a row without a wreck. Multiplies flip points. */
  streak: number
  smashed: number
  /** The truck and parts this drive began with. */
  rig: Rig
  pack: Pack | null
  /** Whether the packed power-up has come out of stock yet. */
  paid: boolean
  coins: number
  stars: number
  doubles: number
  rocks: number
  over: boolean
}

/** Lean is -1 or 1: brake and gas on the ground, backflip and frontflip in the air. */
export interface Input { jump: boolean; lean: number }
export type Event =
  | { type: 'jump' | 'launch' | 'crash' | 'over' | 'rescue' }
  | { type: 'splash' | 'cleared'; prop: Prop }
  | { type: 'spin'; count: number }
  | { type: 'land'; flips: number; points: number; streak: number }
  | { type: 'pickup'; prop: Prop; points: number }

export const meters = (run: Run) => Math.floor(run.x / 10)
export const stats = (run: Run): Stats => ({ meters: meters(run), flips: run.flips, smashed: run.smashed, stars: run.stars, doubles: run.doubles, rocks: run.rocks })

/** Height, positive upwards. Drawing and both tire contacts use the same road. */
export function road(x: number): number {
  return 22 * Math.sin(x / 115) + 9 * Math.sin(x / 58) + 13 * Math.sin(x / 231)
}

export function slope(x: number): number {
  return Math.atan2(road(x - 23) - road(x + 23), 46)
}

function axle(x: number): number {
  return (road(x - 23) + road(x + 23)) / 2 + TIRE
}

export const sectionCount = (x: number) => Math.ceil((x + 1400) / SECTION)

const cruise = (x: number, rig: Rig = STOCK) => 150 + Math.min(70, x / 220) + truckOf(rig).speed + rig.engine * 6
/** Faster trucks fly higher, so speed is how a player buys time for more flips. */
const leap = (speed: number, kind: 'ramp' | 'kicker' | 'mega') => kind === 'ramp' ? Math.min(760, 250 + 1.7 * speed)
  : Math.min(1050, 330 + 2.3 * speed) * (kind === 'mega' ? 1.12 : 1)

function extend(run: Run) {
  while (run.section < sectionCount(run.x)) {
    const n = run.section++
    const random = seeded(run.seed + n * 7919)
    const at = n * SECTION + 170 + random() * 40
    const add = (kind: Prop['kind'], offset = 0, height = 0) => run.props.push({ kind, x: at + offset, height })
    // Stars trace the flight of a truck that takes the ramp at cruising speed.
    const ramp = (offset: number, kind: 'ramp' | 'kicker' | 'mega' = 'ramp') => {
      add(kind, offset)
      const from = at + offset
      const speed = cruise(from, run.rig)
      const vy = leap(speed, kind)
      const air = 2 * vy / GRAVITY
      const count = kind === 'mega' ? 8 : 5
      for (let i = 1; i <= count; i++) {
        const t = air * i / (count + 1)
        const x = from + speed * t
        add('star', x - at, axle(from) + vy * t - GRAVITY * t * t / 2 - road(x) + 10)
      }
    }
    // Every section is built around speed, smashables and big jumps for flips.
    const pattern = n < 2 ? n : 2 + Math.floor(random() * (n < 4 ? 4 : n < 8 ? 7 : 8))
    if (pattern === 0) {
      add('crate')
      ramp(200)
    } else if (pattern === 1 || pattern === 2) {
      add('car')
      add('crate', 72)
      ramp(270, pattern === 1 ? 'kicker' : 'ramp')
    } else if (pattern === 3) {
      ramp(0)
      add('car', 390)
      add('crate', 462)
    } else if (pattern === 4) {
      ramp(40, 'kicker')
    } else if (pattern === 5) {
      ramp(0)
      ramp(300)
    } else if (pattern === 6) {
      add('barrel', 30)
      ramp(220, 'kicker')
    } else if (pattern === 7) {
      add('barrel', 40)
      add('crate', 120)
      ramp(270)
    } else if (pattern === 8) {
      add('car', 40)
      add('barrel', 130)
      ramp(280, 'mega')
    } else {
      ramp(20, 'mega')
    }
    if (n % 2 === 1) add('fuel', 530, 30)
  }
}

/** The most hearts this drive can hold. */
export const heartsOf = (run: Run) => truckOf(run.rig).hearts + (run.pack === 'heart' ? 1 : 0)
/** Super nitro doubles every boost. */
const nitro = (run: Run, seconds: number) => seconds * (run.pack === 'nitro' ? 2 : 1)

/** A full tank and a heart back, any time before the drive ends. */
export function rescue(run: Run): Event[] {
  if (run.over) return []
  run.fuel = 100
  run.lives = Math.min(heartsOf(run), run.lives + 1)
  run.safe = Math.max(run.safe, 1)
  return [{ type: 'rescue' }]
}

export function startRun(random = roll, rig: Rig = STOCK, pack: Pack | null = null): Run {
  const run: Run = {
    seed: Math.floor(random() * 1e9), section: 0, props: [],
    x: 0, y: axle(0), vy: 0, angle: slope(0), speed: 155, grounded: true, ramped: false, spun: 0,
    fuel: 100, lives: truckOf(rig).hearts + (pack === 'heart' ? 1 : 0), boost: 0, safe: 0, score: 0, flips: 0, streak: 0, smashed: 0,
    rig: { ...rig }, pack, paid: false, coins: 0, stars: 0, doubles: 0, rocks: 0, over: false,
  }
  extend(run)
  return run
}

function crash(run: Run, events: Event[]) {
  if (run.safe > 0) return
  run.lives--
  run.boost = 0
  run.streak = 0
  run.safe = 1.4
  run.speed = 90
  events.push({ type: 'crash' })
}

function land(run: Run, events: Event[]) {
  const angle = slope(run.x)
  const turns = Math.round((run.angle - angle) / TURN)
  const error = Math.abs(run.angle - angle - turns * TURN)
  if (error > 1.25 + run.rig.shocks * 0.07) {
    crash(run, events)
  } else {
    const flips = Math.abs(turns)
    if (flips) run.boost = nitro(run, 1.4 + flips * 0.5 + run.rig.nitro * 0.25)
    if (flips > 1) run.doubles++
    run.coins += flips * flips * 4
    // Ramps are where flips pay: they build the streak and top up the tank.
    if (flips && run.ramped) {
      run.streak++
      run.fuel = Math.min(100, run.fuel + flips * flips * 3)
    }
    // Two flips in one flight pay four times as much as one.
    const points = flips * flips * 250 * (run.ramped ? Math.min(5, run.streak) : 1) + (error < 0.38 ? 25 : 0)
    run.score += points
    run.flips += flips
    events.push({ type: 'land', flips, points, streak: run.ramped ? run.streak : 0 })
  }
  run.angle = angle
  run.grounded = true
  run.vy = 0
  run.y = axle(run.x)
}

function interact(run: Run, events: Event[]) {
  for (let i = run.props.length - 1; i >= 0; i--) {
    const prop = run.props[i]!
    const dx = prop.x - run.x
    if (dx < -90) {
      run.props.splice(i, 1)
      continue
    }
    if (Math.abs(dx) > 50) continue
    const above = run.y - road(prop.x)
    let points = 0
    if (prop.kind === 'mud') {
      // Mud drags a truck that drives through it. Jump it and it does nothing.
      if (run.grounded && !prop.done) {
        prop.done = true
        run.speed = Math.min(run.speed, 85)
        run.boost = 0
        events.push({ type: 'splash', prop })
      }
      continue
    }
    if (prop.kind === 'rock') {
      if (above <= 32 && Math.abs(dx) <= 28) {
        if (run.safe) continue
        crash(run, events)
      } else if (dx < -28 && !run.safe) {
        run.rocks++
        run.coins += 3
        run.score += 50
        events.push({ type: 'cleared', prop })
      } else continue
      run.props.splice(i, 1)
      continue
    }
    if (Math.abs(dx) > 42) continue
    if (prop.kind === 'ramp' || prop.kind === 'kicker' || prop.kind === 'mega') {
      if (!run.grounded || dx > 19) continue
      run.vy = leap(run.speed, prop.kind)
      run.grounded = false
      run.ramped = true
      run.spun = 0
      run.angle = -0.38
      events.push({ type: 'launch' })
    } else {
      if (prop.kind === 'star' || prop.kind === 'fuel') {
        // A truck flying over a fuel can still scoops it up.
        if (Math.abs(dx) > 32 || (prop.kind === 'star' && Math.abs(above + 10 - prop.height) > 46)) continue
        if (prop.kind === 'fuel') run.fuel = Math.min(100, run.fuel + 24)
        else {
          run.stars++
          run.coins++
        }
        points = prop.kind === 'fuel' ? 50 : 10
      } else {
        if (above > (prop.kind === 'car' ? 40 : 54)) continue
        run.smashed++
        run.coins += 2
        points = prop.kind === 'car' ? 100 : prop.kind === 'barrel' ? 80 : 60
        if (prop.kind === 'barrel') run.boost = Math.max(run.boost, nitro(run, 1.6 + run.rig.nitro * 0.25))
      }
      run.score += points
      events.push({ type: 'pickup', prop, points })
    }
    run.props.splice(i, 1)
  }
}

function tick(run: Run, lean: number, dt: number, events: Event[]) {
  const truck = truckOf(run.rig)
  const before = meters(run)
  run.safe = Math.max(0, run.safe - dt)
  run.boost = Math.max(0, run.boost - dt)
  const gas = run.grounded && lean > 0
  if (run.grounded) {
    const target = (lean < 0 ? 85 : cruise(run.x, run.rig) + (gas ? 80 + run.rig.engine * 4 : 0)) + (run.boost ? 50 + run.rig.nitro * 8 : 0)
    run.speed += (target - run.speed) * dt * (lean < 0 ? 3.2 : 2.4)
  }
  run.x += run.speed * dt
  const driven = meters(run) - before
  run.score += driven
  if (driven && meters(run) % 100 < driven) run.coins += 3
  run.fuel = Math.max(0, run.fuel - dt * (4.4 + run.x / 4000) * (gas ? 1.35 : 1) * truck.drain * (1 - run.rig.tank * 0.06) * (run.pack === 'fuel' ? 0.7 : 1))
  extend(run)
  if (run.grounded) {
    run.angle = slope(run.x)
    run.y = axle(run.x)
  } else {
    run.vy -= GRAVITY * dt
    run.y += run.vy * dt
    if (lean) {
      const turned = () => Math.floor(Math.abs(run.spun) / TURN + 0.1)
      const before = turned()
      run.angle += lean * 9 * truck.spin * dt
      run.spun += lean * 9 * truck.spin * dt
      if (turned() > before) events.push({ type: 'spin', count: turned() })
    } else {
      // Help settle a nearly complete flip, without rescuing a roof landing.
      const level = Math.round(run.angle / TURN) * TURN
      if (Math.abs(level - run.angle) < 1.6) run.angle += (level - run.angle) * dt * 7
    }
    if (run.vy < 0 && run.y <= axle(run.x)) land(run, events)
  }
  if (run.lives) interact(run, events)
  if (!run.lives || !run.fuel) {
    run.over = true
    events.push({ type: 'over' })
  }
}

export function step(run: Run, input: Input, dt: number): Event[] {
  const events: Event[] = []
  if (run.over) return events
  if (input.jump && run.grounded) {
    run.grounded = false
    run.ramped = false
    run.spun = 0
    run.vy = 475 * truckOf(run.rig).hop
    events.push({ type: 'jump' })
  }
  const slices = Math.ceil(dt * 120)
  for (let i = 0; i < slices && !run.over; i++) tick(run, input.lean, dt / slices, events)
  return events
}
