import { random as roll, seeded } from '../slot.ts'

export const TILE = 32
export const ROWS = 12
export const HEIGHT = TILE * ROWS
export const HALF = 10
export const TALL = 28
const GRAVITY = 1500
export const JUMP = 550
const SPRING = 780
export const RUN = 165
const MAX_FALL = 620
const COYOTE = 0.1
const BUFFER = 0.13
export const CLEAR_TIME = 1.7
/** Every this many acorns earns a treat: a heart back, or points when hearts are full. */
export const TREAT = 25
/** Every fourth course ends with the Badger King. */
export const BOSS_EVERY = 4
/** Half the Badger King's width, and his height. */
export const BOSS_HALF = 28
export const BOSS_TALL = 42
/** Saved runs from older course layouts restart their course. */
const COURSES = 2

export type Gift = 'coin' | 'shield' | 'star' | 'heart' | 'gold'
export interface Block { col: number; row: number; gift?: Gift }
export interface Ledge { col: number; row: number; width: number }
export interface Lift { from: number; to: number; y: number; width: number; rate: number; phase: number }
export interface Critter { kind: 'hog' | 'bee' | 'frog' | 'crow'; x: number; y: number }
/** A golden acorn: out in the open, or tucked inside a block. */
export interface Gold { x: number; y: number; block?: number }
export interface Arena { from: number; to: number; y: number }

export interface Level {
  cols: number
  /** The row where the ground starts in each column, or ROWS over a pit. */
  ground: number[]
  blocks: Block[]
  ledges: Ledge[]
  lifts: Lift[]
  spikes: Set<number>
  springs: Set<number>
  coins: { x: number; y: number }[]
  critters: Critter[]
  golds: Gold[]
  arena?: Arena
  checkpoint: number
  goal: number
  /** Seconds allowed. */
  time: number
}

export interface Foe { x: number; y: number; dir: -1 | 1; gone: boolean; vy?: number; wait?: number }
export interface Boss { x: number; dir: -1 | 1; hp: number; state: 'walk' | 'rear' | 'charge' | 'dizzy' | 'hurt' | 'gone'; t: number; armed?: boolean }

export interface Run {
  seed: number
  level: number
  /** The fox's middle, and the ground it stands on. */
  x: number
  y: number
  vx: number
  vy: number
  facing: -1 | 1
  grounded: boolean
  jumping: boolean
  coyote: number
  buffer: number
  lives: number
  score: number
  acorns: number
  /** Coins and blocks already used on this level. */
  taken: number[]
  used: number[]
  foes: Foe[]
  /** Golden acorns found on this course. */
  golds: number[]
  boss: Boss | null
  version: number
  shield: boolean
  star: number
  safe: number
  combo: number
  /** Where a fall puts you back. */
  backX: number
  backY: number
  /** The farthest column reached, so ground covered scores once. */
  far: number
  check: boolean
  time: number
  clock: number
  /** Counts down while the flag is celebrated. */
  clear: number
  over: boolean
}

export interface Input { left: boolean; right: boolean; jump: boolean; press: boolean }

export type Event =
  | { type: 'jump' | 'spring' | 'hurt' | 'block' | 'fall' | 'check' | 'late' | 'over' }
  | { type: 'coin'; x: number; y: number }
  | { type: 'treat'; heart: boolean }
  | { type: 'stomp'; x: number; y: number; gained: number; combo: number }
  | { type: 'bump'; x: number; y: number; gift?: Gift }
  | { type: 'clear'; level: number; bonus: number }
  | { type: 'level'; level: number }
  | { type: 'gold'; x: number; y: number; found: number }
  | { type: 'secrets' }
  | { type: 'charge' }
  | { type: 'bossHit'; x: number; y: number; hp: number }
  | { type: 'bossDown'; x: number; y: number; bonus: number }

const cache = new Map<string, Level>()

