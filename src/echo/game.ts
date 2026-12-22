import { random as roll } from '../slot.ts'

export const PADS = 6

/** Four chimes to start, a fifth from round 5 and a sixth from round 8. */
export const padsAt = (round: number) => round < 5 ? 4 : round < 8 ? 5 : PADS
/** Every fourth round is played back to front. */
export const isReverse = (round: number) => round % 4 === 0
export const beat = (round: number) => Math.max(270, 640 - round * 26)

export interface Run {
  sequence: number[]
  step: number
  lives: number
  score: number
  round: number
  /** One free replay of the pattern per run. */
  replay: boolean
  over: boolean
}

const note = (round: number, random: () => number) => Math.min(padsAt(round) - 1, Math.floor(random() * padsAt(round)))

export function startRun(random: () => number = roll): Run {
  return {
    sequence: [note(1, random)],
    step: 0,
    lives: 3,
    score: 0,
    round: 1,
    replay: true,
    over: false,
  }
}

export function extend(run: Run, random: () => number = roll): Run {
  // A new chime always gets heard in the round it appears.
  const fresh = padsAt(run.round + 1) > padsAt(run.round)
  return {
    ...run,
    // Every fifth round won gives back a life.
    lives: run.round % 5 === 0 ? Math.min(3, run.lives + 1) : run.lives,
    sequence: [...run.sequence, fresh ? padsAt(run.round + 1) - 1 : note(run.round + 1, random)],
    step: 0,
    round: run.round + 1,
  }
}

export const expected = (run: Run) => run.sequence[isReverse(run.round) ? run.sequence.length - 1 - run.step : run.step]

export function tap(run: Run, pad: number): { run: Run; event: 'ignore' | 'step' | 'round' | 'miss' } {
  if (run.over || pad < 0 || pad >= padsAt(run.round)) return { run, event: 'ignore' }
  if (pad !== expected(run)) {
    const lives = run.lives - 1
    return {
      run: { ...run, lives, step: 0, over: lives <= 0 },
      event: 'miss',
    }
  }
  const step = run.step + 1
  if (step < run.sequence.length) return { run: { ...run, step }, event: 'step' }
  return {
    run: { ...run, step: 0, score: run.score + (isReverse(run.round) ? 40 : 20) * run.round },
    event: 'round',
  }
}
