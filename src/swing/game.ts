import { random, seeded } from '../slot.ts'

/** The view in game units: y runs down to the river. */
export const VIEW_W = 360
export const VIEW_H = 560
export const WATER = 520
export const PER_METRE = 20
export const BRANCH = { x: 40, y: 318 }
const GRAVITY = 900
const REACH = 270
const TOP_SPEED = 720

export interface Anchor { x: number; y: number }
export interface Fruit { x: number; y: number; got: boolean }
export interface Bird { x: number; y: number; got: boolean }

export interface Swing {
  seed: number
  x: number
  y: number
  vx: number
  vy: number
  /** Index of the vine being held, or -1 in the air. */
  held: number
  length: number
  /** Whether the finger was already down, so a vine is grabbed once per press. */
  down: boolean
  started: boolean
  over: boolean
  anchors: Anchor[]
  fruit: Fruit[]
  birds: Bird[]
  bananas: number
  /** Farthest point reached. */
  far: number
  time: number
}

export type Event = { type: 'grab' | 'release' | 'banana' | 'bird' | 'splash' | 'mark'; x: number; y: number; metres?: number }

export const metres = (run: Swing) => Math.max(0, Math.floor((run.far - BRANCH.x) / PER_METRE))
export const score = (run: Swing) => metres(run) + run.bananas * 5

export function startSwing(seed = Math.floor(random() * 1e9)): Swing {
  const run: Swing = {
    seed, x: BRANCH.x, y: BRANCH.y, vx: 0, vy: 0, held: -1, length: 0, down: false, started: false, over: false,
    anchors: [{ x: 160, y: 120 }], fruit: [], birds: [], bananas: 0, far: BRANCH.x, time: 0,
  }
  extend(run, 700)
  return run
}

/** Hang more vines ahead. Gaps grow slowly with distance, and the seed fixes the whole course. */
export function extend(run: Swing, upTo: number): void {
  while (run.anchors.at(-1)!.x < upTo) {
    const n = run.anchors.length
    const rand = seeded(run.seed + n * 6151)
    const last = run.anchors[n - 1]!
    const hard = Math.min(1, last.x / (PER_METRE * 600))
    const anchor = { x: last.x + 135 + hard * 55 + rand() * (30 + hard * 30), y: 80 + rand() * (70 + hard * 80) }
    run.anchors.push(anchor)
    if (rand() < 0.65) {
      const middle = (last.x + anchor.x) / 2
      const height = 270 + rand() * 110
      const count = 1 + Math.floor(rand() * 3)
      for (let i = 0; i < count; i++) run.fruit.push({ x: middle + (i - (count - 1) / 2) * 30, y: height - (i === 1 && count === 3 ? 18 : 0), got: false })
    }
    if (n > 6 && rand() < 0.12) run.birds.push({ x: anchor.x - 70, y: 190 + rand() * 120, got: false })
  }
}

/** The vine a press would catch: near, above, and as far forward as is comfortable. */
export function target(run: Swing): number {
  let best = -1
  let score = Infinity
  run.anchors.forEach((anchor, i) => {
    const dx = anchor.x - run.x
    if (dx < -70 || dx > 240 || anchor.y > run.y - 24 || Math.hypot(dx, anchor.y - run.y) > REACH) return
    const value = Math.abs(dx - 95)
    if (value < score) {
      score = value
      best = i
    }
  })
  return best
}

export function step(run: Swing, holding: boolean, dt: number): Event[] {
  const events: Event[] = []
  if (run.over) return events
  const pressed = holding && !run.down
  run.down = holding
  if (!run.started) {
    if (!pressed) return events
    run.started = true
    run.vx = 120
    run.vy = -200
  }
  run.time += dt

  if (holding && run.held < 0) {
    // A held finger keeps reaching until a vine comes into range.
    const found = target(run)
    if (found >= 0) {
      const anchor = run.anchors[found]!
      run.held = found
      run.length = Math.max(70, Math.min(REACH, Math.hypot(anchor.x - run.x, anchor.y - run.y)))
      events.push({ type: 'grab', x: anchor.x, y: anchor.y })
    }
  } else if (!holding && run.held >= 0) {
    run.held = -1
    // Letting go flicks you onward and a little up.
    run.vx = run.vx * 1.08 + 20
    run.vy -= 90
    events.push({ type: 'release', x: run.x, y: run.y })
  }

  run.vy += GRAVITY * dt
  if (run.held >= 0) {
    const anchor = run.anchors[run.held]!
    // Vines shorten on long hangs, so a low swing clears the river.
    const clear = Math.min(run.length, WATER - 80 - anchor.y)
    run.length = Math.max(clear, run.length - 130 * dt)
    const dx = run.x - anchor.x
    const dy = run.y - anchor.y
    const distance = Math.hypot(dx, dy) || 1
    // Swinging forward gets a gentle push, so a swing never dies.
    const tx = dy / distance
    const ty = -dx / distance
    if (run.vx * tx + run.vy * ty > 0 || (dx < 0 && run.vx >= -30)) {
      run.vx += tx * 300 * dt
      run.vy += ty * 300 * dt
    }
  }
  const speed = Math.hypot(run.vx, run.vy)
  if (speed > TOP_SPEED) {
    run.vx *= TOP_SPEED / speed
    run.vy *= TOP_SPEED / speed
  }
  run.x += run.vx * dt
  run.y += run.vy * dt

  if (run.held >= 0) {
    const anchor = run.anchors[run.held]!
    const dx = run.x - anchor.x
    const dy = run.y - anchor.y
    const distance = Math.hypot(dx, dy) || 1
    if (distance > run.length) {
      const nx = dx / distance
      const ny = dy / distance
      run.x = anchor.x + nx * run.length
      run.y = anchor.y + ny * run.length
      const out = run.vx * nx + run.vy * ny
      if (out > 0) {
        run.vx -= out * nx
        run.vy -= out * ny
      }
    }
  }
  if (run.y < 24) {
    run.y = 24
    run.vy = Math.max(run.vy, 0)
  }

  const before = metres(run)
  run.far = Math.max(run.far, run.x)
  extend(run, run.x + 800)
  const now = metres(run)
  if (Math.floor(now / 100) > Math.floor(before / 100)) events.push({ type: 'mark', x: run.x, y: run.y, metres: Math.floor(now / 100) * 100 })

  for (const fruit of run.fruit) {
    if (fruit.got || Math.hypot(fruit.x - run.x, fruit.y - run.y) > 34) continue
    fruit.got = true
    run.bananas++
    events.push({ type: 'banana', x: fruit.x, y: fruit.y })
  }
  // A toucan is a lucky bounce.
  for (const bird of run.birds) {
    if (bird.got || Math.hypot(bird.x - run.x, bird.y - run.y) > 36) continue
    bird.got = true
    run.vy = Math.min(run.vy, 0) - 380
    run.vx = Math.max(run.vx, 260)
    run.held = -1
    events.push({ type: 'bird', x: bird.x, y: bird.y })
  }

  if (run.y > WATER) {
    run.over = true
    run.held = -1
    events.push({ type: 'splash', x: run.x, y: WATER })
  }
  return events
}
