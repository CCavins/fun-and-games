import { random as roll } from '../slot.ts'

/** The battlefield is one long lane: castle on the left, enemy camp on the right. */
export const FIELD = 2000
export const CASTLE = 120
export const CAMP = 1930
export const OUTPOSTS = [560, 1000, 1440]
export const MAX_ALLIES = 12
/** The wall of the enemy camp, which troops march up to and attack. */
export const GATE = CAMP - 62
const FRONT = GATE - 16
/** The camp's archers cover the ground in front of it. */
const COVER = 290
const CAPTURE = 2.4

/** What a shot at the camp aims for. Units count up from 1. */
const CAMP_ID = 0

export type TroopKind = 'soldier' | 'archer' | 'shield' | 'mage'
export type EnemyKind = 'raider' | 'brute' | 'climber' | 'flyer' | 'ram' | 'boss'
export type Ability = 'slam' | 'rally'

interface Stats {
  hp: number
  damage: number
  /** Seconds between attacks. */
  rate: number
  range: number
  speed: number
}

export const TROOPS: Record<TroopKind, Stats & { name: string; cost: number; cooldown: number; tip: string }> = {
  soldier: { name: 'Soldier', cost: 30, cooldown: 1.2, hp: 70, damage: 12, rate: 0.75, range: 34, speed: 62, tip: 'Cheap and quick' },
  archer: { name: 'Archer', cost: 50, cooldown: 2.2, hp: 42, damage: 13, rate: 1.0, range: 210, speed: 54, tip: 'Double damage to flyers' },
  shield: { name: 'Shield', cost: 65, cooldown: 3.5, hp: 230, damage: 8, rate: 1.0, range: 34, speed: 44, tip: 'Holds the line' },
  mage: { name: 'Mage', cost: 95, cooldown: 5, hp: 48, damage: 24, rate: 1.7, range: 180, speed: 46, tip: 'Hits groups, breaks armor' },
}
export const TROOP_ORDER: TroopKind[] = ['soldier', 'archer', 'shield', 'mage']

export const ENEMIES: Record<EnemyKind, Stats & { points: number; siege: number; bounty: number }> = {
  raider: { hp: 48, damage: 9, rate: 0.9, range: 32, speed: 48, siege: 9, points: 10, bounty: 4 },
  brute: { hp: 150, damage: 15, rate: 1.3, range: 36, speed: 32, siege: 16, points: 25, bounty: 8 },
  climber: { hp: 38, damage: 7, rate: 0.7, range: 30, speed: 88, siege: 12, points: 15, bounty: 5 },
  flyer: { hp: 40, damage: 8, rate: 1.1, range: 60, speed: 60, siege: 8, points: 20, bounty: 6 },
  ram: { hp: 330, damage: 0, rate: 2.2, range: 40, speed: 24, siege: 60, points: 45, bounty: 14 },
  boss: { hp: 900, damage: 34, rate: 1.7, range: 60, speed: 22, siege: 60, points: 250, bounty: 60 },
}

export interface Unit {
  id: number
  kind: TroopKind | EnemyKind | 'hero'
  x: number
  hp: number
  max: number
  /** Seconds until the next attack. */
  wait: number
  /** Drawing only: seconds left in the current swing, and since last hit. */
  swing: number
  hurt: number
  stun: number
  moving: boolean
  facing: 1 | -1
}

export interface Shot { id: number; from: number; x: number; to: number; target: number; damage: number; kind: 'arrow' | 'bolt'; high: boolean; /** Fired from the enemy camp. */ foe?: boolean }
export interface Outpost { x: number; owner: 'none' | 'ally' | 'enemy'; hold: number }

export interface Mods {
  hp: number
  damage: number
  income: number
  heroDamage: number
  heroRegen: number
  cooldown: number
  archers: number
  splash: number
  thorns: number
  bounty: number
}

export interface Run {
  phase: 'battle' | 'pick' | 'over'
  wave: number
  time: number
  nextId: number
  castle: number
  castleMax: number
  /** Health of the enemy camp. At zero it lies in ruins until the next wave. */
  camp: number
  campMax: number
  razed: number
  supplies: number
  hero: Unit & { move: -1 | 0 | 1; goal: number | null; down: number; slam: number; rally: number; /** Seconds until a slam lands. */ leap?: number }
  allies: Unit[]
  foes: Unit[]
  shots: Shot[]
  outposts: Outpost[]
  ready: Record<TroopKind, number>
  queue: { kind: EnemyKind; at: number }[]
  clock: number
  rallied: number
  mods: Mods
  picks: string[]
  offers: string[]
  kills: number
  score: number
}

