import { random as roll } from '../slot.ts'

export const PADS = 4

export interface Run {
  sequence: number[]
  step: number
  lives: number
  score: number
  round: number
  over: boolean
}

export function startRun(random: () => number = roll): Run {
  return {
    sequence: [Math.min(PADS - 1, Math.floor(random() * PADS))],
    step: 0,
    lives: 3,
    score: 0,
    round: 1,
    over: false,
  }
}

export function extend(run: Run, random: () => number = roll): Run {
  return {
    ...run,
    sequence: [...run.sequence, Math.min(PADS - 1, Math.floor(random() * PADS))],
    step: 0,
    round: run.round + 1,
  }
}

export function tap(run: Run, pad: number): { run: Run; event: 'ignore' | 'step' | 'round' | 'miss' } {
  if (run.over || pad < 0 || pad >= PADS) return { run, event: 'ignore' }
  if (pad !== run.sequence[run.step]) {
    const lives = run.lives - 1
    return {
      run: { ...run, lives, step: 0, over: lives <= 0 },
      event: 'miss',
    }
  }
  const step = run.step + 1
  if (step < run.sequence.length) return { run: { ...run, step }, event: 'step' }
  return {
    run: { ...run, step: 0, score: run.score + 20 * run.round },
    event: 'round',
  }
}
