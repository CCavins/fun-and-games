import { random as roll } from '../slot.ts'

export const VIEW_W = 380
export const VIEW_H = 600
export const BOSS_EVERY = 180
export const MAX_POWER = 5
export const MAX_CHARM = 4
const FOE_LIMIT = 85
const FAR = 520

export type FoeKind = 'moth' | 'beetle' | 'wasp' | 'grub' | 'king' | 'queen'
export type PowerId = 'spark' | 'ring' | 'pulse' | 'bolt' | 'trail'
export type CharmId = 'focus' | 'swift' | 'heart' | 'haste' | 'magnet'
export type OfferId = PowerId | CharmId | `${PowerId}+` | 'rest'

interface FoeDef { hp: number; speed: number; size: number; hurt: number; light: number; points: number }
export const FOES: Record<FoeKind, FoeDef> = {
  moth: { hp: 10, speed: 42, size: 13, hurt: 8, light: 1, points: 5 },
  wasp: { hp: 14, speed: 78, size: 13, hurt: 10, light: 2, points: 10 },
  beetle: { hp: 48, speed: 30, size: 16, hurt: 14, light: 4, points: 15 },
  grub: { hp: 26, speed: 34, size: 14, hurt: 8, light: 3, points: 15 },
  king: { hp: 1500, speed: 40, size: 42, hurt: 22, light: 60, points: 500 },
  queen: { hp: 1300, speed: 34, size: 40, hurt: 18, light: 60, points: 500 },
}

export interface Foe { id: number; kind: FoeKind; x: number; y: number; hp: number; max: number; hit: number; wait: number; dash: number; dx: number; dy: number; ringed: number; burned: number }
export interface Shot { x: number; y: number; dx: number; dy: number; damage: number; life: number; pierce: number; seen: number[] }
export interface Spit { x: number; y: number; dx: number; dy: number; life: number }
export interface Orb { x: number; y: number; kind: 'light' | 'crystal' | 'heart'; value: number; pulled: boolean }
export interface Patch { x: number; y: number; life: number; size: number }

export interface Run {
  time: number
  x: number
  y: number
  fx: number
  fy: number
  hp: number
  max: number
  safe: number
  level: number
  light: number
  kills: number
  bosses: number
  score: number
  powers: Partial<Record<PowerId, number>>
  charms: Partial<Record<CharmId, number>>
  /** Powers in their final form. */
  evolved: PowerId[]
  ready: Record<PowerId, number>
  spin: number
  spawn: number
  nextId: number
  foes: Foe[]
  shots: Shot[]
  spits: Spit[]
  orbs: Orb[]
  patches: Patch[]
  /** Level-ups still to choose, and the three on the table. */
  owed: number
  offers: OfferId[]
  over: boolean
}

export type Event =
  | { type: 'shoot' }
  | { type: 'hit'; x: number; y: number; damage: number }
  | { type: 'death'; x: number; y: number; kind: FoeKind }
  | { type: 'pulse'; x: number; y: number; radius: number }
  | { type: 'bolt'; x: number; y: number }
  | { type: 'light' | 'heal' | 'hurt' | 'level' | 'over' }
  | { type: 'boss'; kind: FoeKind }

/** Each power has a charm it combines with once both are strong enough. */
export const PAIRS: Record<PowerId, CharmId> = { spark: 'focus', ring: 'swift', pulse: 'heart', bolt: 'haste', trail: 'magnet' }
export const CHARM_NEEDED = 1

