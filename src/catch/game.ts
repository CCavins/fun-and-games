import { random as roll } from '../slot.ts'

export const W = 360
export const H = 520

export interface Drop {
  x: number
  y: number
  vy: number
  gold: boolean
}

export interface Run {
  basket: number
  drops: Drop[]
  score: number
  lives: number
  caught: number
  spawn: number
  over: boolean
}

export function startRun(): Run {
  return { basket: W / 2, drops: [], score: 0, lives: 3, caught: 0, spawn: 0.4, over: false }
}

export function moveBasket(run: Run, x: number): Run {
  return { ...run, basket: Math.min(W - 36, Math.max(36, x)) }
}

export function step(run: Run, dt: number, random: () => number = roll): { run: Run; event: 'none' | 'catch' | 'miss' } {
  if (run.over) return { run, event: 'none' }
  let event: 'none' | 'catch' | 'miss' = 'none'
  const speed = 1 + Math.min(1.4, run.caught / 18)
  let spawn = run.spawn - dt
  const drops = run.drops.map(drop => ({ ...drop, y: drop.y + drop.vy * speed * dt }))
  if (spawn <= 0) {
    drops.push({
      x: 28 + random() * (W - 56),
      y: -16,
      vy: 150 + random() * 70,
      gold: random() < 0.16,
    })
    spawn = Math.max(0.38, 0.95 - run.caught * 0.02)
  }
  let score = run.score
  let lives = run.lives
  let caught = run.caught
  const kept: Drop[] = []
  for (const drop of drops) {
    const caughtNow = drop.y >= H - 58 && drop.y <= H - 18 && Math.abs(drop.x - run.basket) < 40
    if (caughtNow) {
      score += drop.gold ? 25 : 10
      caught++
      event = 'catch'
      continue
    }
    if (drop.y > H + 10) {
      lives--
      event = 'miss'
      continue
    }
    kept.push(drop)
  }
  return {
    run: { ...run, drops: kept, score, lives, caught, spawn, over: lives <= 0 },
    event: lives <= 0 ? 'miss' : event,
  }
}
