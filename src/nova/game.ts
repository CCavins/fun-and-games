import { random as roll } from '../slot.ts'

export const W = 360
export const H = 540
export const SHIP_R = 8
/** Enemy fire only counts when it touches the dot drawn at the ship's heart. */
export const DOT_R = 4
export const SHOT_R = 5
export const MAX_POWER = 4
export const MAX_DRONES = 2
export const MAX_BOMBS = 3
const FIRE_EVERY = 0.17
const BOSS_AT = 34
/** The farthest right the ship may fly. */
const REACH = 250

export type FoeKind = 'dart' | 'charger' | 'turret' | 'rock' | 'pebble' | 'gunship' | 'carrier' | 'boss'
export const FOES: Record<FoeKind, { hp: number; size: number; points: number }> = {
  dart: { hp: 1, size: 13, points: 20 },
  charger: { hp: 2, size: 13, points: 30 },
  turret: { hp: 7, size: 18, points: 60 },
  rock: { hp: 8, size: 25, points: 40 },
  pebble: { hp: 2, size: 13, points: 15 },
  carrier: { hp: 4, size: 18, points: 50 },
  gunship: { hp: 34, size: 30, points: 250 },
  boss: { hp: 170, size: 50, points: 1500 },
}

export type DropKind = 'power' | 'drone' | 'shield' | 'bomb' | 'heart'
export interface Foe {
  id: number
  kind: FoeKind
  x: number
  y: number
  hp: number
  max: number
  /** The line a weaving foe follows, or the sideways drift of the others. */
  base: number
  age: number
  /** Seconds until it next fires. */
  wait: number
  /** Formations that are wiped out leave a capsule. 0 for loners. */
  group: number
}
export interface Bolt { x: number; y: number; vy: number }
export interface Shot { x: number; y: number; vx: number; vy: number }
export interface Drop { x: number; y: number; kind: DropKind; age: number }

export interface Run {
  x: number
  y: number
  lives: number
  power: number
  drones: number
  shield: boolean
  bombs: number
  score: number
  chain: number
  chainTime: number
  safe: number
  cool: number
  bolts: Bolt[]
  shots: Shot[]
  foes: Foe[]
  drops: Drop[]
  /** Members still flying in each formation. */
  groups: Record<string, number>
  nextId: number
  stage: number
  /** Seconds into the stage. */
  time: number
  spawn: number
  over: boolean
}

export type Event =
  | { type: 'spark'; x: number; y: number }
  | { type: 'boom'; x: number; y: number; size: number; points: number }
  | { type: 'pickup'; kind: DropKind; x: number; y: number; bonus: number }
  | { type: 'block' | 'boss' | 'bomb' | 'over' }
  | { type: 'hurt'; lost: 'drone' | 'power' | null }
  | { type: 'stage'; stage: number; bonus: number }

export function startRun(): Run {
  return {
    x: 70, y: H / 2, lives: 3, power: 1, drones: 0, shield: false, bombs: 2, score: 0, chain: 0, chainTime: 0,
    safe: 1.5, cool: 0, bolts: [], shots: [], foes: [], drops: [], groups: {}, nextId: 1, stage: 1, time: 0, spawn: 1.2, over: false,
  }
}

export const multiplier = (run: Run) => Math.min(4, 1 + Math.floor(run.chain / 8))

export const bossOf = (run: Run) => run.foes.find(foe => foe.kind === 'boss')

/** Where each wingman drone flies. */
export function drones(run: Run): { x: number; y: number }[] {
  return Array.from({ length: run.drones }, (_, i) => ({ x: run.x - 14, y: run.y + (i ? 36 : -36) }))
}

function add(run: Run, kind: FoeKind, x: number, y: number, extra: Partial<Foe> = {}): Foe {
  const hp = Math.round(FOES[kind].hp * (kind === 'boss' ? 1 + 0.55 * (run.stage - 1) : 1 + 0.22 * (run.stage - 1)))
  const foe: Foe = { id: run.nextId++, kind, x, y, hp, max: hp, base: y, age: 0, wait: 1.4, group: 0, ...extra }
  run.foes.push(foe)
  return foe
}

