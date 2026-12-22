export interface Climb {
  hops: number
  score: number
  hearts: number
  /** Perfect landings in a row. */
  streak: number
}

export type Kind = 'plain' | 'spring' | 'fade' | 'stop'

/** This many perfect landings in a row win back a heart. */
export const HEART_STREAK = 8
const FADE_SECONDS = 7

export const startClimb = (): Climb => ({ hops: 0, score: 0, hearts: 3, streak: 0 })

export const multiplier = (streak: number) => Math.min(4, 1 + Math.floor(streak / 3))

/** Special clouds start one kind at a time, then mix. */
export function kindAt(hops: number): Kind {
  if (hops < 7 || hops % 3 !== 1) return 'plain'
  if (hops < 13) return 'spring'
  if (hops < 22) return 'fade'
  if (hops < 31) return 'stop'
  return (['fade', 'stop', 'spring', 'stop', 'fade'] as const)[Math.floor(hops / 3) % 5]
}

// Positions are measured from the bunny's center on a 360-unit playing field.
export function target(hops: number) {
  const level = Math.min(hops / 45, 1)
  return {
    kind: kindAt(hops),
    width: 146 - level * 52,
    speed: Math.min(340, 90 + level * 140 + Math.max(0, hops - 45) * 1.5),
    star: (hops + 1) % 5 === 0,
  }
}

/** Fading clouds shrink while you wait. The rest keep their size. */
export function widthAt(hops: number, seconds: number): number {
  const { kind, width } = target(hops)
  return kind === 'fade' ? width * (1 - Math.min(1, seconds / FADE_SECONDS) * 0.65) : width
}

export function offset(hops: number, seconds: number): number {
  const { kind, width, speed } = target(hops)
  const edge = (360 - width) / 2 - 5
  // Stop-start clouds glide for 0.8 seconds, then rest for 0.45.
  const moving = kind === 'stop' ? Math.floor(seconds / 1.25) * 0.8 + Math.min(0.8, seconds % 1.25) : seconds
  const travel = (moving * speed * (kind === 'stop' ? 1.35 : 1)) % (4 * edge)
  return (hops % 2 ? -1 : 1) * (Math.abs(travel - 2 * edge) - edge)
}

// Lock the landing on input, not when the animation finishes.
export function jump(climb: Climb, x: number, width = target(climb.hops).width) {
  const { star, kind } = target(climb.hops)
  const distance = Math.abs(x)
  if (distance > width / 2) {
    return { next: { ...climb, hearts: climb.hearts - 1, streak: 0 }, points: 0, perfect: false, healed: false }
  }
  const perfect = distance <= width / 6
  const streak = perfect ? climb.streak + 1 : 0
  const points = (10 + (star ? 25 : 0) + (perfect ? 5 : 0) + (kind === 'spring' ? 15 : 0)) * multiplier(streak)
  const healed = perfect && streak % HEART_STREAK === 0 && climb.hearts < 3
  return {
    // A springy cloud throws the bunny past the next one.
    next: { hops: climb.hops + (kind === 'spring' ? 2 : 1), score: climb.score + points, hearts: climb.hearts + (healed ? 1 : 0), streak },
    points,
    perfect,
    healed,
  }
}