export const NAMES: Record<PowerId | CharmId, { name: string; text: string; more: string }> = {
  spark: { name: 'Spark', text: 'Shoots the nearest bug', more: 'More sparks that hit harder' },
  ring: { name: 'Firefly friends', text: 'Friends circle you and burn what they touch', more: 'More friends in a wider circle' },
  pulse: { name: 'Lantern pulse', text: 'A flash hits everything close to you', more: 'A bigger, stronger flash' },
  bolt: { name: 'Moonbolt', text: 'Lightning strikes bugs at random', more: 'More bolts that hit harder' },
  trail: { name: 'Glow trail', text: 'Leave burning light behind you', more: 'A wider trail that lasts longer' },
  focus: { name: 'Bright heart', text: '+15% damage from every power', more: '+15% damage from every power' },
  swift: { name: 'Quick wings', text: '+10% speed', more: '+10% speed' },
  heart: { name: 'Warm cloak', text: '+25 health, and heal 40 now', more: '+25 health, and heal 40 now' },
  haste: { name: 'Fast flicker', text: 'Powers fire 12% faster', more: 'Powers fire 12% faster' },
  magnet: { name: 'Light catcher', text: 'Pull in light from 40% farther', more: 'Pull in light from 40% farther' },
}
export const FINAL: Record<PowerId, { name: string; text: string }> = {
  spark: { name: 'Comet sparks', text: 'Sparks fly straight through every bug' },
  ring: { name: 'Firefly parade', text: 'A second ring of friends joins the first' },
  pulse: { name: 'Sunburst', text: 'A huge flash that also heals you' },
  bolt: { name: 'Moonstorm', text: 'Each strike hits everything around it' },
  trail: { name: 'Moonlit path', text: 'The trail burns twice as hot and slows bugs' },
}

export function startRun(): Run {
  return {
    time: 0, x: 0, y: 0, fx: 1, fy: 0, hp: 100, max: 100, safe: 0, level: 1, light: 0, kills: 0, bosses: 0, score: 0,
    powers: { spark: 1 }, charms: {}, evolved: [], ready: { spark: 0.4, ring: 0, pulse: 1, bolt: 1, trail: 0 },
    spin: 0, spawn: 1, nextId: 1, foes: [], shots: [], spits: [], orbs: [], patches: [], owed: 0, offers: [], over: false,
  }
}

const charm = (run: Run, id: CharmId) => run.charms[id] ?? 0
const power = (run: Run, id: PowerId) => run.powers[id] ?? 0
const final = (run: Run, id: PowerId) => run.evolved.includes(id)

export function lightNeeded(level: number): number {
  return Math.round(3 + level * 3 + level * level * 0.28)
}

export function damageBoost(run: Run): number {
  return 1 + charm(run, 'focus') * 0.15
}

export function pickupRange(run: Run): number {
  return 46 * (1 + charm(run, 'magnet') * 0.4)
}

export function pulseRadius(run: Run): number {
  return (62 + power(run, 'pulse') * 10) * (final(run, 'pulse') ? 1.55 : 1)
}

/** Where the circling friends are right now. */
export function friends(run: Run): { x: number; y: number }[] {
  const count = power(run, 'ring') ? power(run, 'ring') + 1 : 0
  const at = (i: number, n: number, radius: number, turn: number) => {
    const angle = turn + i / n * Math.PI * 2
    return { x: run.x + Math.cos(angle) * radius, y: run.y + Math.sin(angle) * radius }
  }
  const inner = Array.from({ length: count }, (_, i) => at(i, count, 48 + count * 4, run.spin))
  return final(run, 'ring') ? [...inner, ...Array.from({ length: 8 }, (_, i) => at(i, 8, 118, -run.spin * 0.8))] : inner
}

export function makeOffers(run: Run, random: () => number = roll): OfferId[] {
  const pool: OfferId[] = []
  const slots = Object.keys(run.powers).length
  for (const id of Object.keys(PAIRS) as PowerId[]) {
    const level = power(run, id)
    if (level === MAX_POWER && !final(run, id) && charm(run, PAIRS[id]) >= CHARM_NEEDED) return [`${id}+`, ...fill(run, random, 2, `${id}+`)]
    if (level < MAX_POWER && (level || slots < 4)) pool.push(id)
  }
  for (const id of Object.values(PAIRS)) if (charm(run, id) < MAX_CHARM) pool.push(id)
  return choose(pool, 3, random)
}