function wave(run: Run, random: () => number): void {
  const at = 60 + random() * (H - 120)
  // A new pilot's first waves are darts, which do not shoot yet and leave a capsule when wiped out.
  const pick = run.stage === 1 && run.time < 8 ? 0 : random()
  if (pick < 0.3) {
    const group = run.nextId
    run.groups[group] = 5
    for (let i = 0; i < 5; i++) add(run, 'dart', W + 20 + i * 38, at, { group, age: -i * 0.22 })
  } else if (pick < 0.46) {
    for (let i = 0; i < 3; i++) {
      const y = 50 + random() * (H - 100)
      const x = W + 20 + i * 60
      // Chargers aim at where the ship is now and hold that line.
      add(run, 'charger', x, y, { base: Math.max(-90, Math.min(90, (run.y - y) / ((x - run.x) / 210))) })
    }
  } else if (pick < 0.62) {
    add(run, 'turret', W + 25, at)
    if (run.stage > 1 && random() < 0.6) add(run, 'turret', W + 90, H - at)
  } else if (pick < 0.78) {
    for (let i = 0; i < 2; i++) add(run, 'rock', W + 30 + i * 80, 50 + random() * (H - 100), { base: random() * 60 - 30 })
  } else if (pick < 0.9 || run.stage < 2) add(run, 'carrier', W + 20, at)
  else add(run, 'gunship', W + 40, at)
}

function prize(run: Run, random: () => number): DropKind {
  const menu: [DropKind, number][] = [
    ['power', run.power < MAX_POWER ? 5 : 0.6], ['drone', run.drones < MAX_DRONES ? 3 : 0], ['shield', run.shield ? 0 : 2],
    ['bomb', run.bombs < MAX_BOMBS ? 1.5 : 0], ['heart', run.lives < 3 ? 1.5 : 0],
  ]
  let spin = random() * menu.reduce((sum, [, weight]) => sum + weight, 0)
  return menu.find(([, weight]) => (spin -= weight) < 0)?.[0] ?? 'power'
}

function destroy(run: Run, foe: Foe, events: Event[], random: () => number): void {
  const { size, points } = FOES[foe.kind]
  run.chain++
  run.chainTime = 2.4
  const gained = points * multiplier(run)
  run.score += gained
  events.push({ type: 'boom', x: foe.x, y: foe.y, size, points: gained })
  if (foe.group) {
    run.groups[foe.group] = (run.groups[foe.group] ?? 0) - 1
    if (run.groups[foe.group] === 0) run.drops.push({ x: foe.x, y: foe.y, kind: prize(run, random), age: 0 })
  }
  if (foe.kind === 'carrier' || foe.kind === 'gunship') run.drops.push({ x: foe.x, y: foe.y, kind: prize(run, random), age: 0 })
  if (foe.kind === 'rock') for (const way of [-1, 1]) add(run, 'pebble', foe.x, foe.y + way * 14, { base: way * 70 })
  if (foe.kind === 'boss') {
    const bonus = 500 * run.stage
    run.score += bonus
    run.drops.push({ x: foe.x, y: foe.y, kind: run.lives < 3 ? 'heart' : prize(run, random), age: 0 })
    run.bombs = Math.min(MAX_BOMBS, run.bombs + 1)
    run.shots = []
    run.stage++
    run.time = 0
    run.spawn = 2.2
    events.push({ type: 'stage', stage: run.stage, bonus })
  }
}

function hit(run: Run, events: Event[]): boolean {
  if (run.safe > 0 || run.over) return false
  if (run.shield) {
    run.shield = false
    run.safe = 1.3
    events.push({ type: 'block' })
    return true
  }
  run.lives--
  // A wingman takes the blow if there is one, so a single hit never strips both upgrades.
  const lost = run.drones ? 'drone' : run.power > 1 ? 'power' : null
  if (lost === 'drone') run.drones--
  else if (lost) run.power--
  run.safe = 2.2
  run.chain = 0
  run.shots = run.shots.filter(shot => Math.hypot(shot.x - run.x, shot.y - run.y) > 110)
  events.push({ type: 'hurt', lost })
  if (run.lives <= 0) {
    run.over = true
    events.push({ type: 'over' })
  }
  return true
}

export function bomb(run: Run, random: () => number = roll): Event[] {
  if (run.over || run.bombs <= 0) return []
  // A bomb is never wasted on an empty sky.
  if (!run.shots.length && !run.foes.some(foe => foe.x <= W + 10)) return []
  run.bombs--
  run.shots = []
  run.safe = Math.max(run.safe, 1)
  const events: Event[] = [{ type: 'bomb' }]
  for (const foe of [...run.foes]) {
    if (foe.x > W + 10) continue
    foe.hp -= foe.kind === 'boss' ? Math.ceil(foe.max / 4) : 30
    if (foe.hp <= 0) {
      run.foes.splice(run.foes.indexOf(foe), 1)
      destroy(run, foe, events, random)
    }
  }
  return events
}