/** The same seed and level number always build the same course. */
export function buildLevel(seed: number, level: number): Level {
  const key = `${seed}:${level}`
  const known = cache.get(key)
  if (known) return known
  const random = seeded(seed + level * 7919)
  const pick = (low: number, high: number) => low + Math.floor(random() * (high - low + 1))
  const made: Level = { cols: 0, ground: [], blocks: [], ledges: [], lifts: [], spikes: new Set(), springs: new Set(), coins: [], critters: [], golds: [], checkpoint: 0, goal: 0, time: 0 }
  let height = 10
  const col = () => made.ground.length
  const lay = (count: number, row = height) => { for (let i = 0; i < count; i++) made.ground.push(row) }
  const coin = (c: number, y: number) => made.coins.push({ x: (c + 0.5) * TILE, y })
  // Places a golden acorn could go. Higher ranks are trickier, so they are chosen first.
  const spots: (Gold & { rank: number })[] = []
  const spot = (c: number, y: number, rank: number, block?: number) => spots.push({ x: (c + 0.5) * TILE, y: Math.max(24, y), rank, block })

  const chunks: Record<string, () => void> = {
    run() {
      const start = col()
      const width = pick(4, 6)
      lay(width)
      // Only a full jump reaches this high.
      spot(start + width / 2 - 0.5, height * TILE - 122, 0)
      if (random() < 0.8) for (let i = 1; i < width - 1; i++) coin(start + i, height * TILE - 20)
    },
    step() {
      const rise = (random() < 0.5 ? -1 : 1) * pick(1, 2)
      height = Math.max(7, Math.min(10, height + rise))
      const start = col()
      lay(4)
      spot(start + 2, height * TILE - 122, 0)
      if (random() < 0.5) coin(start + 2, height * TILE - 48)
    },
    pit() {
      const width = level >= 3 ? pick(2, 3) : 2
      const start = col()
      lay(width, ROWS)
      for (let i = 0; i < width; i++) coin(start + i, height * TILE - 58 - Math.sin((i + 0.5) / width * Math.PI) * 26)
      spot(start + (width - 1) / 2, height * TILE - 126, 1)
      if (random() < 0.4) height = Math.min(10, height + 1)
      lay(4)
    },
    hogs() {
      const start = col()
      lay(8)
      spot(start + 3, height * TILE - 122, 0)
      const count = level >= 4 && random() < 0.6 ? 2 : 1
      for (let i = 0; i < count; i++) made.critters.push({ kind: 'hog', x: (start + 5 + i * 2) * TILE, y: height * TILE })
    },
    bee() {
      const start = col()
      lay(7)
      // High enough that running underneath is always safe. Jumping at it is the gamble.
      made.critters.push({ kind: 'bee', x: (start + 4) * TILE, y: height * TILE - 78 })
      coin(start + 4, height * TILE - 128)
      // Bounce off the bee to get up there.
      spot(start + 4, height * TILE - 164, 3)
    },
    frogs() {
      const start = col()
      lay(9)
      made.critters.push({ kind: 'frog', x: (start + 6) * TILE, y: height * TILE })
      coin(start + 3, height * TILE - 40)
      spot(start + 5, height * TILE - 124, 0)
    },
    crow() {
      const start = col()
      lay(9)
      made.critters.push({ kind: 'crow', x: (start + 5) * TILE, y: height * TILE - 100 })
      for (let i = 3; i < 7; i += 3) coin(start + i, height * TILE - 24)
      spot(start + 5, height * TILE - 130, 2)
    },
    spikes() {
      lay(2)
      const width = level >= 4 && random() < 0.5 ? 2 : 1
      for (let i = 0; i < width; i++) made.spikes.add(col() + i)
      for (let i = 0; i < width; i++) coin(col() + i, height * TILE - 72)
      spot(col() + (width - 1) / 2, height * TILE - 124, 1)
      lay(width + 3)
    },
    blocks() {
      const start = col()
      const width = pick(3, 5)
      lay(width + 5)
      const special = pick(0, width - 1)
      const chance = random()
      const gift: Gift = chance < 0.3 ? 'shield' : chance < 0.45 ? 'star' : chance < 0.57 ? 'heart' : 'coin'
      for (let i = 0; i < width; i++) {
        made.blocks.push({ col: start + 2 + i, row: height - 3, gift: i === special ? gift : random() < 0.25 ? 'coin' : undefined })
        if (random() < 0.5) coin(start + 2 + i, (height - 3) * TILE - 22)
      }
      // A golden acorn may hide inside an ordinary-looking block.
      const hide = made.blocks.length - width + pick(0, width - 1)
      if (hide !== made.blocks.length - width + special) spot(made.blocks[hide]!.col, (height - 3) * TILE, 2, hide)
    },
    ledges() {
      const gap = level >= 4 && random() < 0.5 ? 2 : 1
      lay(3)
      const start = col()
      lay(gap * 3 + 4, ROWS)
      for (let i = 0; i < 2; i++) {
        const c = start + gap + i * (gap + 2)
        const row = height - (i && random() < 0.5 ? 2 : 1)
        made.ledges.push({ col: c, row, width: 2 })
        coin(c, row * TILE - 20)
        coin(c + 1, row * TILE - 20)
        if (i) spot(c + 0.5, row * TILE - 104, 2)
      }
      lay(4)
    },
    spring() {
      const start = col()
      lay(9)
      made.springs.add(start + 2)
      made.ledges.push({ col: start + 4, row: height - 5, width: 4 })
      for (let i = 0; i < 4; i++) coin(start + 4 + i, (height - 5) * TILE - 20)
      spot(start + 6, (height - 5) * TILE - 92, 4)
    },
    lift() {
      lay(3)
      const start = col()
      const width = 7
      lay(width, ROWS)
      made.lifts.push({ from: start * TILE, to: (start + width - 2) * TILE, y: height * TILE, width: TILE * 2, rate: 1.2 + Math.min(0.6, level * 0.06), phase: random() * Math.PI * 2 })
      coin(start + 3, height * TILE - 56)
      spot(start + 3, height * TILE - 120, 1)
      lay(4)
    },
  }

  const boss = level % BOSS_EVERY === 0
  const menu: [string, number][] = [
    ['frogs', level >= 2 ? 2 : 0], ['crow', level >= 3 ? 1.5 : 0],
    ['run', 2], ['step', 2], ['pit', 3], ['hogs', 3], ['blocks', 2], ['spikes', level >= 2 ? 2 : 1],
    ['spring', 1], ['bee', level >= 2 ? 2 : 0], ['ledges', level >= 2 ? 2 : 0], ['lift', level >= 3 ? 1.5 : 0],
  ]
  const total = menu.reduce((sum, [, weight]) => sum + weight, 0)
  const length = boss ? 44 : 66 + Math.min(level, 8) * 8
  lay(7)
  let last = ''
  // The very first course opens on safe ground, so there is time to find the controls.
  if (level === 1) { chunks.run!(); last = 'run' }
  // New critters introduce themselves early in their first course.
  if (level === 2) { chunks.frogs!(); last = 'frogs' }
  if (level === 3) { chunks.crow!(); last = 'crow' }
  while (col() < length) {
    let spin = random() * total
    const name = menu.find(([, weight]) => (spin -= weight) < 0)?.[0] ?? 'run'
    // Two of the same in a row reads as a mistake.
    if (name === last) continue
    // Stepping off a spring's high ledge lands blind, so what follows must be solid ground.
    if (last === 'spring' && ['pit', 'spikes', 'ledges', 'lift'].includes(name)) continue
    last = name
    chunks[name]!()
    if (!boss && !made.checkpoint && col() > length / 2) {
      made.checkpoint = (col() + 1) * TILE
      lay(3)
    }
  }
  if (boss) {
    lay(3)
    made.checkpoint = (col() - 1.5) * TILE
    const start = col()
    lay(16)
    made.arena = { from: start * TILE, to: col() * TILE, y: height * TILE }
    coin(start + 4, height * TILE - 90)
    coin(start + 11, height * TILE - 90)
  }
  lay(4)
  made.goal = (col() + 1) * TILE
  lay(9)
  made.cols = col()
  made.time = Math.round(made.goal / RUN * Math.max(1.7, 3.4 - level * 0.18)) + made.lifts.length * 4 + (boss ? 30 : 0)
  // One golden acorn from each third of the course, preferring the trickier spots.
  const free = spots.filter(item => !made.arena || item.x < made.arena.from)
  const chosen: typeof spots = []
  const best = (list: typeof spots) => list.filter(item => !chosen.some(other => Math.abs(other.x - item.x) < TILE * 6))
    .sort((a, b) => b.rank - a.rank)[0]
  for (let third = 0; third < 3; third++) {
    const found = best(free.filter(item => Math.floor(item.x / (made.goal / 3)) === third)) ?? best(free)
    if (found) chosen.push(found)
  }
  for (const item of chosen.sort((a, b) => a.x - b.x)) {
    if (item.block !== undefined) made.blocks[item.block]!.gift = 'gold'
    made.golds.push({ x: item.x, y: item.y, ...(item.block !== undefined && { block: item.block }) })
  }
  if (cache.size > 8) cache.clear()
  cache.set(key, made)
  return made
}