export type Event =
  | { type: 'hit'; x: number; damage: number; foe: boolean; high?: boolean }
  | { type: 'death'; x: number; kind: Unit['kind']; foe: boolean }
  | { type: 'castle'; damage: number }
  | { type: 'camp'; damage: number }
  | { type: 'raze'; bonus: number }
  | { type: 'capture'; x: number; owner: Outpost['owner'] }
  | { type: 'blast'; x: number; radius: number }
  | { type: 'wave'; wave: number }
  | { type: 'clear'; wave: number; bonus: number }
  | { type: 'slam'; x: number }
  | { type: 'heroDown' } | { type: 'heroUp' } | { type: 'over' }

export const UPGRADES: Record<string, { name: string; text: string; group: 'Castle' | 'Troops' | 'Hero'; apply(run: Run): void }> = {
  walls: { name: 'Thicker walls', text: '+80 castle health, fully repaired by 80', group: 'Castle', apply: run => { run.castleMax += 80; run.castle = Math.min(run.castleMax, run.castle + 80) } },
  repair: { name: 'Master masons', text: 'Repair half the castle now', group: 'Castle', apply: run => { run.castle = Math.min(run.castleMax, run.castle + run.castleMax / 2) } },
  granary: { name: 'Granary', text: '+25% supplies', group: 'Castle', apply: run => { run.mods.income += 0.25 } },
  towers: { name: 'Wall archers', text: 'Your castle shoots nearby enemies', group: 'Castle', apply: run => { run.mods.archers += 1 } },
  armor: { name: 'Better armor', text: '+25% troop health', group: 'Troops', apply: run => { run.mods.hp += 0.25 } },
  blades: { name: 'Sharper blades', text: '+20% troop damage', group: 'Troops', apply: run => { run.mods.damage += 0.2 } },
  drill: { name: 'Drill sergeant', text: 'Troops are ready 20% sooner', group: 'Troops', apply: run => { run.mods.cooldown *= 0.8 } },
  storm: { name: 'Bigger blasts', text: '+35% mage blast size', group: 'Troops', apply: run => { run.mods.splash += 0.35 } },
  thorns: { name: 'Spiked shields', text: 'Shield bearers hurt whoever hits them', group: 'Troops', apply: run => { run.mods.thorns += 6 } },
  sword: { name: 'Hero’s blade', text: '+35% hero damage', group: 'Hero', apply: run => { run.mods.heroDamage += 0.35 } },
  heart: { name: 'Hero’s heart', text: '+90 hero health, and heals over time', group: 'Hero', apply: run => { run.hero.max += 90; run.hero.hp += 90; run.mods.heroRegen += 3 } },
  spoils: { name: 'Spoils of war', text: '+50% supplies from defeated enemies', group: 'Hero', apply: run => { run.mods.bounty += 0.5 } },
}

function unit(id: number, kind: Unit['kind'], x: number, hp: number, facing: 1 | -1): Unit {
  return { id, kind, x, hp, max: hp, wait: 0.2, swing: 0, hurt: 0, stun: 0, moving: false, facing }
}

export function startRun(random: () => number = roll): Run {
  const run: Run = {
    phase: 'battle', wave: 1, time: 0, nextId: 2, castle: 300, castleMax: 300, camp: campHealth(0), campMax: campHealth(0), razed: 0, supplies: 70,
    hero: { ...unit(1, 'hero', 330, 220, 1), move: 0, goal: null, down: 0, slam: 0, rally: 0 },
    allies: [], foes: [], shots: [],
    outposts: OUTPOSTS.map(x => ({ x, owner: 'none', hold: 0 })),
    ready: { soldier: 0, archer: 0, shield: 0, mage: 0 },
    queue: [], clock: 0, rallied: 0,
    mods: { hp: 1, damage: 1, income: 1, heroDamage: 1, heroRegen: 0, cooldown: 1, archers: 0, splash: 1, thorns: 0, bounty: 1 },
    picks: [], offers: [], kills: 0, score: 0,
  }
  run.queue = waveQueue(1, random)
  return run
}

