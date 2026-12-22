/** Bronze, silver and gold score targets for each game. */
export const MEDALS = {
  rampart: [900, 3000, 6500],
  hop: [300, 1000, 2500],
  merge: [1500, 6000, 16000],
  bounce: [500, 2000, 6000],
  stack: [400, 1500, 3500],
  match: [300, 900, 2200],
  snake: [250, 1200, 4000],
  pop: [600, 2000, 5000],
  echo: [300, 900, 2100],
  catch: [400, 1500, 4000],
  slide: [300, 900, 1800],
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