export const levelOf = (run: Run) => buildLevel(run.seed, run.level)

export function liftX(lift: Lift, clock: number): number {
  return lift.from + (lift.to - lift.from) * (0.5 - 0.5 * Math.cos(clock * lift.rate + lift.phase))
}

function arrive(run: Run): void {
  const level = levelOf(run)
  Object.assign(run, {
    x: TILE * 2.5, y: level.ground[2]! * TILE, vx: 0, vy: 0, facing: 1, grounded: true, jumping: false, coyote: 0, buffer: 0,
    taken: [], used: [], golds: [], version: COURSES,
    foes: level.critters.map(critter => ({ x: critter.x, y: critter.y, dir: -1 as const, gone: false, vy: 0, wait: 0.8 })),
    boss: level.arena ? { x: level.arena.to - 90, dir: -1, hp: 3 + Math.min(2, Math.floor(run.level / 12)), state: 'walk', t: 1.8 } : null,
    backX: TILE * 2.5, backY: level.ground[2]! * TILE, far: 2, check: false, time: level.time, clock: 0, clear: 0, combo: 0,
  })
}

/** A run saved on an older course layout keeps its score and hearts and restarts its course. */
export function refresh(run: Run): Run {
  if (run.version !== COURSES) arrive(run)
  return run
}