const shotSpeed = (stage: number) => 112 + stage * 16

function aim(run: Run, foe: Foe, spread = 0): void {
  const angle = Math.atan2(run.y - foe.y, run.x - foe.x) + spread
  const speed = shotSpeed(run.stage)
  run.shots.push({ x: foe.x - 10, y: foe.y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed })
}

function steerFoe(run: Run, foe: Foe, dt: number, random: () => number): void {
  foe.age += dt
  if (foe.age < 0) return
  const stage = run.stage
  const rate = 1 + 0.13 * (stage - 1)
  const armed = foe.x < W - 12 && foe.x > run.x + 45
  foe.wait -= dt * rate
  if (foe.kind === 'dart') {
    foe.x -= (118 + stage * 7) * dt
    foe.y = foe.base + Math.sin(foe.age * 3.2) * 42
    if (stage > 2 && foe.wait <= 0 && armed) {
      aim(run, foe)
      foe.wait = 4
    }
  } else if (foe.kind === 'charger') {
    foe.x -= (205 + stage * 9) * dt
    foe.y += foe.base * dt
  } else if (foe.kind === 'turret') {
    foe.x -= 46 * dt
    if (foe.wait <= 0 && armed) {
      aim(run, foe)
      foe.wait = 2.1
    }
  } else if (foe.kind === 'rock' || foe.kind === 'pebble') {
    foe.x -= (foe.kind === 'rock' ? 66 : 92) * dt
    foe.y += foe.base * dt
    if (foe.y < 20 || foe.y > H - 20) foe.base = -foe.base
    foe.y = Math.max(20, Math.min(H - 20, foe.y))
  } else if (foe.kind === 'carrier') {
    foe.x -= 84 * dt
    foe.y = foe.base + Math.sin(foe.age * 2) * 28
  } else if (foe.kind === 'gunship') {
    if (foe.age < 9) foe.x += (282 - foe.x) * Math.min(1, dt * 1.6)
    else foe.x -= 90 * dt
    foe.y = foe.base + Math.sin(foe.age * 1.3) * 48
    if (foe.wait <= 0 && armed) {
      for (const spread of [-0.28, 0, 0.28]) aim(run, foe, spread)
      foe.wait = 2.2
    }
  } else {
    foe.x += (284 - foe.x) * Math.min(1, dt * 0.9)
    foe.y = H / 2 + Math.sin(foe.age * 0.75) * 165
    if (foe.wait > 0 || foe.x > W - 20) return
    // The mothership takes turns: a wide fan, quick aimed bolts, then escorts.
    const turn = Math.floor(foe.age / 3) % 3
    if (turn === 0) {
      const count = Math.min(11, 5 + stage)
      for (let i = 0; i < count; i++) {
        const angle = Math.PI + (i / (count - 1) - 0.5) * 1.9
        run.shots.push({ x: foe.x - 30, y: foe.y, vx: Math.cos(angle) * shotSpeed(stage), vy: Math.sin(angle) * shotSpeed(stage) })
      }
      foe.wait = 1.35
    } else if (turn === 1) {
      aim(run, foe, (random() - 0.5) * 0.2)
      foe.wait = 0.42
    } else {
      // Shooting down both escorts leaves a capsule, so a weakened ship can rebuild mid-fight.
      const group = run.nextId
      run.groups[group] = 2
      for (const way of [-1, 1]) add(run, 'dart', foe.x, Math.max(60, Math.min(H - 60, foe.y + way * 90)), { group })
      foe.wait = 3
    }
  }
}

