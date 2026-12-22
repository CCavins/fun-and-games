export interface Climb {
  hops: number
  score: number
  hearts: number
  /** Perfect landings in a row. */
  streak: number
}

export type Kind = 'plain' | 'spring' | 'fade' | 'stop' | 'zap' | 'surge'

/** The sky changes as you climb, and each one brings its own kind of trouble. */
export const SKIES: readonly { name: string; from: number; kinds: readonly Kind[] }[] = [
  { name: 'The meadow', from: 0, kinds: ['spring'] },
  { name: 'Sunset peaks', from: 8, kinds: ['stop', 'spring'] },
  { name: 'The storm', from: 18, kinds: ['zap', 'stop', 'zap', 'spring'] },
  { name: 'Northern lights', from: 30, kinds: ['fade', 'zap', 'fade', 'spring', 'stop'] },
  { name: 'Outer space', from: 42, kinds: ['surge', 'stop', 'surge', 'spring', 'fade'] },
  { name: 'Deep space', from: 60, kinds: ['surge', 'zap', 'fade', 'stop', 'surge', 'spring'] },
]

export function skyAt(hops: number): number {
  let sky = 0
  while (sky + 1 < SKIES.length && hops >= SKIES[sky + 1].from) sky++
  return sky
}

/** This many perfect landings in a row win back a heart. */
export const HEART_STREAK = 8
const FADE_SECONDS = 5
/** Thunderclouds are safe for a while, then crackle. */
export const ZAP = { safe: 1.45, total: 2.2 }

export const startClimb = (): Climb => ({ hops: 0, score: 0, hearts: 3, streak: 0 })

export const multiplier = (streak: number) => Math.min(4, 1 + Math.floor(streak / 3))

/** Special clouds turn up more often the higher you go. */
export function kindAt(hops: number): Kind {
  if (hops < 5) return 'plain'
  const { kinds, from } = SKIES[skyAt(hops)]
  const every = hops < 18 ? 3 : hops < 42 ? 2 : 1
  if (every > 1 ? hops % every !== 0 : hops % 5 === 0) return 'plain'
  return kinds[Math.floor((hops - from) / every) % kinds.length]
}

// Positions are measured from the bunny's center on a 360-unit playing field.
export function target(hops: number) {
  const level = Math.min(hops / 60, 1)
  const beyond = Math.max(0, hops - 60)
  return {
    kind: kindAt(hops),
    width: Math.max(62, 150 - level * 62 - beyond * 0.35),
    speed: Math.min(360, 85 + level * 165 + beyond * 1.6),
    star: (hops + 1) % 5 === 0,
  }
}

/** How long the cloud under the bunny lasts. The first few never give way. */
export const patience = (hops: number) => hops < 10 ? Infinity : Math.max(4, 9.5 - (hops - 10) * 0.11)

/** Fading clouds shrink while you wait. The rest keep their size. */
export function widthAt(hops: number, seconds: number): number {
  const { kind, width } = target(hops)
  return kind === 'fade' ? width * (1 - Math.min(1, seconds / FADE_SECONDS) * 0.65) : width
}

/** True while a thundercloud is crackling and can't be landed on. */
export const crackling = (hops: number, seconds: number) => kindAt(hops) === 'zap' && seconds % ZAP.total >= ZAP.safe

export function offset(hops: number, seconds: number): number {
  const { kind, width, speed } = target(hops)
  const edge = (360 - width) / 2 - 5
  // Stop-start clouds glide for 0.8 seconds, then rest for 0.45. Drifting rocks speed up and slow down.
  const moving = kind === 'stop' ? Math.floor(seconds / 1.25) * 0.8 + Math.min(0.8, seconds % 1.25)
    : kind === 'surge' ? seconds + Math.sin(seconds * 2.6) * 0.27 : seconds
  const travel = (moving * speed * (kind === 'stop' ? 1.35 : 1)) % (4 * edge)
  return (hops % 2 ? -1 : 1) * (Math.abs(travel - 2 * edge) - edge)
}

export interface Landing {
  next: Climb
  points: number
  perfect: boolean
  healed: boolean
  /** Hit a crackling thundercloud. */
  zapped: boolean
}

// Lock the landing on input, not when the animation finishes.
export function jump(climb: Climb, x: number, width = target(climb.hops).width, live = false): Landing {
  const { star, kind } = target(climb.hops)
  const distance = Math.abs(x)
  if (live || distance > width / 2) {
    return { next: { ...climb, hearts: climb.hearts - 1, streak: 0 }, points: 0, perfect: false, healed: false, zapped: live && distance <= width / 2 }
  }
  const perfect = distance <= width / 6
  const streak = perfect ? climb.streak + 1 : 0
  // A springy cloud throws the bunny past the next one.
  const hops = climb.hops + (kind === 'spring' ? 2 : 1)
  const sky = skyAt(climb.hops)
  const points = (10 + sky * 2 + (star ? 25 : 0) + (perfect ? 5 : 0) + (kind === 'plain' ? 0 : kind === 'spring' ? 15 : 8)) * multiplier(streak)
  // Reaching a new sky also gives a heart back.
  const healed = climb.hearts < 3 && (skyAt(hops) > sky || (perfect && streak % HEART_STREAK === 0))
  return { next: { hops, score: climb.score + points, hearts: climb.hearts + (healed ? 1 : 0), streak }, points, perfect, healed, zapped: false }
}

/** The bunny waited too long and its cloud gave way. */
export const slip = (climb: Climb): Climb => ({ ...climb, hearts: climb.hearts - 1, streak: 0 })
