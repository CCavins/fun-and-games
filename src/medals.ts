/** Bronze, silver and gold score targets for each game. */
export const MEDALS = {
  pantry: [3000, 10000, 25000],
  gems: [5000, 20000, 60000],
  sweep: [800, 2000, 4000],
  solitaire: [200, 500, 900],
  peaks: [1200, 2200, 3200],
  golf: [2300, 2700, 3100],
  blackjack: [150, 300, 600],
  spider: [300, 1200, 2500],
  freecell: [200, 820, 1100],
  poker: [150, 300, 600],
  pinball: [60000, 200000, 500000],
  fling: [300, 800, 1800],
  swing: [150, 500, 1500],
  ridge: [5000, 20000, 50000],
  trail: [800, 3000, 7000],
  nova: [2000, 8000, 20000],
  rampart: [900, 3000, 6500],
  swarm: [1000, 3500, 8000],
  comet: [2000, 4500, 7500],
  words: [2000, 7000, 18000],
  hop: [300, 1000, 2500],
  merge: [1500, 6000, 16000],
  bounce: [500, 2000, 6000],
  stack: [400, 1500, 3500],
  match: [1500, 5000, 12000],
  snake: [250, 1200, 4000],
  pop: [3000, 8000, 16000],
  echo: [350, 1200, 3000],
  catch: [400, 1500, 4000],
  slide: [800, 1400, 2000],
  jigsaw: [1000, 2000, 2700],
  dash: [500, 2000, 5000],
  siege: [3000, 9000, 20000],
} satisfies Record<string, readonly [number, number, number]>

export type GameId = keyof typeof MEDALS
export const TIERS = ['Bronze', 'Silver', 'Gold'] as const

/** 0 for none, up to 3 for gold. */
export function medalFor(id: string, score: number): number {
  const targets = MEDALS[id as GameId]
  return targets ? targets.filter(target => score >= target).length : 0
}

export function nextMedal(id: string, score: number): { name: string; target: number } | null {
  const tier = medalFor(id, score)
  const targets = MEDALS[id as GameId]
  return targets && tier < 3 ? { name: TIERS[tier], target: targets[tier] } : null
}
