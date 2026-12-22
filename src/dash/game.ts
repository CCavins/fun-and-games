import { random as roll } from '../slot.ts'

export const LANES = 3
export const AIR_TIME = 0.62
/** Anything between these heights is level with the kart. */
const HIT_TOP = 432
const HIT_BOTTOM = 498

export type ItemKind = 'rock' | 'log' | 'coin' | 'shield' | 'magnet'
export interface Item {
  kind: ItemKind
  /** Logs lie across the whole road and ignore this. */
  lane: number
  y: number
}

export interface Run {
  lane: number
  items: Item[]
  score: number
  lives: number
  distance: number
  /** Road left before the next row of items. */
  spawn: number
  /** The lane kept open in the last row, so the next one is always reachable. */
  open: number
  bonus: number
  coins: number
  streak: number
  shield: boolean
  magnet: number
  air: number
  /** Safe time after a crash. */
  grace: number
  /** The lane just left, and how long ago, for close calls. */
  from: number
  since: number
  over: boolean
}

export type Event =
  | { type: 'hit' | 'block' } | { type: 'coin'; lane: number; gained: number }
  | { type: 'shield' | 'magnet' | 'close' | 'clear' } | { type: 'zone'; zone: number }

export function startRun(): Run {
  return {
    lane: 1, items: [], score: 0, lives: 3, distance: 0, spawn: 120, open: 1, bonus: 0, coins: 0, streak: 0,
    shield: false, magnet: 0, air: 0, grace: 0, from: 1, since: 9, over: false,
  }
}

/** The pace never levels off, so every run ends eventually. */
export function speed(distance: number): number {
  return 210 + distance * 0.0085
}

export const zoneOf = (distance: number) => Math.floor(distance / 7000)

export function steer(run: Run, dir: -1 | 1): Run {
  if (run.over) return run
  const lane = Math.min(LANES - 1, Math.max(0, run.lane + dir))
  return lane === run.lane ? run : { ...run, lane, from: run.lane, since: 0 }
}

export function jump(run: Run): Run {
  return run.over || run.air > 0 ? run : { ...run, air: AIR_TIME }
}

/** One row of the road. There is always a way through from the last open lane. */
export function row(run: Run, random: () => number): { items: Item[]; open: number } {
  const y = -50
  const hard = Math.min(1, run.distance / 14000)
  const kind = random()
  if (run.distance > 1800 && kind < 0.14 + hard * 0.08) {
    return { items: [{ kind: 'log', lane: 1, y }], open: run.open }
  }
  const shift = random()
  const open = Math.max(0, Math.min(LANES - 1, run.open + (shift < 0.38 ? -1 : shift < 0.76 ? 1 : 0)))
  const blocked = [0, 1, 2].filter(lane => lane !== open)
  const items: Item[] = random() < 0.25 + hard * 0.55
    ? blocked.map(lane => ({ kind: 'rock', lane, y }))
    : [{ kind: 'rock', lane: blocked[random() < 0.5 ? 0 : 1], y }]
  const prize = random()
  if (prize < 0.05 && !run.shield) items.push({ kind: 'shield', lane: open, y })
  else if (prize < 0.09 && run.magnet <= 0) items.push({ kind: 'magnet', lane: open, y })
  else if (prize < 0.62) for (let i = 0; i < 3; i++) items.push({ kind: 'coin', lane: open, y: y - i * 42 })
  return { items, open }
}

export function step(run: Run, dt: number, random: () => number = roll): { run: Run; events: Event[] } {
  if (run.over) return { run, events: [] }
  const events: Event[] = []
  const moved = speed(run.distance) * dt
  const next: Run = {
    ...run,
    distance: run.distance + moved,
    spawn: run.spawn - moved,
    air: Math.max(0, run.air - dt),
    grace: Math.max(0, run.grace - dt),
    magnet: Math.max(0, run.magnet - dt),
    since: run.since + dt,
    items: run.items.map(item => ({ ...item, y: item.y + moved })),
  }
  if (zoneOf(next.distance) > zoneOf(run.distance)) events.push({ type: 'zone', zone: zoneOf(next.distance) })
  if (next.spawn <= 0) {
    const added = row(next, random)
    next.items.push(...added.items)
    next.open = added.open
    // Rows spread out as the pace climbs, but the time between them still shrinks.
    next.spawn += 215 + speed(next.distance) * 0.13
  }

  const kept: Item[] = []
  for (const item of next.items) {
    const level = item.y > HIT_TOP && item.y < HIT_BOTTOM
    const here = item.lane === next.lane || item.kind === 'log'
    if (item.kind === 'rock' || item.kind === 'log') {
      if (level && here && next.grace <= 0 && !(item.kind === 'log' && next.air > 0)) {
        next.grace = 1.3
        next.streak = 0
        if (next.shield) {
          next.shield = false
          events.push({ type: 'block' })
        } else {
          next.lives--
          events.push({ type: 'hit' })
        }
        continue
      }
      const before = item.y - moved
      if (before < HIT_TOP && item.y >= HIT_TOP && item.kind === 'rock' && item.lane === next.from && next.since < 0.3 && next.lane !== next.from) {
        next.bonus += 10
        events.push({ type: 'close' })
      }
      if (before < HIT_BOTTOM && item.y >= HIT_BOTTOM && item.kind === 'log' && next.grace <= 0) {
        next.bonus += 10
        events.push({ type: 'clear' })
      }
    } else if (level && (here || (item.kind === 'coin' && next.magnet > 0))) {
      if (item.kind === 'coin') {
        next.coins++
        next.streak++
        const gained = 5 * Math.min(4, 1 + Math.floor(next.streak / 12))
        next.bonus += gained
        events.push({ type: 'coin', lane: item.lane, gained })
      } else {
        if (item.kind === 'shield') next.shield = true
        else next.magnet = 9
        events.push({ type: item.kind })
      }
      continue
    } else if (item.kind === 'coin' && item.y >= HIT_BOTTOM) next.streak = 0
    if (item.y < 580) kept.push(item)
  }
  next.items = kept
  next.score = Math.floor(next.distance / 20) + next.bonus
  next.over = next.lives <= 0
  return { run: next, events }
}
