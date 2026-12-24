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
  boss: { hp: 150, size: 50, points: 1500 },
}

export const WEAPONS = ['blaster', 'laser', 'seeker'] as const
export type Weapon = typeof WEAPONS[number]
export type DropKind = 'power' | 'drone' | 'shield' | 'bomb' | 'heart' | Weapon
/** One mothership per sky: the Mothership, the Jellyfish, the Crab and the Crystal Fortress. */
export const bossStyle = (stage: number) => (stage - 1) % 4
export const BOSS_NAMES = ['Mothership', 'Star Jelly', 'Iron Crab', 'Crystal Fortress']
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
export interface Bolt {
  x: number
  y: number
  vy: number
  /** Laser bolts pass through; seeker missiles steer. Plain blaster bolts have no kind. */
  kind?: 'laser' | 'seeker'
  vx?: number
  dmg?: number
  /** Foes a laser has already burned through. */
  hits?: number[]
  life?: number
}
export interface Shot { x: number; y: number; vx: number; vy: number }
export interface Drop { x: number; y: number; kind: DropKind; age: number }

export interface Run {
  x: number
  y: number
  lives: number
  power: number
  drones: number
  shield: boolean
  weapon: Weapon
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

export function startRun(weapon: Weapon = 'blaster'): Run {
  return {
    x: 70, y: H / 2, lives: 3, power: 1, drones: 0, shield: false, weapon, bombs: 2, score: 0, chain: 0, chainTime: 0,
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
    ...WEAPONS.filter(weapon => weapon !== run.weapon).map(weapon => [weapon, 0.9] as [DropKind, number]),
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

const shotSpeed = (stage: number) => 100 + stage * 18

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
  } else steerBoss(run, foe, dt, random)
}

function fire(run: Run, x: number, y: number, angle: number, speed: number): void {
  run.shots.push({ x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed })
}

function escorts(run: Run, foe: Foe): void {
  // Shooting down both escorts leaves a capsule, so a weakened ship can rebuild mid-fight.
  const group = run.nextId
  run.groups[group] = 2
  for (const way of [-1, 1]) add(run, 'dart', foe.x, Math.max(60, Math.min(H - 60, foe.y + way * 90)), { group })
}

function steerBoss(run: Run, foe: Foe, dt: number, random: () => number): void {
  const stage = run.stage
  const style = bossStyle(stage)
  const speed = shotSpeed(stage)
  const beat = Math.floor(foe.age / 3.5)
  let rest = 284
  if (style === 1) foe.y = H / 2 + Math.sin(foe.age * 0.6) * 130 + Math.sin(foe.age * 2.2) * 14
  else if (style === 2) {
    // The crab follows the ship's height, and lunges every so often.
    const phase = foe.age % 10
    foe.y += Math.max(-55 * dt, Math.min(55 * dt, run.y - foe.y))
    foe.y = Math.max(90, Math.min(H - 90, foe.y))
    if (foe.age > 5 && phase > 7 && phase < 8.4) rest = 150
  } else if (style === 3) foe.y = H / 2 + Math.sin(foe.age * 0.5) * 90
  else foe.y = H / 2 + Math.sin(foe.age * 0.75) * 165
  foe.x += (rest - foe.x) * Math.min(1, dt * (rest < 200 ? 2.6 : 0.9))
  if (foe.wait > 0 || foe.x > W - 20) return

  if (style === 1) {
    if (beat % 3 === 2) {
      escorts(run, foe)
      foe.wait = 3
    } else if (beat % 3 === 1) {
      for (const spread of [-0.5, -0.17, 0.17, 0.5]) aim(run, foe, spread)
      foe.wait = 1.1
    } else {
      // Rings of bubbles; the gaps between them are wide enough to slip through.
      const count = Math.min(18, 11 + stage)
      const twist = beat * 0.2 + foe.age
      for (let i = 0; i < count; i++) fire(run, foe.x - 20, foe.y, twist + i / count * Math.PI * 2, speed * 0.8)
      foe.wait = 1.6
    }
  } else if (style === 2) {
    if (beat % 3 === 2) {
      for (const spread of [-0.22, 0, 0.22]) aim(run, foe, spread)
      foe.wait = 0.9
    } else {
      // Twin claw streams: stay between the lanes or outside them.
      for (const way of [-1, 1]) fire(run, foe.x - 40, foe.y + way * 64, Math.PI, speed * 1.25)
      foe.wait = 0.34
    }
  } else if (style === 3) {
    if (beat % 3 === 2) {
      for (const spread of [-0.4, -0.2, 0, 0.2, 0.4]) aim(run, foe, spread)
      foe.wait = 1.2
    } else {
      // A sweeping spray that fans up and down the left side.
      fire(run, foe.x - 34, foe.y, Math.PI + Math.sin(foe.age * 2.1) * 1.15, speed)
      foe.wait = 0.2
    }
  } else {
    // The mothership takes turns: a wide fan, quick aimed bolts, then escorts.
    const turn = Math.floor(foe.age / 3) % 3
    if (turn === 0) {
      const count = Math.min(11, 4 + stage)
      for (let i = 0; i < count; i++) fire(run, foe.x - 30, foe.y, Math.PI + (i / (count - 1) - 0.5) * 1.9, speed)
      foe.wait = stage === 1 ? 1.6 : 1.35
    } else if (turn === 1) {
      aim(run, foe, (random() - 0.5) * 0.2)
      foe.wait = stage === 1 ? 0.6 : 0.42
    } else {
      escorts(run, foe)
      foe.wait = 3
    }
  }
}

/** The weapons differ in shape: a spread of bolts, a piercing beam, or missiles that chase. */
function volley(run: Run): void {
  const nose = run.x + 18
  if (run.weapon === 'laser') {
    run.cool += 0.18
    run.bolts.push({ x: nose + 12, y: run.y, vy: 0, kind: 'laser', dmg: [1.3, 2.3, 3.4, 4.6][run.power - 1]!, hits: [] })
  } else if (run.weapon === 'seeker') {
    run.cool += 0.32
    const count = run.power + 1
    for (let i = 0; i < count; i++) run.bolts.push({ x: run.x, y: run.y, vx: 150, vy: (i - (count - 1) / 2) * 120, kind: 'seeker', life: 2.2 })
  } else {
    run.cool += FIRE_EVERY
    const spread = [[[0, 0]], [[-7, 0], [7, 0]], [[0, 0], [-4, -95], [4, 95]], [[-7, 0], [7, 0], [0, 0], [-6, -150], [6, 150]]][run.power - 1]!
    for (const [dy, vy] of spread) run.bolts.push({ x: nose, y: run.y + dy!, vy: vy! })
  }
  for (const drone of drones(run)) run.bolts.push({ x: drone.x + 8, y: drone.y, vy: 0 })
}

function fly(run: Run, bolt: Bolt, dt: number): void {
  if (bolt.kind !== 'seeker') {
    bolt.x += (bolt.kind === 'laser' ? 720 : 540) * dt
    bolt.y += bolt.vy * dt
    return
  }
  let target: Foe | undefined
  let near = Infinity
  for (const foe of run.foes) {
    if (foe.age < 0 || foe.x > W || foe.x < bolt.x - 30) continue
    const gap = Math.hypot(foe.x - bolt.x, foe.y - bolt.y)
    if (gap < near) [target, near] = [foe, gap]
  }
  const angle = target ? Math.atan2(target.y - bolt.y, target.x - bolt.x) : 0
  const turn = Math.min(1, dt * 8)
  bolt.vx! += (Math.cos(angle) * 430 - bolt.vx!) * turn
  bolt.vy += (Math.sin(angle) * 430 - bolt.vy) * turn
  bolt.x += bolt.vx! * dt
  bolt.y += bolt.vy * dt
  bolt.life! -= dt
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
  if (run.cool <= 0) volley(run)

  run.time += dt
  const boss = bossOf(run)
  if (!boss) {
    run.spawn -= dt
    if (run.time >= BOSS_AT) {
      add(run, 'boss', W + 70, H / 2, { wait: 2 })
      events.push({ type: 'boss' })
    } else if (run.spawn <= 0 && run.time < BOSS_AT - 3) {
      wave(run, random)
      run.spawn += Math.max(0.8, 2.75 - run.stage * 0.25)
    }
  }

  for (const foe of [...run.foes]) steerFoe(run, foe, dt, random)

  for (const bolt of run.bolts) fly(run, bolt, dt)
  const strike = (foe: Foe, bolt: Bolt) => {
    foe.hp -= bolt.dmg ?? 1
    if (foe.hp > 0) events.push({ type: 'spark', x: bolt.x, y: bolt.y })
    else {
      run.foes.splice(run.foes.indexOf(foe), 1)
      destroy(run, foe, events, random)
    }
  }
  run.bolts = run.bolts.filter(bolt => {
    if (bolt.x > W + 10 || bolt.x < -20 || bolt.y < -30 || bolt.y > H + 30 || (bolt.life !== undefined && bolt.life <= 0)) return false
    const reach = bolt.kind === 'laser' ? 3 + run.power : 4
    const touching = (item: Foe) => item.age >= 0 && item.x < W + 6 && Math.hypot(item.x - bolt.x, item.y - bolt.y) < FOES[item.kind].size + reach
    if (bolt.kind === 'laser') {
      for (const foe of run.foes.filter(item => !bolt.hits!.includes(item.id) && touching(item))) {
        bolt.hits!.push(foe.id)
        strike(foe, bolt)
      }
      return true
    }
    const foe = run.foes.find(touching)
    if (foe) strike(foe, bolt)
    return !foe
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
    else if ((WEAPONS as readonly string[]).includes(drop.kind) && run.weapon !== drop.kind) run.weapon = drop.kind as Weapon
    else run.score += bonus = 300
    events.push({ type: 'pickup', kind: drop.kind, x: drop.x, y: drop.y, bonus })
    return false
  })
  return events
}
