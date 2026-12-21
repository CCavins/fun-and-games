export interface Climb {
  hops: number
  score: number
  hearts: number
}

export const startClimb = (): Climb => ({ hops: 0, score: 0, hearts: 3 })

// Positions are measured from the bunny's center on a 360-unit playing field.
// Even at top speed there's a 400ms window, and waiting costs nothing.
export function target(hops: number) {
  const level = Math.min(hops / 45, 1)
  return {
    width: 146 - level * 52,
    speed: 90 + level * 140,
    star: (hops + 1) % 5 === 0,
  }
}

export function offset(hops: number, seconds: number): number {
  const { width, speed } = target(hops)
  const edge = (360 - width) / 2 - 5
  const travel = (seconds * speed) % (4 * edge)
  return (hops % 2 ? -1 : 1) * (Math.abs(travel - 2 * edge) - edge)
}

// Lock the landing on input, not when the animation finishes.
export function jump(climb: Climb, x: number) {
  const { width, star } = target(climb.hops)
  const distance = Math.abs(x)
  if (distance > width / 2) {
    return { next: { ...climb, hearts: climb.hearts - 1 }, points: 0, perfect: false }
  }
  const perfect = distance <= width / 6
  const points = 10 + (star ? 25 : 0) + (perfect ? 5 : 0)
  return {
    next: { ...climb, hops: climb.hops + 1, score: climb.score + points },
    points,
    perfect,
  }
}