/** Each camp you destroy is replaced by a stronger one. */
export function campHealth(razed: number): number {
  return Math.round(900 * 1.6 ** razed)
}

export function toughness(wave: number): number {
  return 1.2 + (wave - 1) * 0.36 + Math.max(0, wave - 6) ** 2 * 0.02
}

/** Each wave spends a budget on enemies that unlock over time, arriving in clumps. */
export function waveQueue(wave: number, random: () => number = roll): Run['queue'] {
  const cost: Record<Exclude<EnemyKind, 'boss'>, number> = { raider: 10, climber: 13, flyer: 16, brute: 26, ram: 46 }
  const pool: (keyof typeof cost)[] = ['raider', 'raider', 'raider']
  if (wave >= 2) pool.push('climber', 'climber', 'flyer')
  if (wave >= 3) pool.push('brute', 'raider')
  if (wave >= 4) pool.push('flyer', 'climber')
  if (wave >= 6) pool.push('ram', 'climber', 'brute')
  let budget = 100 + wave * 45 + wave * wave
  const queue: Run['queue'] = []
  let at = 1.5
  if (wave % 5 === 0) {
    queue.push({ kind: 'boss', at: 9 })
    budget *= 0.62
  }
  while (budget > 0) {
    const kind = pool[Math.min(pool.length - 1, Math.floor(random() * pool.length))]
    const clump = kind === 'raider' || kind === 'climber' ? 1 + Math.floor(random() * Math.min(4, 1 + wave / 3)) : 1
    for (let i = 0; i < clump && budget > 0; i++) {
      queue.push({ kind, at })
      budget -= cost[kind]
      at += 0.45
    }
    at += Math.max(0.9, 2.3 - wave * 0.06) * (0.6 + random() * 0.8)
  }
  return queue.sort((a, b) => a.at - b.at)
}

export function income(run: Run): number {
  const held = run.outposts.filter(post => post.owner === 'ally').length
  return (5 + held * 1.7) * run.mods.income
}

export function canSend(run: Run, kind: TroopKind): boolean {
  return run.phase === 'battle' && run.ready[kind] <= 0 && run.supplies >= TROOPS[kind].cost && run.allies.length < MAX_ALLIES
}

// The run is one mutable simulation, stepped at a fixed rate by the screen.
export function send(run: Run, kind: TroopKind): boolean {
  if (!canSend(run, kind)) return false
  const stats = TROOPS[kind]
  run.supplies -= stats.cost
  run.ready[kind] = stats.cooldown * run.mods.cooldown
  run.allies.push(unit(run.nextId++, kind, CASTLE + 30, Math.round(stats.hp * run.mods.hp), 1))
  return true
}

export const SLAM = { cooldown: 9, leap: 0.32, radius: 135, damage: 46 }
export const RALLY = { cooldown: 18, time: 6 }

export function useAbility(run: Run, ability: Ability, events: Event[] = []): boolean {
  const { hero } = run
  if (run.phase !== 'battle' || hero.down > 0 || hero.leap || hero[ability] > 0) return false
  if (ability === 'slam') {
    hero.slam = SLAM.cooldown
    hero.leap = SLAM.leap
  } else {
    hero.rally = RALLY.cooldown
    run.rallied = RALLY.time
    for (const ally of run.allies) ally.hp = Math.min(ally.max, ally.hp + ally.max * 0.3)
    hero.hp = Math.min(hero.max, hero.hp + hero.max * 0.3)
    events.push({ type: 'blast', x: hero.x, radius: 220 })
  }
  return true
}

/** The hero comes down from the leap and everyone nearby feels it. */
function land(run: Run, events: Event[]): void {
  const { hero } = run
  events.push({ type: 'slam', x: hero.x }, { type: 'blast', x: hero.x, radius: SLAM.radius })
  for (const foe of [...run.foes]) {
    if (Math.abs(foe.x - hero.x) > SLAM.radius || foe.kind === 'flyer') continue
    foe.stun = foe.kind === 'boss' ? 0.5 : 1.4
    if (foe.kind !== 'boss' && foe.kind !== 'ram') foe.x = Math.min(CAMP, foe.x + 34)
    strike(run, foe, SLAM.damage * run.mods.heroDamage, events)
  }
  if (GATE - hero.x <= SLAM.radius) batter(run, SLAM.damage * run.mods.heroDamage, events)
}

