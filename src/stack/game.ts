import { random as roll } from '../slot.ts'

export const W = 360
export const H = 540
export const BLOCK_H = 28
export const PERFECT = 7
export const MIN_W = 10
export const FULL_W = 176
/** Perfect drops in a row that start a moonglow. */
export const GLOW_AT = 5

export type Kind = 'plain' | 'dash' | 'pulse'

export interface Slab {
  x: number
  w: number
  tone: number
}

export interface Run {
  slabs: Slab[]
  moverX: number
  moverW: number
  dir: 1 | -1
  score: number
  combo: number
  /** Dash blocks surge and slow. Pulse blocks grow and shrink. */
  kind: Kind
  time: number
  over: boolean
}

export function height(run: Run): number {
  return Math.max(0, run.slabs.length - 1)
}

export function speed(level: number): number {
  return Math.min(400, 150 + level * 6)
}

export function startRun(): Run {
  const w = FULL_W
  const x = (W - w) / 2
  return {
    slabs: [{ x, w, tone: 0 }],
    moverX: 8,
    moverW: w,
    dir: 1,
    score: 0,
    combo: 0,
    kind: 'plain',
    time: 0,
    over: false,
  }
}

export const glowing = (run: Run) => run.combo >= GLOW_AT

/** How far off center still counts as perfect. A glow is more forgiving. */
export const leeway = (run: Run) => glowing(run) ? PERFECT + 4 : PERFECT

export function stepMove(run: Run, dt: number): Run {
  if (run.over) return run
  const time = run.time + dt
  const top = run.slabs[run.slabs.length - 1]
  // A pulse block keeps its center as it changes width.
  const moverW = run.kind === 'pulse' ? Math.max(MIN_W + 4, top.w * (0.8 + Math.cos(time * 3.2) * 0.2)) : run.moverW
  const surge = run.kind === 'dash' ? 1 + Math.sin(time * 4.2) * 0.6 : 1
  const min = 8
  const max = W - moverW - 8
  let moverX = run.moverX + (run.moverW - moverW) / 2 + run.dir * speed(height(run)) * surge * dt
  let dir = run.dir
  if (moverX <= min) {
    moverX = min
    dir = 1
  } else if (moverX >= max) {
    moverX = max
    dir = -1
  }
  return { ...run, moverX, moverW, dir, time }
}

export function drop(run: Run, random: () => number = roll): { run: Run; event: 'perfect' | 'drop' | 'miss'; gained: number } {
  if (run.over) return { run, event: 'miss', gained: 0 }
  const top = run.slabs[run.slabs.length - 1]
  const left = Math.max(run.moverX, top.x)
  const right = Math.min(run.moverX + run.moverW, top.x + top.w)
  const overlap = right - left
  if (overlap < MIN_W) return { run: { ...run, over: true }, event: 'miss', gained: 0 }

  const aligned = Math.abs(run.moverX + run.moverW / 2 - top.x - top.w / 2) <= leeway(run)
  const grown = Math.min(FULL_W, top.w + (glowing(run) ? 14 : 8))
  const grownX = Math.max(8, Math.min(W - grown - 8, top.x - (grown - top.w) / 2))
  const slab: Slab = aligned
    ? { x: grownX, w: grown, tone: run.slabs.length }
    : { x: left, w: overlap, tone: run.slabs.length }
  const combo = aligned ? run.combo + 1 : 0
  const gained = (10 + (aligned ? 15 + Math.min(25, (combo - 1) * 5) : 0)) * (combo >= GLOW_AT ? 2 : 1)
  const level = run.slabs.length
  const kind: Kind = level >= 8 && random() < Math.min(0.5, 0.2 + level * 0.005) ? random() < 0.5 && level >= 16 ? 'pulse' : 'dash' : 'plain'
  const moverW = slab.w
  const dir: 1 | -1 = run.dir === 1 ? -1 : 1
  const moverX = dir === 1 ? 8 : W - moverW - 8
  return {
    run: {
      slabs: [...run.slabs, slab],
      moverX,
      moverW,
      dir,
      score: run.score + gained,
      combo,
      kind,
      time: 0,
      over: false,
    },
    event: aligned ? 'perfect' : 'drop',
    gained,
  }
}
