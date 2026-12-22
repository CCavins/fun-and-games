import { random as roll } from '../slot.ts'

export const LANES = 3

export interface Rock {
  lane: number
  y: number
}

export interface Run {
  lane: number
  rocks: Rock[]
  score: number
  lives: number
  distance: number
  spawn: number
  over: boolean
}

export function startRun(): Run {
  return { lane: 1, rocks: [], score: 0, lives: 3, distance: 0, spawn: 0.6, over: false }
}

export function steer(run: Run, dir: -1 | 1): Run {
  if (run.over) return run
  return { ...run, lane: Math.min(LANES - 1, Math.max(0, run.lane + dir)) }
}

export function step(run: Run, dt: number, random: () => number = roll): { run: Run; event: 'none' | 'hit' } {
  if (run.over) return { run, event: 'none' }
  const speed = 180 + Math.min(160, run.distance * 0.08)
  const rocks = run.rocks.map(rock => ({ ...rock, y: rock.y + speed * dt })).filter(rock => rock.y < 560)
  let spawn = run.spawn - dt
  if (spawn <= 0) {
    rocks.push({ lane: Math.min(LANES - 1, Math.floor(random() * LANES)), y: -30 })
    spawn = Math.max(0.42, 0.9 - run.distance / 800)
  }
  const distance = run.distance + speed * dt
  const score = Math.floor(distance / 8)
  const hit = rocks.some(rock => rock.lane === run.lane && rock.y > 430 && rock.y < 500)
  if (!hit) return { run: { ...run, rocks, spawn, distance, score }, event: 'none' }
  const lives = run.lives - 1
  return {
    run: { ...run, rocks: rocks.filter(rock => !(rock.lane === run.lane && rock.y > 400)), spawn: 0.7, distance, score, lives, over: lives <= 0 },
    event: 'hit',
  }
}