function strike(run: Run, foe: Unit, damage: number, events: Event[]): void {
  if (foe.hp <= 0) return
  foe.hp -= damage
  foe.hurt = 0.16
  events.push({ type: 'hit', x: foe.x, damage: Math.round(damage), foe: true, high: foe.kind === 'flyer' })
  if (foe.hp > 0) return
  const stats = ENEMIES[foe.kind as EnemyKind]
  run.kills++
  run.score += stats.points
  run.supplies = Math.min(300, run.supplies + stats.bounty * run.mods.bounty)
  events.push({ type: 'death', x: foe.x, kind: foe.kind, foe: true })
}

/** Hit the enemy camp. When it falls, no more enemies come this wave. */
function batter(run: Run, damage: number, events: Event[]): void {
  if (run.camp <= 0) return
  run.camp = Math.max(0, run.camp - damage)
  events.push({ type: 'camp', damage: Math.round(damage) })
  if (run.camp > 0) return
  run.razed++
  run.queue = []
  const bonus = 300 * run.razed
  run.score += bonus
  run.supplies = Math.min(300, run.supplies + 60)
  events.push({ type: 'raze', bonus })
}

function wound(run: Run, target: Unit, attacker: Unit | null, damage: number, events: Event[]): void {
  if (target.hp <= 0) return
  target.hp -= damage
  target.hurt = 0.16
  events.push({ type: 'hit', x: target.x, damage: Math.round(damage), foe: false })
  if (attacker && target.kind === 'shield' && run.mods.thorns) strike(run, attacker, run.mods.thorns, events)
  if (target.hp > 0) return
  events.push({ type: 'death', x: target.x, kind: target.kind, foe: false })
  if (target === run.hero) {
    run.hero.down = 7
    run.hero.move = 0
    run.hero.goal = null
    events.push({ type: 'heroDown' })
  }
}

/** Armor halves ordinary hits on brutes and rams; magic and the hero ignore it. */
export function damageTo(kind: EnemyKind, by: Unit['kind'], damage: number): number {
  if (by === 'archer' && kind === 'flyer') return damage * 2
  if ((kind === 'brute' || kind === 'ram') && (by === 'soldier' || by === 'archer' || by === 'shield')) return damage * 0.55
  if (kind === 'climber' && by === 'soldier') return damage * 1.35
  return damage
}

const canReach = (kind: Unit['kind'], foe: Unit) => foe.kind !== 'flyer' || kind === 'archer' || kind === 'mage' || kind === 'hero'

function nearest(units: Unit[], x: number, range: number, ok: (unit: Unit) => boolean): Unit | null {
  let best: Unit | null = null
  let gap = range
  for (const other of units) {
    const distance = Math.abs(other.x - x)
    if (other.hp > 0 && distance <= gap && ok(other)) {
      best = other
      gap = distance
    }
  }
  return best
}