function fill(run: Run, random: () => number, count: number, skip: OfferId): OfferId[] {
  const pool: OfferId[] = []
  for (const id of Object.keys(PAIRS) as PowerId[]) {
    const level = power(run, id)
    if (level && level < MAX_POWER) pool.push(id)
    if (level === MAX_POWER && !final(run, id) && charm(run, PAIRS[id]) >= CHARM_NEEDED && `${id}+` !== skip) pool.push(`${id}+`)
  }
  for (const id of Object.values(PAIRS)) if (charm(run, id) < MAX_CHARM) pool.push(id)
  return choose(pool, count, random)
}

function choose(pool: OfferId[], count: number, random: () => number): OfferId[] {
  const picked: OfferId[] = []
  while (picked.length < count && pool.length) picked.push(...pool.splice(Math.floor(random() * pool.length), 1))
  return picked.length ? picked : ['rest']
}

export function pick(run: Run, id: OfferId, random: () => number = roll): boolean {
  if (!run.offers.includes(id)) return false
  if (id === 'rest') run.hp = Math.min(run.max, run.hp + 40)
  else if (id.endsWith('+')) run.evolved.push(id.slice(0, -1) as PowerId)
  else if (id in PAIRS) run.powers[id as PowerId] = power(run, id as PowerId) + 1
  else {
    run.charms[id as CharmId] = charm(run, id as CharmId) + 1
    if (id === 'heart') {
      run.max += 25
      run.hp = Math.min(run.max, run.hp + 40)
    }
  }
  run.owed--
  run.offers = run.owed > 0 ? makeOffers(run, random) : []
  // A breath of safety, because the crowd kept its place while you were choosing.
  run.safe = Math.max(run.safe, 0.8)
  return true
}

/** How tough bugs are by now. */
export function toughness(time: number): number {
  const minutes = time / 60
  return 1 + minutes * 0.5 + minutes * minutes * 0.12
}

function addFoe(run: Run, kind: FoeKind, random: () => number, angle = random() * Math.PI * 2): void {
  const def = FOES[kind]
  const boss = kind === 'king' || kind === 'queen'
  const hp = def.hp * (boss ? 1 + run.bosses * 1.5 : toughness(run.time))
  const away = 350 + random() * 40
  run.foes.push({ id: run.nextId++, kind, x: run.x + Math.cos(angle) * away, y: run.y + Math.sin(angle) * away, hp, max: hp, hit: 0, wait: 2 + random() * 2, dash: 0, dx: 0, dy: 0, ringed: 0, burned: 0 })
}

function pickKind(time: number, random: () => number): FoeKind {
  const r = random()
  if (time > 100 && r < 0.13) return 'grub'
  if (time > 60 && r < 0.32) return 'beetle'
  if (time > 30 && r < 0.54) return 'wasp'
  return 'moth'
}

/** Move the hero by a direction of length 0 to 1, then run the world for dt seconds. */
export function step(run: Run, dt: number, move: { x: number; y: number }, random: () => number = roll): Event[] {
  const events: Event[] = []
  if (run.over || run.offers.length) return events
  const before = run.time
  run.time += dt
  run.safe = Math.max(0, run.safe - dt)
  const length = Math.hypot(move.x, move.y)
  if (length > 0.05) {
    const pace = 104 * (1 + charm(run, 'swift') * 0.1) * Math.min(1, length)
    run.fx = move.x / length
    run.fy = move.y / length
    run.x += run.fx * pace * dt
    run.y += run.fy * pace * dt
  }

  // Swarms thicken steadily, with a wave of extra bugs every half minute.
  if (Math.floor(run.time / BOSS_EVERY) > Math.floor(before / BOSS_EVERY)) {
    const kind = Math.floor(run.time / BOSS_EVERY) % 2 ? 'king' : 'queen'
    addFoe(run, kind, random)
    events.push({ type: 'boss', kind })
  }
  run.spawn -= dt
  if (run.spawn <= 0) {
    const minutes = run.time / 60
    run.spawn = Math.max(0.16, 1.05 - minutes * 0.13)
    const rush = run.time % 30 > 25 && run.time > 20
    const count = 1 + Math.floor(minutes / 1.8) + (rush ? 2 : 0)
    const side = random() * Math.PI * 2
    for (let i = 0; i < count && run.foes.length < FOE_LIMIT; i++) addFoe(run, pickKind(run.time, random), random, rush ? side + (random() - 0.5) : undefined)
  }

  moveFoes(run, dt, random, events)
  usePowers(run, dt, random, events)
  collect(run, dt, random, events)
  if (run.hp <= 0) {
    run.hp = 0
    run.over = true
    events.push({ type: 'over' })
  }
  run.score = run.score + Math.floor(run.time) - Math.floor(before)
  return events
}