export function startRun(random: () => number = roll): Run {
  const run = { seed: Math.floor(random() * 1e9), level: 1, lives: 3, score: 0, acorns: 0, shield: false, star: 0, safe: 0, over: false } as Run
  arrive(run)
  return run
}

/** Ground or a block fills this tile. */
export function solid(level: Level, col: number, row: number): boolean {
  if (col < 0) return true
  if (row >= (level.ground[Math.min(col, level.cols - 1)] ?? ROWS) && row < ROWS) return true
  return level.blocks.some(block => block.col === col && block.row === row)
}

function hurt(run: Run, events: Event[]): void {
  if (run.safe > 0 || run.star > 0 || run.over) return
  if (run.shield) {
    run.shield = false
    run.safe = 1.3
    events.push({ type: 'block' })
    return
  }
  run.lives--
  run.safe = 1.7
  run.vy = -300
  run.grounded = run.jumping = false
  events.push({ type: 'hurt' })
  end(run, events)
}

function end(run: Run, events: Event[]): void {
  if (run.lives > 0 || run.over) return
  run.over = true
  events.push({ type: 'over' })
}

function gather(run: Run, points: number, events: Event[]): void {
  run.acorns++
  run.score += points
  if (run.acorns % TREAT) return
  const heart = run.lives < 3
  if (heart) run.lives++
  else run.score += 250
  events.push({ type: 'treat', heart })
}

function give(run: Run, gift: Gift, events: Event[]): void {
  if (gift === 'coin') gather(run, 20, events)
  else if (gift === 'shield') run.shield = true
  else if (gift === 'star') run.star = 8
  else if (gift === 'gold') return
  else if (run.lives < 3) run.lives++
  else run.score += 200
}

function find(run: Run, index: number, x: number, y: number, events: Event[]): void {
  if (index < 0 || run.golds.includes(index)) return
  run.golds.push(index)
  run.score += 300
  events.push({ type: 'gold', x, y, found: run.golds.length })
  if (run.golds.length < 3) return
  run.score += 1000
  run.lives = Math.min(3, run.lives + 1)
  events.push({ type: 'secrets' })
}

/** The Badger King stalks, rears up, charges and ends up dizzy against the wall. */
function reign(run: Run, level: Level, dt: number, events: Event[]): void {
  const boss = run.boss
  const arena = level.arena
  if (!boss || !arena || boss.state === 'gone' || run.x < arena.from - 40) return
  const low = arena.from + BOSS_HALF + 20
  const high = arena.to - BOSS_HALF - 4
  const toward = run.x > boss.x ? 1 : -1
  boss.t -= dt
  if (boss.state === 'walk') {
    boss.dir = toward
    boss.x += toward * 34 * dt
  } else if (boss.state === 'charge') {
    boss.x += boss.dir * Math.min(250, 185 + run.level * 5) * dt
  } else if (boss.state === 'hurt' && boss.t > 0.5) {
    boss.x += boss.dir * 170 * dt
  }
  if (boss.x < low || boss.x > high) {
    boss.x = Math.max(low, Math.min(high, boss.x))
    if (boss.state === 'charge') boss.t = 0
  }
  if (boss.t > 0) return
  if (boss.state === 'walk') Object.assign(boss, { state: 'rear', t: Math.max(0.45, 0.8 - run.level * 0.02) })
  else if (boss.state === 'rear') {
    Object.assign(boss, { state: 'charge', t: 1.6, dir: toward })
    events.push({ type: 'charge' })
  } else if (boss.state === 'charge') Object.assign(boss, { state: 'dizzy', t: 1.7 })
  else Object.assign(boss, { state: 'walk', t: 1.5 })
}