export function step(run: Run, dt: number, random: () => number = roll): Event[] {
  const events: Event[] = []
  if (run.phase !== 'battle') return events
  const { hero } = run
  run.time += dt
  run.clock += dt
  run.rallied = Math.max(0, run.rallied - dt)
  run.supplies = Math.min(300, run.supplies + income(run) * dt)
  for (const kind of TROOP_ORDER) run.ready[kind] = Math.max(0, run.ready[kind] - dt)
  hero.slam = Math.max(0, hero.slam - dt)
  hero.rally = Math.max(0, hero.rally - dt)

  const hard = toughness(run.wave)
  while (run.queue.length && run.queue[0].at <= run.clock) {
    const { kind } = run.queue.shift()!
    run.foes.push(unit(run.nextId++, kind, CAMP - random() * 20, Math.round(ENEMIES[kind].hp * hard), -1))
    if (kind === 'boss') events.push({ type: 'wave', wave: run.wave })
  }

  const boost = run.rallied > 0 ? 1.4 : 1
  stepHero(run, dt, boost, events)

  // Everyone gets a place in line, so a crowd spreads out instead of stacking.
  const melee = run.allies.filter(ally => ally.kind === 'soldier' || ally.kind === 'shield').sort((a, b) => b.x - a.x)
  const ranged = run.allies.filter(ally => ally.kind === 'archer' || ally.kind === 'mage').sort((a, b) => b.x - a.x)
  const lead = Math.min(FRONT, Math.max(melee[0]?.x ?? 0, hero.down > 0 ? 0 : hero.x, CASTLE + 200))
  const place = new Map<Unit, number>()
  melee.forEach((ally, i) => place.set(ally, FRONT - i * (lead > GATE - 150 ? 13 : 26)))
  ranged.forEach((ally, i) => place.set(ally, lead - 56 - i * 24))

  for (const ally of run.allies) {
    tick(ally, dt)
    const stats = TROOPS[ally.kind as TroopKind]
    const target = nearest(run.foes, ally.x, stats.range, foe => canReach(ally.kind, foe))
    ally.moving = false
    if (target) {
      ally.facing = target.x < ally.x ? -1 : 1
      if (ally.wait > 0) continue
      ally.wait = stats.rate / boost
      ally.swing = 0.3
      const damage = stats.damage * run.mods.damage * boost
      if (ally.kind === 'archer' || ally.kind === 'mage') {
        run.shots.push({ id: run.nextId++, from: ally.x, x: ally.x, to: target.x, target: target.id, damage, kind: ally.kind === 'mage' ? 'bolt' : 'arrow', high: target.kind === 'flyer' })
      } else strike(run, target, damageTo(target.kind as EnemyKind, ally.kind, damage), events)
      continue
    }
    const shoots = ally.kind === 'archer' || ally.kind === 'mage'
    // Melee troops crowd the wall, so a few ranks can reach it together.
    if (run.camp > 0 && GATE - ally.x <= (shoots ? stats.range : 80) && !nearest(run.foes, ally.x, 90, foe => canReach(ally.kind, foe))) {
      ally.facing = 1
      if (ally.wait <= 0) {
        ally.wait = stats.rate / boost
        ally.swing = 0.3
        const damage = stats.damage * run.mods.damage * boost
        if (shoots) run.shots.push({ id: run.nextId++, from: ally.x, x: ally.x, to: GATE, target: CAMP_ID, damage, kind: ally.kind === 'mage' ? 'bolt' : 'arrow', high: false })
        else batter(run, damage, events)
      }
      if (shoots || GATE - ally.x < 34) continue
    }
    // Break the line to meet an enemy that comes close.
    const close = ally.kind === 'soldier' || ally.kind === 'shield' ? nearest(run.foes, ally.x, 150, foe => canReach(ally.kind, foe)) : null
    const goal = close ? close.x - stats.range * 0.7 : place.get(ally)!
    const gap = goal - ally.x
    if (gap > 3 || (close && gap < -3)) {
      ally.facing = gap > 0 ? 1 : -1
      ally.x += ally.facing * Math.min(Math.abs(gap), stats.speed * boost * dt)
      ally.moving = true
    }
  }

  for (const foe of run.foes) {
    if (foe.hp <= 0) continue
    tick(foe, dt)
    if (foe.stun > 0) {
      foe.stun -= dt
      foe.moving = false
      continue
    }
    const kind = foe.kind as EnemyKind
    const stats = ENEMIES[kind]
    // Climbers slip past troops for the wall. Rams ignore everyone.
    const blockers = kind === 'ram' ? [] : kind === 'climber' ? run.allies.filter(ally => ally.kind === 'shield') : run.allies
    let target = nearest(blockers, foe.x, stats.range, ally => ally.x <= foe.x + 14)
    if (!target && kind !== 'ram' && kind !== 'climber' && hero.down <= 0 && Math.abs(hero.x - foe.x) <= stats.range) target = hero
    foe.moving = false
    if (target) {
      if (foe.wait > 0) continue
      foe.wait = stats.rate
      foe.swing = 0.3
      const damage = stats.damage * (0.75 + hard * 0.25)
      if (kind === 'boss') {
        events.push({ type: 'blast', x: foe.x - 40, radius: 80 })
        for (const ally of run.allies) if (Math.abs(ally.x - foe.x) < 95) wound(run, ally, foe, damage, events)
        if (hero.down <= 0 && Math.abs(hero.x - foe.x) < 95) wound(run, hero, foe, damage, events)
      } else wound(run, target, foe, damage, events)
    } else if (foe.x - CASTLE <= stats.range) {
      if (foe.wait > 0) continue
      foe.wait = stats.rate
      foe.swing = 0.3
      const damage = Math.round(stats.siege * (0.75 + hard * 0.25))
      run.castle = Math.max(0, run.castle - damage)
      events.push({ type: 'castle', damage })
    } else {
      foe.x -= stats.speed * dt
      foe.moving = true
    }
  }

  stepShots(run, dt, events)
  stepCastle(run, dt, events)
  stepCamp(run, dt, hard)
  stepOutposts(run, dt, events)
  run.allies = run.allies.filter(ally => ally.hp > 0)
  run.foes = run.foes.filter(foe => foe.hp > 0)

  if (run.castle <= 0) {
    run.phase = 'over'
    events.push({ type: 'over' })
  } else if (!run.queue.length && !run.foes.length) {
    const bonus = 40 + run.wave * 20 + run.outposts.filter(post => post.owner === 'ally').length * 15
    run.score += bonus
    run.phase = 'pick'
    run.offers = offer(run, random)
    run.shots = []
    events.push({ type: 'clear', wave: run.wave, bonus })
  }
  return events
}