/** Advance the run in place. `move` is how far the player wants the ship to travel. */
export function step(run: Run, move: { dx: number; dy: number }, dt: number, random: () => number = roll): Event[] {
  if (run.over) return []
  const events: Event[] = []
  const far = Math.hypot(move.dx, move.dy)
  const pace = far > 560 * dt ? 560 * dt / far : 1
  run.x = Math.max(18, Math.min(REACH, run.x + move.dx * pace))
  run.y = Math.max(20, Math.min(H - 20, run.y + move.dy * pace))
  run.safe = Math.max(0, run.safe - dt)
  run.chainTime = Math.max(0, run.chainTime - dt)
  if (!run.chainTime) run.chain = 0

  run.cool -= dt
  if (run.cool <= 0) {
    run.cool += FIRE_EVERY
    const nose = run.x + 18
    const spread = [[[0, 0]], [[-7, 0], [7, 0]], [[0, 0], [-4, -95], [4, 95]], [[-7, 0], [7, 0], [0, 0], [-6, -150], [6, 150]]][run.power - 1]!
    for (const [dy, vy] of spread) run.bolts.push({ x: nose, y: run.y + dy!, vy: vy! })
    for (const drone of drones(run)) run.bolts.push({ x: drone.x + 8, y: drone.y, vy: 0 })
  }

  run.time += dt
  const boss = bossOf(run)
  if (!boss) {
    run.spawn -= dt
    if (run.time >= BOSS_AT) {
      add(run, 'boss', W + 70, H / 2, { wait: 2 })
      events.push({ type: 'boss' })
    } else if (run.spawn <= 0 && run.time < BOSS_AT - 3) {
      wave(run, random)
      run.spawn += Math.max(0.8, 2.45 - run.stage * 0.2)
    }
  }

  for (const foe of [...run.foes]) steerFoe(run, foe, dt, random)

  for (const bolt of run.bolts) {
    bolt.x += 540 * dt
    bolt.y += bolt.vy * dt
  }
  run.bolts = run.bolts.filter(bolt => {
    if (bolt.x > W + 10 || bolt.y < -10 || bolt.y > H + 10) return false
    const foe = run.foes.find(item => item.age >= 0 && item.x < W + 6 && Math.hypot(item.x - bolt.x, item.y - bolt.y) < FOES[item.kind].size + 4)
    if (!foe) return true
    foe.hp--
    if (foe.hp > 0) events.push({ type: 'spark', x: bolt.x, y: bolt.y })
    else {
      run.foes.splice(run.foes.indexOf(foe), 1)
      destroy(run, foe, events, random)
    }
    return false
  })

  for (const shot of run.shots) {
    shot.x += shot.vx * dt
    shot.y += shot.vy * dt
  }
  run.shots = run.shots.filter(shot => shot.x > -10 && shot.x < W + 10 && shot.y > -10 && shot.y < H + 10)
  for (const shot of [...run.shots]) {
    if (Math.hypot(shot.x - run.x, shot.y - run.y) < DOT_R + SHOT_R && hit(run, events)) run.shots = run.shots.filter(item => item !== shot)
  }
  for (const foe of [...run.foes]) {
    if (foe.age < 0 || Math.hypot(foe.x - run.x, foe.y - run.y) >= FOES[foe.kind].size * 0.8 + SHIP_R) continue
    if (hit(run, events) && foe.kind !== 'boss' && foe.kind !== 'gunship') {
      run.foes.splice(run.foes.indexOf(foe), 1)
      destroy(run, foe, events, random)
    }
  }
  run.foes = run.foes.filter(foe => foe.x > -60 && foe.y > -60 && foe.y < H + 60)
  const flying = new Set(run.foes.map(foe => String(foe.group)))
  for (const group of Object.keys(run.groups)) if (!flying.has(group)) delete run.groups[group]

  run.drops = run.drops.filter(drop => {
    drop.age += dt
    drop.x -= 46 * dt
    drop.y += Math.sin(drop.age * 3) * 22 * dt
    // Capsules slide toward a ship that gets close.
    const gap = Math.hypot(run.x - drop.x, run.y - drop.y)
    if (gap < 64 && gap > 1) {
      drop.x += (run.x - drop.x) / gap * 190 * dt
      drop.y += (run.y - drop.y) / gap * 190 * dt
    }
    if (gap >= 24) return drop.x > -20
    let bonus = 0
    if (drop.kind === 'power' && run.power < MAX_POWER) run.power++
    else if (drop.kind === 'drone' && run.drones < MAX_DRONES) run.drones++
    else if (drop.kind === 'shield' && !run.shield) run.shield = true
    else if (drop.kind === 'bomb' && run.bombs < MAX_BOMBS) run.bombs++
    else if (drop.kind === 'heart' && run.lives < 3) run.lives++
    else run.score += bonus = 300
    events.push({ type: 'pickup', kind: drop.kind, x: drop.x, y: drop.y, bonus })
    return false
  })
  return events
}