function duel(run: Run, events: Event[]): void {
  const boss = run.boss
  const arena = levelOf(run).arena
  if (!boss || !arena || boss.state === 'gone') return
  const top = arena.y - BOSS_TALL
  // Each hit needs a fresh jump from the ground, so bouncing in place never counts twice.
  if (run.grounded && run.safe <= 0) boss.armed = true
  if (Math.abs(run.x - boss.x) > HALF + BOSS_HALF || run.y < top) return
  if (run.vy > 0 && run.y < top + 18) {
    // A fox knocked flying by a charge falls past him rather than stomping.
    if (run.safe > 0 && run.star <= 0) return
    run.vy = -440
    run.jumping = false
    run.y = top
    if (boss.state === 'hurt' || boss.armed === false) return
    boss.armed = false
    boss.hp--
    run.score += 200
    events.push({ type: 'bossHit', x: boss.x, y: top, hp: boss.hp })
    // He skids out from under the fox, turning the other way if a wall is in reach.
    const away = run.x < boss.x ? 1 : -1
    const room = away > 0 ? arena.to - BOSS_HALF - boss.x : boss.x - arena.from - BOSS_HALF
    if (boss.hp > 0) return void Object.assign(boss, { state: 'hurt', t: 1, dir: room > 90 ? away : -away })
    const bonus = 1000 + run.level * 100
    boss.state = 'gone'
    run.score += bonus
    run.lives = Math.min(3, run.lives + 1)
    events.push({ type: 'bossDown', x: boss.x, y: top, bonus })
  } else if (boss.state !== 'dizzy' && boss.state !== 'hurt' && run.safe <= 0) {
    boss.armed = false
    hurt(run, events)
  }
}

function walk(run: Run, level: Level, dt: number): void {
  const speed = 38 + Math.min(52, run.level * 5)
  level.critters.forEach((critter, i) => {
    const foe = run.foes[i]!
    // Critters wait until the fox is close enough to see them.
    if (foe.gone || Math.abs(foe.x - run.x) > 420) return
    if (critter.kind === 'crow') {
      // Circles overhead, then dips to where a standing fox would be.
      foe.x = critter.x + Math.sin(run.clock * 0.9 + i) * 70
      foe.y = critter.y + Math.max(0, Math.sin(run.clock * 1.8 + i)) ** 3 * 76
      foe.dir = Math.cos(run.clock * 0.9 + i) > 0 ? 1 : -1
      return
    }
    if (critter.kind === 'frog') {
      const ground = critter.y
      if (foe.y < ground || foe.vy! < 0) {
        foe.vy! += GRAVITY * dt
        foe.y = Math.min(ground, foe.y + foe.vy! * dt)
        foe.x += foe.dir * 100 * dt
        if (foe.y === ground) Object.assign(foe, { vy: 0, wait: 1.1 })
        return
      }
      foe.wait! -= dt
      if (foe.wait! > 0) return
      // Only hop when there is solid ground to land on.
      const landing = Math.floor((foe.x + foe.dir * 56) / TILE)
      const clear = [landing - 1, landing].every(col => col > 0 && level.ground[col] === ground / TILE && !level.spikes.has(col) && !level.springs.has(col))
      if (clear) foe.vy = -390
      else Object.assign(foe, { dir: -foe.dir, wait: 0.4 })
      return
    }
    if (critter.kind === 'bee') {
      foe.x = critter.x + Math.sin(run.clock * 1.3 + i) * 34
      foe.y = critter.y + Math.sin(run.clock * 2.6 + i) * 26
      return
    }
    const next = foe.x + foe.dir * speed * dt
    const ahead = Math.floor((next + foe.dir * 11) / TILE)
    const row = Math.round(foe.y / TILE)
    if (ahead < 1 || (level.ground[ahead] ?? ROWS) !== row || level.spikes.has(ahead) || level.springs.has(ahead)) foe.dir = foe.dir === 1 ? -1 : 1
    else foe.x = next
  })
}