function hurtHero(run: Run, amount: number, events: Event[]): void {
  if (run.safe > 0) return
  run.hp -= amount * (1 + run.time / 60 * 0.09)
  run.safe = 0.55
  events.push({ type: 'hurt' })
}

function moveFoes(run: Run, dt: number, random: () => number, events: Event[]): void {
  const { foes } = run
  const chilled = final(run, 'trail')
  for (const foe of foes) {
    const def = FOES[foe.kind]
    let dx = run.x - foe.x
    let dy = run.y - foe.y
    let gap = Math.hypot(dx, dy) || 1
    const boss = foe.kind === 'king' || foe.kind === 'queen'
    // Bugs left far behind circle back in from ahead, so running never empties the forest.
    if (gap > FAR) {
      const angle = Math.atan2(run.fy, run.fx) + (random() - 0.5) * 2.2
      foe.x = run.x + Math.cos(angle) * 370
      foe.y = run.y + Math.sin(angle) * 370
      dx = run.x - foe.x
      dy = run.y - foe.y
      gap = 370
    }
    dx /= gap
    dy /= gap
    foe.hit = Math.max(0, foe.hit - dt)
    foe.ringed = Math.max(0, foe.ringed - dt)
    foe.burned = Math.max(0, foe.burned - dt)
    foe.wait -= dt
    let pace = def.speed * (1 + Math.min(0.45, run.time / 60 * 0.05))
    if (chilled && foe.burned > 0 && !boss) pace *= 0.55
    if (foe.dash > 0) {
      foe.dash -= dt
      foe.x += foe.dx * pace * 4.2 * dt
      foe.y += foe.dy * pace * 4.2 * dt
    } else if (foe.kind === 'grub' && gap < 190) {
      if (foe.wait <= 0) {
        foe.wait = 2.8
        run.spits.push({ x: foe.x, y: foe.y, dx: dx * 105, dy: dy * 105, life: 3.2 })
      }
    } else {
      foe.x += dx * pace * dt
      foe.y += dy * pace * dt
      if (foe.kind === 'king' && foe.wait <= 0) {
        foe.wait = 4.4
        foe.dash = 0.85
        foe.dx = dx
        foe.dy = dy
      }
      if (foe.kind === 'queen' && foe.wait <= 0) {
        foe.wait = 3.8
        for (let i = 0; i < 12; i++) {
          const angle = i / 12 * Math.PI * 2 + run.time
          run.spits.push({ x: foe.x, y: foe.y, dx: Math.cos(angle) * 92, dy: Math.sin(angle) * 92, life: 4 })
        }
      }
    }
    if (Math.hypot(run.x - foe.x, run.y - foe.y) < def.size + 9) hurtHero(run, def.hurt, events)
  }
  // Nudge overlapping bugs apart so a crowd reads as a crowd.
  for (let i = 0; i < foes.length; i++) {
    for (let j = i + 1; j < foes.length; j++) {
      const [a, b] = [foes[i], foes[j]]
      const need = (FOES[a.kind].size + FOES[b.kind].size) * 0.8
      const dx = b.x - a.x
      const dy = b.y - a.y
      if (Math.abs(dx) > need || Math.abs(dy) > need) continue
      const gap = Math.hypot(dx, dy)
      if (gap >= need) continue
      const push = (need - gap) / 2 / (gap || 1)
      a.x -= (dx || 0.1) * push
      a.y -= dy * push
      b.x += (dx || 0.1) * push
      b.y += dy * push
    }
  }
  for (const spit of run.spits) {
    spit.life -= dt
    spit.x += spit.dx * dt
    spit.y += spit.dy * dt
    if (Math.hypot(spit.x - run.x, spit.y - run.y) < 14) {
      hurtHero(run, 9, events)
      spit.life = 0
    }
  }
  run.spits = run.spits.filter(spit => spit.life > 0)
}

