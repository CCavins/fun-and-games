export const W = 360
export const H = 540
export const BLOCK_H = 28
export const PERFECT = 7
export const MIN_W = 10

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
  over: boolean
}

export function height(run: Run): number {
  return Math.max(0, run.slabs.length - 1)
}

export function speed(level: number): number {
  return Math.min(340, 148 + level * 8)
}

export function startRun(): Run {
  const w = 176
  const x = (W - w) / 2
  return {
    slabs: [{ x, w, tone: 0 }],
    moverX: 8,
    moverW: w,
    dir: 1,
    score: 0,
    combo: 0,
    over: false,
  }
}

export function stepMove(run: Run, dt: number): Run {
  if (run.over) return run
  const min = 8
  const max = W - run.moverW - 8
  let moverX = run.moverX + run.dir * speed(height(run)) * dt
  let dir = run.dir
  if (moverX <= min) {
    moverX = min
    dir = 1
  } else if (moverX >= max) {
    moverX = max
    dir = -1
  }
  return { ...run, moverX, dir }
}

export function drop(run: Run): { run: Run; event: 'perfect' | 'drop' | 'miss'; gained: number } {
  if (run.over) return { run, event: 'miss', gained: 0 }
  const top = run.slabs[run.slabs.length - 1]
  const left = Math.max(run.moverX, top.x)
  const right = Math.min(run.moverX + run.moverW, top.x + top.w)
  const overlap = right - left
  if (overlap < MIN_W) return { run: { ...run, over: true }, event: 'miss', gained: 0 }

  const aligned = Math.abs(run.moverX - top.x) <= PERFECT && Math.abs(run.moverW - top.w) < 0.5
  const grown = Math.min(176, top.w + 8)
  const grownX = Math.max(8, Math.min(W - grown - 8, top.x - (grown - top.w) / 2))
  const slab: Slab = aligned
    ? { x: grownX, w: grown, tone: run.slabs.length }
    : { x: left, w: overlap, tone: run.slabs.length }
  const combo = aligned ? run.combo + 1 : 0
  const gained = 10 + (aligned ? 15 + Math.min(25, (combo - 1) * 5) : 0)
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
      over: false,
    },
    event: aligned ? 'perfect' : 'drop',
    gained,
  }
}