function move(run: Run, input: Input, dt: number, events: Event[]): void {
  const level = levelOf(run)
  const before = run.clock
  run.clock += dt

  const target = (Number(input.right) - Number(input.left)) * RUN
  const pull = (run.grounded ? 1500 : 1100) * dt
  run.vx += Math.max(-pull, Math.min(pull, target - run.vx))
  if (target) run.facing = target > 0 ? 1 : -1

  run.coyote = run.grounded ? COYOTE : Math.max(0, run.coyote - dt)
  run.buffer = Math.max(0, run.buffer - dt)
  if (run.buffer > 0 && run.coyote > 0) {
    run.vy = -JUMP
    run.jumping = true
    run.grounded = false
    run.buffer = run.coyote = 0
    events.push({ type: 'jump' })
  }
  // Letting go early makes a shorter hop.
  if (run.jumping && !input.jump && run.vy < -450) run.vy = -450
  if (run.vy >= 0) run.jumping = false

  // Ride a moving platform.
  if (run.grounded) {
    const lift = level.lifts.find(item => Math.abs(run.y - item.y) < 1 && run.x + HALF > liftX(item, before) && run.x - HALF < liftX(item, before) + item.width)
    if (lift) run.x += liftX(lift, run.clock) - liftX(lift, before)
  }

  run.x = Math.max(HALF, run.x + run.vx * dt)
  // The way out stays shut while the Badger King is standing.
  if (level.arena && run.boss && run.boss.state !== 'gone') run.x = Math.min(run.x, level.arena.to - HALF)
  const side = run.vx > 0 ? Math.floor((run.x + HALF) / TILE) : Math.floor((run.x - HALF) / TILE)
  for (let row = Math.floor((run.y - TALL) / TILE); row <= Math.floor((run.y - 0.5) / TILE); row++) {
    if (!solid(level, side, row)) continue
    const out = run.x > (side + 0.5) * TILE ? (side + 1) * TILE + HALF : side * TILE - HALF
    run.x = out
    run.vx = 0
    break
  }

  const was = run.y
  run.vy = Math.min(MAX_FALL, run.vy + GRAVITY * dt)
  run.y += run.vy * dt
  run.grounded = false
  const left = Math.floor((run.x - HALF + 1) / TILE)
  const right = Math.floor((run.x + HALF - 1) / TILE)
  if (run.vy >= 0) {
    let floor = Infinity
    const row = Math.floor(run.y / TILE)
    for (let col = left; col <= right; col++) if (solid(level, col, row) && was <= row * TILE + 1) floor = row * TILE
    for (const ledge of level.ledges) {
      const top = ledge.row * TILE
      if (was <= top + 1 && run.y >= top && right >= ledge.col && left < ledge.col + ledge.width) floor = Math.min(floor, top)
    }
    for (const lift of level.lifts) {
      const x = liftX(lift, run.clock)
      if (was <= lift.y + 1 && run.y >= lift.y && run.x + HALF > x && run.x - HALF < x + lift.width) floor = Math.min(floor, lift.y)
    }
    if (floor <= run.y) {
      run.y = floor
      run.vy = 0
      run.grounded = true
      run.combo = 0
    }
  } else {
    const row = Math.floor((run.y - TALL) / TILE)
    const middle = Math.floor(run.x / TILE)
    const hit = [middle, left, right].find(col => solid(level, col, row))
    if (hit !== undefined) {
      run.y = (row + 1) * TILE + TALL
      run.vy = 0
      run.jumping = false
      const index = level.blocks.findIndex(block => block.col === hit && block.row === row)
      if (index >= 0) {
        const gift = run.used.includes(index) ? undefined : level.blocks[index]!.gift
        if (gift) {
          run.used.push(index)
          give(run, gift, events)
          if (gift === 'gold') find(run, level.golds.findIndex(gold => gold.block === index), (hit + 0.5) * TILE, row * TILE - 20, events)
        }
        events.push({ type: 'bump', x: (hit + 0.5) * TILE, y: row * TILE, gift })
      }
    }
  }

  const column = Math.floor(run.x / TILE)
  if (run.grounded && level.springs.has(column) && run.y === level.ground[column]! * TILE) {
    run.vy = -SPRING
    run.grounded = run.jumping = false
    events.push({ type: 'spring' })
  }
  for (let col = left; col <= right; col++) {
    if (level.spikes.has(col) && run.y > level.ground[col]! * TILE - 8 && Math.abs(run.x - (col + 0.5) * TILE) < HALF + 9) hurt(run, events)
  }

  // Remember the last roomy patch of ground.
  if (run.grounded && run.safe <= 0 && [-3, -2, -1, 0, 1, 2, 3].every(d => level.ground[column + d] === run.y / TILE && !level.spikes.has(column + d))) {
    run.backX = run.x
    run.backY = run.y
  }

  if (run.y > HEIGHT + 60) {
    run.shield = false
    run.lives--
    events.push({ type: 'fall' })
    Object.assign(run, { x: run.backX, y: run.backY, vx: 0, vy: 0, grounded: true, safe: 1.7 })
    end(run, events)
  }
}

