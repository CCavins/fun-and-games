import { random as roll, seeded } from '../slot.ts'

export const TURN = Math.PI * 2
export const TIRE = 16
const SECTION = 390
const GRAVITY = 1050

export interface Prop {
  kind: 'car' | 'crate' | 'mine' | 'star' | 'fuel' | 'ramp'
  x: number
  /** Height above the road. */
  height: number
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
  fuel: number
  lives: number
  boost: number
  safe: number
  score: number
  flips: number
  smashed: number
  over: boolean
}

export interface Input { jump: boolean; tilt: number }
export type Event =
  | { type: 'jump' | 'launch' | 'crash' | 'over' }
  | { type: 'land'; flips: number; points: number }
  | { type: 'pickup'; prop: Prop; points: number }

export const meters = (run: Run) => Math.floor(run.x / 10)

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

// Space each stunt far enough from the next to land even at top speed.
function extend(run: Run) {
  while (run.section < sectionCount(run.x)) {
    const n = run.section++
    const random = seeded(run.seed + n * 7919)
    const at = n * SECTION + 165 + random() * 50
    const add = (kind: Prop['kind'], offset = 0, height = 0) => run.props.push({ kind, x: at + offset, height })
    const pattern = random()
    if (n === 0 || (n > 2 && pattern < 0.34)) {
      add('car')
      add('crate', 72)
      if (n > 0) add('car', 140)
    } else if (n === 1 || (n > 2 && pattern < 0.63)) {
      add('ramp')
      for (let i = 1; i <= 5; i++) add('star', 40 * i, 62 + 100 * Math.sin(i * Math.PI / 6))
    } else {
      add('mine')
      for (let i = -1; i <= 1; i++) add('star', 42 * i, 125 - 28 * i * i)
    }
    if (n % 2 === 1) add('fuel', 267, n % 4 === 1 ? 30 : 108)
  }
}

export function startRun(random = roll): Run {
  const run: Run = {
    seed: Math.floor(random() * 1e9), section: 0, props: [],
    x: 0, y: axle(0), vy: 0, angle: slope(0), speed: 155, grounded: true,
    fuel: 100, lives: 3, boost: 0, safe: 0, score: 0, flips: 0, smashed: 0, over: false,
  }
  extend(run)
  return run
}

function crash(run: Run, events: Event[]) {
  if (run.safe > 0) return
  run.lives--
  run.boost = 0
  run.safe = 1.4
  run.speed = 90
  events.push({ type: 'crash' })
}

function land(run: Run, events: Event[]) {
  const angle = slope(run.x)
  const turns = Math.round((run.angle - angle) / TURN)
  const error = Math.abs(run.angle - angle - turns * TURN)
  if (error > 1.25) {
    crash(run, events)
  } else {
    const flips = Math.abs(turns)
    const points = flips * 250 + (error < 0.38 ? 25 : 0)
    run.score += points
    run.flips += flips
    if (flips) run.boost = 1.65
    events.push({ type: 'land', flips, points })
  }
  run.angle = angle
  run.grounded = true
  run.vy = 0
  run.y = axle(run.x)
}

function interact(run: Run, events: Event[]) {
  for (let i = run.props.length - 1; i >= 0; i--) {
    const prop = run.props[i]
    const dx = prop.x - run.x
    if (dx < -90) {
      run.props.splice(i, 1)
      continue
    }
    if (Math.abs(dx) > 42) continue
    const above = run.y - road(prop.x)
    let points = 0
    if (prop.kind === 'ramp') {
      if (!run.grounded || dx > 19) continue
      run.vy = 560
      run.grounded = false
      run.angle = -0.38
      events.push({ type: 'launch' })
    } else if (prop.kind === 'mine') {
      if (above > 44 || Math.abs(dx) > 31) continue
      crash(run, events)
    } else {
      if (prop.kind === 'star' || prop.kind === 'fuel') {
        if (Math.abs(above + 10 - prop.height) > 38 || Math.abs(dx) > 32) continue
        if (prop.kind === 'fuel') run.fuel = Math.min(100, run.fuel + 24)
        points = prop.kind === 'fuel' ? 50 : 30
      } else {
        if (above > (prop.kind === 'car' ? 40 : 54)) continue
        run.smashed++
        points = prop.kind === 'car' ? 100 : 60
      }
      run.score += points
      events.push({ type: 'pickup', prop, points })
    }
    run.props.splice(i, 1)
  }
}

function tick(run: Run, tilt: number, dt: number, events: Event[]) {
  const before = meters(run)
  run.safe = Math.max(0, run.safe - dt)
  run.boost = Math.max(0, run.boost - dt)
  const target = 155 + Math.min(90, run.x / 140) + (run.boost ? 50 : 0)
  run.speed += (target - run.speed) * dt * 4
  run.x += run.speed * dt
  run.score += meters(run) - before
  run.fuel = Math.max(0, run.fuel - dt * (4.4 + run.x / 5000))
  extend(run)
  if (run.grounded) {
    run.angle = slope(run.x)
    run.y = axle(run.x)
  } else {
    run.vy -= GRAVITY * dt
    run.y += run.vy * dt
    if (tilt) run.angle += tilt * 7.9 * dt
    else {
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
    run.vy = 475
    events.push({ type: 'jump' })
  }
  const slices = Math.ceil(dt * 120)
  for (let i = 0; i < slices && !run.over; i++) tick(run, input.tilt, dt / slices, events)
  return events
}