function tick(unit: Unit, dt: number): void {
  unit.wait = Math.max(0, unit.wait - dt)
  unit.swing = Math.max(0, unit.swing - dt)
  unit.hurt = Math.max(0, unit.hurt - dt)
}

function stepHero(run: Run, dt: number, boost: number, events: Event[]): void {
  const { hero } = run
  tick(hero, dt)
  if (hero.down > 0) {
    hero.leap = 0
    hero.down -= dt
    if (hero.down <= 0) {
      hero.down = 0
      hero.hp = hero.max
      hero.x = CASTLE + 70
      events.push({ type: 'heroUp' })
    }
    return
  }
  hero.hp = Math.min(hero.max, hero.hp + (run.mods.heroRegen + (hero.x < CASTLE + 160 ? 14 : 1)) * dt)
  let dir = hero.move
  if (!dir && hero.goal !== null) {
    if (Math.abs(hero.goal - hero.x) < 6) hero.goal = null
    else dir = hero.goal > hero.x ? 1 : -1
  }
  hero.moving = dir !== 0
  if (dir) {
    hero.facing = dir
    hero.x = Math.min(FRONT, Math.max(CASTLE + 40, hero.x + dir * 150 * dt))
  }
  if (hero.leap) {
    hero.leap = Math.max(0, hero.leap - dt)
    if (!hero.leap) land(run, events)
    return
  }
  const target = nearest(run.foes, hero.x, 62, () => true)
  if (!target && run.camp > 0 && GATE - hero.x <= 62 && hero.wait <= 0 && !dir) {
    hero.facing = 1
    hero.wait = 0.55 / boost
    hero.swing = 0.3
    batter(run, 17 * run.mods.heroDamage * boost, events)
  }
  if (!target || hero.wait > 0) return
  if (!dir) hero.facing = target.x < hero.x ? -1 : 1
  hero.wait = 0.55 / boost
  hero.swing = 0.3
  strike(run, target, 17 * run.mods.heroDamage * boost, events)
}

function stepShots(run: Run, dt: number, events: Event[]): void {
  const flying: Shot[] = []
  for (const shot of run.shots) {
    if (shot.foe) {
      const target = [run.hero, ...run.allies].find(unit => unit.id === shot.target && unit.hp > 0)
      if (target) shot.to = target.x
      const pace = 380 * dt
      if (Math.abs(shot.to - shot.x) > pace) {
        shot.x += Math.sign(shot.to - shot.x) * pace
        flying.push(shot)
      } else if (target && (target !== run.hero || run.hero.down <= 0)) wound(run, target, null, shot.damage, events)
      continue
    }
    const target = run.foes.find(foe => foe.id === shot.target && foe.hp > 0)
    if (target) shot.to = target.x
    const pace = (shot.kind === 'arrow' ? 430 : 300) * dt
    if (Math.abs(shot.to - shot.x) > pace) {
      shot.x += Math.sign(shot.to - shot.x) * pace
      flying.push(shot)
      continue
    }
    if (shot.target === CAMP_ID) batter(run, shot.damage, events)
    if (shot.kind === 'bolt') {
      const radius = 62 * run.mods.splash
      events.push({ type: 'blast', x: shot.to, radius })
      for (const foe of run.foes) if (Math.abs(foe.x - shot.to) <= radius) strike(run, foe, damageTo(foe.kind as EnemyKind, 'mage', shot.damage), events)
    } else if (target) strike(run, target, damageTo(target.kind as EnemyKind, 'archer', shot.damage), events)
  }
  run.shots = flying
}