function meet(run: Run, events: Event[]): void {
  const level = levelOf(run)
  level.coins.forEach((coin, i) => {
    if (Math.abs(coin.x - run.x) < 18 && coin.y > run.y - TALL - 12 && coin.y < run.y + 10 && !run.taken.includes(i)) {
      run.taken.push(i)
      events.push({ type: 'coin', x: coin.x, y: coin.y })
      gather(run, 10, events)
    }
  })
  level.golds.forEach((gold, i) => {
    if (gold.block === undefined && Math.abs(gold.x - run.x) < 22 && gold.y > run.y - TALL - 16 && gold.y < run.y + 12) find(run, i, gold.x, gold.y, events)
  })
  duel(run, events)
  level.critters.forEach((critter, i) => {
    const foe = run.foes[i]!
    // Walkers stand on their feet; fliers are measured from their middle.
    const grounded = critter.kind === 'hog' || critter.kind === 'frog'
    const tall = critter.kind === 'frog' ? 24 : grounded ? 20 : 18
    const middle = grounded ? foe.y - tall / 2 : foe.y
    if (foe.gone || Math.abs(foe.x - run.x) > HALF + 11) return
    if (run.y < middle - tall / 2 || run.y - TALL > middle + tall / 2) return
    // Coming down on a critter's head beats it.
    const stomp = run.vy > 0 && run.y < middle + 4
    if (!stomp && run.star <= 0) return hurt(run, events)
    foe.gone = true
    run.combo++
    const gained = 50 * Math.min(5, run.combo)
    run.score += gained
    if (stomp) {
      run.vy = -360
      run.jumping = false
      run.y = Math.min(run.y, middle - tall / 2)
    }
    events.push({ type: 'stomp', x: foe.x, y: middle, gained, combo: run.combo })
  })
}

function tick(run: Run, input: Input, dt: number, events: Event[]): void {
  const level = levelOf(run)
  if (run.clear > 0) {
    run.clear = Math.max(0, run.clear - dt)
    run.clock += dt
    if (!run.clear) {
      run.level++
      arrive(run)
      events.push({ type: 'level', level: run.level })
    }
    return
  }
  run.safe = Math.max(0, run.safe - dt)
  run.star = Math.max(0, run.star - dt)
  move(run, input, dt, events)
  if (run.over) return
  walk(run, level, dt)
  reign(run, level, dt, events)
  meet(run, events)
  if (run.over) return

  const column = Math.floor(run.x / TILE)
  if (column > run.far) {
    run.score += (column - run.far) * 2
    run.far = column
  }
  if (!run.check && run.x >= level.checkpoint && run.grounded) {
    run.check = true
    run.backX = run.x
    run.backY = run.y
    events.push({ type: 'check' })
  }
  if (run.x >= level.goal) {
    const bonus = 200 + run.level * 50 + Math.ceil(run.time) * 3
    run.score += bonus
    run.lives = Math.min(3, run.lives + 1)
    run.clear = CLEAR_TIME
    run.vx = run.vy = 0
    events.push({ type: 'clear', level: run.level, bonus })
    return
  }
  run.time -= dt
  if (run.time <= 0) {
    run.lives--
    run.time = 30
    events.push({ type: 'late' })
    end(run, events)
  }
}

/** Advance the run in place. */
export function step(run: Run, input: Input, dt: number): Event[] {
  const events: Event[] = []
  if (input.press) run.buffer = BUFFER
  // Small slices keep a fast fall from passing through thin platforms.
  const slices = Math.max(1, Math.ceil(dt / (1 / 120) - 1e-6))
  for (let i = 0; i < slices && !run.over; i++) tick(run, input, dt / slices, events)
  return events
}