function strike(run: Run, foe: Foe, damage: number, events: Event[]): void {
  if (foe.hp <= 0) return
  const dealt = damage * damageBoost(run)
  foe.hp -= dealt
  foe.hit = 0.12
  events.push({ type: 'hit', x: foe.x, y: foe.y, damage: dealt })
}

const near = (foe: Foe, x: number, y: number, reach: number) => Math.hypot(foe.x - x, foe.y - y) < reach + FOES[foe.kind].size

function usePowers(run: Run, dt: number, random: () => number, events: Event[]): void {
  const rate = 1 + charm(run, 'haste') * 0.12
  for (const id of Object.keys(run.ready) as PowerId[]) run.ready[id] -= dt * rate

  const spark = power(run, 'spark')
  if (spark && run.ready.spark <= 0) {
    const targets = run.foes.map(foe => ({ foe, gap: Math.hypot(foe.x - run.x, foe.y - run.y) })).filter(({ gap }) => gap < 250).sort((a, b) => a.gap - b.gap)
    if (targets.length) {
      run.ready.spark = 0.82 - spark * 0.05
      const count = 1 + Math.floor(spark / 2)
      for (let i = 0; i < count; i++) {
        const { foe } = targets[i % targets.length]
        const angle = Math.atan2(foe.y - run.y, foe.x - run.x) + (i >= targets.length ? (i % 2 ? 0.2 : -0.2) : 0)
        run.shots.push({ x: run.x, y: run.y - 8, dx: Math.cos(angle) * 330, dy: Math.sin(angle) * 330, damage: 9 + spark * 3.5, life: 1, pierce: final(run, 'spark') ? 99 : 0, seen: [] })
      }
      events.push({ type: 'shoot' })
    } else run.ready.spark = 0.1
  }
  for (const shot of run.shots) {
    shot.life -= dt
    shot.x += shot.dx * dt
    shot.y += shot.dy * dt
    for (const foe of run.foes) {
      if (foe.hp <= 0 || shot.seen.includes(foe.id) || !near(foe, shot.x, shot.y, 5)) continue
      strike(run, foe, shot.damage, events)
      shot.seen.push(foe.id)
      if (shot.pierce-- <= 0) {
        shot.life = 0
        break
      }
    }
  }
  run.shots = run.shots.filter(shot => shot.life > 0)

  if (power(run, 'ring')) {
    run.spin += dt * 2.7 * rate
    for (const friend of friends(run)) {
      for (const foe of run.foes) {
        if (foe.ringed > 0 || !near(foe, friend.x, friend.y, 11)) continue
        foe.ringed = 0.45
        strike(run, foe, 6 + power(run, 'ring') * 2.6, events)
      }
    }
  }

  const pulse = power(run, 'pulse')
  if (pulse && run.ready.pulse <= 0) {
    run.ready.pulse = 2.7
    const radius = pulseRadius(run)
    for (const foe of run.foes) {
      if (!near(foe, run.x, run.y, radius)) continue
      strike(run, foe, (8 + pulse * 6) * (final(run, 'pulse') ? 1.6 : 1), events)
      if (foe.kind === 'king' || foe.kind === 'queen') continue
      const gap = Math.hypot(foe.x - run.x, foe.y - run.y) || 1
      foe.x += (foe.x - run.x) / gap * 16
      foe.y += (foe.y - run.y) / gap * 16
    }
    if (final(run, 'pulse')) run.hp = Math.min(run.max, run.hp + 2.5)
    events.push({ type: 'pulse', x: run.x, y: run.y, radius })
  }

  const bolt = power(run, 'bolt')
  if (bolt && run.ready.bolt <= 0) {
    run.ready.bolt = 1.9
    const seen = run.foes.filter(foe => Math.abs(foe.x - run.x) < VIEW_W / 2 && Math.abs(foe.y - run.y) < VIEW_H / 2 && foe.hp > 0)
    for (let i = 0; i < 1 + Math.floor(bolt / 2) && seen.length; i++) {
      const [foe] = seen.splice(Math.floor(random() * seen.length), 1)
      const damage = 20 + bolt * 9
      events.push({ type: 'bolt', x: foe.x, y: foe.y })
      if (final(run, 'bolt')) run.foes.forEach(other => { if (near(other, foe.x, foe.y, 44)) strike(run, other, damage, events) })
      else strike(run, foe, damage, events)
    }
  }

  const trail = power(run, 'trail')
  if (trail && run.ready.trail <= 0) {
    run.ready.trail = 0.32
    const last = run.patches.at(-1)
    if (!last || Math.hypot(last.x - run.x, last.y - run.y) > 14) run.patches.push({ x: run.x, y: run.y + 12, life: 1.6 + trail * 0.4, size: 13 + trail * 2.5 })
  }
  for (const patch of run.patches) {
    patch.life -= dt
    for (const foe of run.foes) {
      if (foe.burned > 0 || !near(foe, patch.x, patch.y, patch.size)) continue
      foe.burned = 0.4
      strike(run, foe, (4 + trail * 2.2) * (final(run, 'trail') ? 2 : 1), events)
    }
  }
  run.patches = run.patches.filter(patch => patch.life > 0)

  for (const foe of run.foes) {
    if (foe.hp > 0) continue
    const def = FOES[foe.kind]
    const boss = foe.kind === 'king' || foe.kind === 'queen'
    run.kills++
    run.score += def.points
    events.push({ type: 'death', x: foe.x, y: foe.y, kind: foe.kind })
    if (boss) {
      run.bosses++
      for (let i = 0; i < 6; i++) run.orbs.push({ x: foe.x + (random() - 0.5) * 70, y: foe.y + (random() - 0.5) * 70, kind: 'crystal', value: 12 + run.bosses * 4, pulled: false })
      run.orbs.push({ x: foe.x, y: foe.y, kind: 'heart', value: 60, pulled: false })
    } else {
      run.orbs.push({ x: foe.x, y: foe.y, kind: def.light > 2 ? 'crystal' : 'light', value: def.light, pulled: false })
      if (random() < 0.012) run.orbs.push({ x: foe.x + 14, y: foe.y, kind: 'heart', value: 25, pulled: false })
    }
  }
  run.foes = run.foes.filter(foe => foe.hp > 0)
}

function collect(run: Run, dt: number, random: () => number, events: Event[]): void {
  const range = pickupRange(run)
  const kept: Orb[] = []
  for (const orb of run.orbs) {
    const dx = run.x - orb.x
    const dy = run.y - orb.y
    const gap = Math.hypot(dx, dy) || 1
    if (gap < range) orb.pulled = true
    if (orb.pulled) {
      const pull = Math.min(gap, 300 * dt)
      orb.x += dx / gap * pull
      orb.y += dy / gap * pull
    }
    if (gap < 15) {
      if (orb.kind === 'heart') {
        run.hp = Math.min(run.max, run.hp + orb.value)
        events.push({ type: 'heal' })
      } else {
        run.light += orb.value
        events.push({ type: 'light' })
      }
    } else kept.push(orb)
  }
  // Old light far away fades first, so long runs stay quick.
  run.orbs = kept.length > 160 ? kept.slice(kept.length - 160) : kept
  let leveled = false
  while (run.light >= lightNeeded(run.level)) {
    run.light -= lightNeeded(run.level)
    run.level++
    run.owed++
    leveled = true
  }
  if (leveled && run.hp > 0) {
    run.offers = makeOffers(run, random)
    events.push({ type: 'level' })
  }
}