function stepCastle(run: Run, dt: number, events: Event[]): void {
  if (!run.mods.archers) return
  // One volley a second, spread across the clock without extra saved state.
  if (Math.floor(run.time) === Math.floor(run.time - dt)) return
  for (let i = 0; i < run.mods.archers; i++) {
    const target = nearest(run.foes, CASTLE, 330, () => true)
    if (target) strike(run, target, damageTo(target.kind as EnemyKind, 'archer', 13), events)
  }
}

/** The camp shoots back at whoever is closest. */
function stepCamp(run: Run, dt: number, hard: number): void {
  const beat = (time: number) => Math.floor(time / 1.1)
  if (run.camp <= 0 || beat(run.time) === beat(run.time - dt)) return
  const target = nearest(run.hero.down > 0 ? run.allies : [run.hero, ...run.allies], GATE, COVER, () => true)
  if (target) run.shots.push({ id: run.nextId++, from: GATE, x: GATE, to: target.x, target: target.id, damage: Math.round(11 * (0.6 + hard * 0.4)), kind: 'arrow', high: false, foe: true })
}

function stepOutposts(run: Run, dt: number, events: Event[]): void {
  const { hero } = run
  for (const post of run.outposts) {
    const near = (unit: Unit) => unit.hp > 0 && Math.abs(unit.x - post.x) < 70
    const ours = run.allies.some(near) || (hero.down <= 0 && near(hero))
    const theirs = run.foes.some(foe => foe.kind !== 'flyer' && foe.kind !== 'ram' && near(foe))
    if (ours === theirs) continue
    const side = ours ? 1 : -1
    if (post.owner === (ours ? 'ally' : 'enemy') && Math.abs(post.hold) >= 1) continue
    post.hold = Math.max(-1, Math.min(1, post.hold + side * dt / CAPTURE))
    const owner = post.hold >= 1 ? 'ally' : post.hold <= -1 ? 'enemy' : post.owner === 'ally' && post.hold > 0 ? 'ally' : post.owner === 'enemy' && post.hold < 0 ? 'enemy' : 'none'
    if (owner !== post.owner) {
      post.owner = owner
      if (owner !== 'none') events.push({ type: 'capture', x: post.x, owner })
    }
  }
}

/** One choice from each group, so every offer is a real decision. */
function offer(run: Run, random: () => number): string[] {
  return (['Castle', 'Troops', 'Hero'] as const).map(group => {
    const ids = Object.keys(UPGRADES).filter(id => UPGRADES[id].group === group && (id !== 'repair' || run.castle < run.castleMax * 0.75))
    return ids[Math.min(ids.length - 1, Math.floor(random() * ids.length))]
  })
}

export function pick(run: Run, id: string, random: () => number = roll): boolean {
  if (run.phase !== 'pick' || !run.offers.includes(id)) return false
  UPGRADES[id].apply(run)
  run.picks.push(id)
  run.offers = []
  run.wave++
  run.clock = 0
  run.queue = waveQueue(run.wave, random)
  run.castle = Math.min(run.castleMax, run.castle + 25)
  if (run.camp <= 0) {
    // A stronger camp goes up, and the army regroups for the next push.
    run.camp = run.campMax = campHealth(run.razed)
    run.allies.forEach((ally, i) => { ally.x = Math.min(ally.x, OUTPOSTS[0] - 40 - i * 20) })
    run.hero.x = Math.min(run.hero.x, OUTPOSTS[0])
    run.hero.goal = null
  }
  run.phase = 'battle'
  return true
}
