import { random as roll } from '../slot.ts'

export const W = 360
export const H = 520

export type DropKind = 'star' | 'gold' | 'meteor' | 'magnet' | 'slow' | 'wide' | 'heart'
export interface Drop {
  kind: DropKind
  x: number
  y: number
  vy: number
  /** Shower stars can be missed without losing points or the streak. */
  free?: boolean
}

export interface Run {
  basket: number
  drops: Drop[]
  /** Stars on their way as part of a pattern. */
  queue: { x: number; wait: number; kind: DropKind; free?: boolean }[]
  score: number
  lives: number
  caught: number
  combo: number
  time: number
  spawn: number
  shower: number
  magnet: number
  slow: number
  wide: number
  over: boolean
}

export type Event =
  | { type: 'catch'; kind: DropKind; x: number; y: number; gained: number }
  | { type: 'miss'; x: number; lost: number } | { type: 'burn'; x: number } | { type: 'shower' }

export function startRun(): Run {
  return {
    basket: W / 2, drops: [], queue: [], score: 0, lives: 3, caught: 0, combo: 0, time: 0, spawn: 0.4, shower: 22,
    magnet: 0, slow: 0, wide: 0, over: false,
  }
}

/** The mouth of the basket. */
export const RIM = H - 124
export const reach = (run: Run) => run.wide > 0 ? 66 : 42
export const multiplier = (combo: number) => combo >= 45 ? 4 : combo >= 25 ? 3 : combo >= 10 ? 2 : 1
/** Falling speed keeps climbing, so a run can't settle. */
/** A missed star costs a few points, never a life. */
export const MISS_COST = 5
export const pace = (time: number) => 1 + time / 105

export function moveBasket(run: Run, x: number): Run {
  return { ...run, basket: Math.min(W - 36, Math.max(36, x)) }
}

function pattern(run: Run, random: () => number): Run['queue'] {
  const kind = random()
  const x = 40 + random() * (W - 80)
  if (run.caught >= 8 && kind < 0.2) {
    // A slanted line that sweeps toward the roomier side.
    const step = (x < W / 2 ? 1 : -1) * (34 + random() * 18)
    return Array.from({ length: 4 }, (_, i) => ({ x: Math.min(W - 28, Math.max(28, x + step * i)), wait: i ? 0.3 : 0, kind: i === 3 ? 'gold' as const : 'star' as const }))
  }
  if (run.caught >= 14 && kind < 0.36) {
    // A gold star guarded by a meteor close beside it.
    const side = x < W / 2 ? 1 : -1
    return [{ x, wait: 0, kind: 'gold' }, { x: x + side * 78, wait: 0.05, kind: 'meteor' }]
  }
  const queue: Run['queue'] = [{ x, wait: 0, kind: random() < 0.15 ? 'gold' : 'star' }]
  // Meteors are the only danger, so they come thicker and aim closer as time goes on.
  const meteors = run.time < 6 ? 0 : Math.min(3.4, 0.15 + run.time / 140)
  for (let i = 0; i < Math.floor(meteors + random()); i++) {
    const aimed = random() < Math.min(0.6, run.time / 200)
    const spot = aimed ? run.basket + (random() - 0.5) * 110 : 28 + random() * (W - 56)
    queue.push({ x: Math.min(W - 28, Math.max(28, spot)), wait: 0.2 + random() * 0.15, kind: 'meteor' })
  }
  const prize = random()
  if (run.caught >= 5 && prize < 0.09) {
    const kinds: DropKind[] = run.lives < 3 ? ['magnet', 'slow', 'wide', 'heart'] : ['magnet', 'slow', 'wide']
    queue.push({ x: 40 + random() * (W - 80), wait: 0.35, kind: kinds[Math.floor(random() * kinds.length)] })
  }
  return queue
}

export function step(run: Run, dt: number, random: () => number = roll): { run: Run; events: Event[] } {
  if (run.over) return { run, events: [] }
  const events: Event[] = []
  const next: Run = {
    ...run,
    time: run.time + dt,
    spawn: run.spawn - dt,
    shower: run.shower - dt,
    magnet: Math.max(0, run.magnet - dt),
    slow: Math.max(0, run.slow - dt),
    wide: Math.max(0, run.wide - dt),
    queue: run.queue.map(item => ({ ...item })),
    drops: [],
  }
  const fall = pace(run.time) * (run.slow > 0 ? 0.5 : 1)
  const drops = run.drops.map(drop => ({ ...drop, y: drop.y + drop.vy * fall * dt }))

  if (next.shower <= 0) {
    next.shower = 26
    next.spawn = 3.4
    const swing = random() * 6
    next.queue = Array.from({ length: 16 }, (_, i) => ({ x: W / 2 + Math.sin(swing + i * 0.55) * 128, wait: i ? 0.16 : 0.6, kind: i % 5 === 4 ? 'gold' as const : 'star' as const, free: true }))
    events.push({ type: 'shower' })
  } else if (next.spawn <= 0 && !next.queue.length) {
    next.queue = pattern(run, random)
    next.spawn = Math.max(0.5, 1.1 - run.time * 0.0036)
  }
  if (next.queue.length) next.queue[0].wait -= dt
  while (next.queue.length && next.queue[0].wait <= 0) {
    const { x, kind, free } = next.queue.shift()!
    drops.push({ kind, x, y: -20, vy: free ? 210 : kind === 'meteor' ? 215 : 172, free })
  }

  for (const drop of drops) {
    if (next.magnet > 0 && drop.kind !== 'meteor' && drop.y > 150) {
      drop.x += (next.basket - drop.x) * Math.min(1, dt * 5)
    }
    const gap = Math.abs(drop.x - next.basket)
    if (drop.y >= RIM && drop.y <= H - 60 && gap < (drop.kind === 'meteor' ? reach(next) - 14 : reach(next))) {
      let gained = 0
      if (drop.kind === 'meteor') {
        next.lives--
        next.combo = 0
        events.push({ type: 'burn', x: drop.x })
        continue
      }
      if (drop.kind === 'star' || drop.kind === 'gold') {
        next.combo++
        next.caught++
        gained = (drop.kind === 'gold' ? 25 : 10) * multiplier(next.combo)
        next.score += gained
      } else if (drop.kind === 'heart') next.lives = Math.min(3, next.lives + 1)
      else next[drop.kind] = drop.kind === 'slow' ? 5 : 8
      events.push({ type: 'catch', kind: drop.kind, x: drop.x, y: drop.y, gained })
      continue
    }
    if (drop.y > H + 10) {
      if ((drop.kind === 'star' || drop.kind === 'gold') && !drop.free) {
        const lost = Math.min(MISS_COST, next.score)
        next.score -= lost
        next.combo = 0
        events.push({ type: 'miss', x: drop.x, lost })
      }
      continue
    }
    next.drops.push(drop)
  }
  next.lives = Math.max(0, next.lives)
  next.over = next.lives === 0
  return { run: next, events }
}
