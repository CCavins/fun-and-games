import { random as roll } from '../slot.ts'

export const W = 360
export const H = 560
export const HOLES = 9
export const BALL = 9
export const CUP = 17
export const MAX_PULL = 120
const TICK = 1 / 60
/** Drifting comets come to rest after this long. */
export const MAX_FLIGHT = 7
const EDGE = 46

export interface Vec { x: number; y: number }
export interface Planet { x: number; y: number; r: number; art: number; mass: number; /** Moving planets swing around this path. */ swing?: { cx: number; cy: number; rx: number; ry: number; speed: number; phase: number } }
export interface Hole {
  tee: Vec
  cup: Vec
  planets: Planet[]
  holes: { x: number; y: number; r: number }[]
  pads: { x: number; y: number; r: number }[]
  stars: Vec[]
  par: number
}

export interface Run {
  /** The seed for this course. The same seed always lays out the same nine holes. */
  seed: number
  hole: number
  strokes: number
  /** Where the comet rests between shots. */
  ball: Vec
  /** Planets only move while the comet flies, so there's never a rush. */
  clock: number
  stars: boolean[]
  score: number
  /** Strokes taken and par for each finished hole. */
  card: { strokes: number; par: number; stars: number }[]
  over: boolean
}

export interface Flight { x: number; y: number; dx: number; dy: number; time: number; bounced: number; stars: boolean[]; end: 'cup' | 'land' | 'drift' | 'lost' | 'swallowed' | null; clock: number }

export function planetAt(planet: Planet, clock: number): Vec {
  if (!planet.swing) return planet
  const { cx, cy, rx, ry, speed, phase } = planet.swing
  return { x: cx + Math.cos(phase + clock * speed) * rx, y: cy + Math.sin(phase + clock * speed) * ry }
}

export function launch(run: Pick<Run, 'ball' | 'clock' | 'stars'>, pull: Vec): Flight {
  const length = Math.hypot(pull.x, pull.y)
  const power = Math.min(MAX_PULL, length) / (length || 1) * 3.3
  return { x: run.ball.x, y: run.ball.y, dx: -pull.x * power, dy: -pull.y * power, time: 0, bounced: 0, stars: [...run.stars], end: null, clock: run.clock }
}

/** Fly for one tick. Returns what the comet touched. */
export function fly(hole: Hole, ball: Flight): 'star' | 'bounce' | null {
  if (ball.end) return null
  let touched: 'star' | 'bounce' | null = null
  ball.time += TICK
  ball.clock += TICK
  let [ax, ay] = [0, 0]
  for (const planet of hole.planets) {
    const at = planetAt(planet, ball.clock)
    const dx = at.x - ball.x
    const dy = at.y - ball.y
    const gap = Math.max(planet.r, Math.hypot(dx, dy))
    const pull = planet.mass / (gap * gap)
    ax += dx / gap * pull
    ay += dy / gap * pull
  }
  for (const pit of hole.holes) {
    const dx = pit.x - ball.x
    const dy = pit.y - ball.y
    const gap = Math.max(pit.r, Math.hypot(dx, dy))
    const pull = 1500000 / (gap * gap) * 0.62
    ax += dx / gap * pull
    ay += dy / gap * pull
  }
  const drag = 1 - 0.16 * TICK
  ball.dx = (ball.dx + ax * TICK) * drag
  ball.dy = (ball.dy + ay * TICK) * drag
  ball.x += ball.dx * TICK
  ball.y += ball.dy * TICK

  hole.stars.forEach((star, i) => {
    if (!ball.stars[i] && Math.hypot(star.x - ball.x, star.y - ball.y) < 22) {
      ball.stars[i] = true
      touched = 'star'
    }
  })
  if (Math.hypot(hole.cup.x - ball.x, hole.cup.y - ball.y) < CUP) {
    ball.end = 'cup'
    return touched
  }
  for (const pit of hole.holes) if (Math.hypot(pit.x - ball.x, pit.y - ball.y) < pit.r) ball.end = 'swallowed'
  for (const pad of hole.pads) {
    const dx = ball.x - pad.x
    const dy = ball.y - pad.y
    const gap = Math.hypot(dx, dy) || 1
    if (gap > pad.r + BALL) continue
    const into = (ball.dx * dx + ball.dy * dy) / gap
    if (into >= 0) continue
    const speed = Math.min(430, Math.hypot(ball.dx, ball.dy) * 1.15 + 30)
    ball.dx -= 2 * into * dx / gap
    ball.dy -= 2 * into * dy / gap
    const now = Math.hypot(ball.dx, ball.dy) || 1
    ball.dx *= speed / now
    ball.dy *= speed / now
    ball.bounced++
    touched = 'bounce'
  }
  for (const planet of hole.planets) {
    const at = planetAt(planet, ball.clock)
    const dx = ball.x - at.x
    const dy = ball.y - at.y
    const gap = Math.hypot(dx, dy) || 1
    if (gap > planet.r + BALL) continue
    // A comet leaving the surface is still touching it. Only a fall counts as landing.
    if (ball.time < 0.12 && ball.dx * dx + ball.dy * dy > 0) continue
    ball.x = at.x + dx / gap * (planet.r + BALL + 0.5)
    ball.y = at.y + dy / gap * (planet.r + BALL + 0.5)
    ball.end = 'land'
  }
  if (!ball.end) {
    if (ball.x < -EDGE || ball.x > W + EDGE || ball.y < -EDGE || ball.y > H + EDGE) ball.end = 'lost'
    else if (ball.time >= MAX_FLIGHT) ball.end = ball.x < BALL || ball.x > W - BALL || ball.y < BALL || ball.y > H - BALL ? 'lost' : 'drift'
  }
  return touched
}

export function simulate(hole: Hole, run: Pick<Run, 'ball' | 'clock' | 'stars'>, pull: Vec, seconds = MAX_FLIGHT + 1): Flight {
  const ball = launch(run, pull)
  while (!ball.end && ball.time < seconds) fly(hole, ball)
  return ball
}

export function maxStrokes(hole: Hole): number {
  return hole.par + 4
}

export function holeScore(par: number, strokes: number, stars: number): number {
  const shot = strokes === 1 ? 1000 : Math.max(100, 500 + (par - strokes) * 150)
  return shot + stars * 100
}

export function scoreName(par: number, strokes: number): string {
  if (strokes === 1) return 'Hole in one!'
  const over = strokes - par
  return over <= -2 ? 'Eagle!' : over === -1 ? 'Birdie!' : over === 0 ? 'Par' : over === 1 ? 'Bogey' : `${over} over par`
}

export type Result = 'sunk' | 'landed' | 'lost' | 'swallowed' | 'gave up'

/** Count a finished flight. Moves to the next hole when this one is done. */
export function settleShot(run: Run, hole: Hole, ball: Flight): Result {
  run.strokes++
  run.clock = ball.clock
  run.stars = ball.stars
  if (ball.end === 'cup') {
    finishHole(run, hole, holeScore(hole.par, run.strokes, run.stars.filter(Boolean).length))
    return 'sunk'
  }
  if (ball.end === 'land' || ball.end === 'drift') run.ball = { x: ball.x, y: ball.y }
  const result = ball.end === 'lost' ? 'lost' : ball.end === 'swallowed' ? 'swallowed' : 'landed'
  // A planet may have moved onto the spot the comet returns to.
  if (result !== 'landed') run.ball = clearOf(hole, run.ball, run.clock)
  if (run.strokes >= maxStrokes(hole)) {
    finishHole(run, hole, run.stars.filter(Boolean).length * 100)
    return 'gave up'
  }
  return result
}

function clearOf(hole: Hole, ball: Vec, clock: number): Vec {
  for (const planet of hole.planets) {
    const at = planetAt(planet, clock)
    const gap = Math.hypot(ball.x - at.x, ball.y - at.y) || 1
    if (gap < planet.r + BALL) return { x: at.x + (ball.x - at.x) / gap * (planet.r + BALL + 0.5), y: at.y + (ball.y - at.y) / gap * (planet.r + BALL + 0.5) }
  }
  return ball
}

function finishHole(run: Run, hole: Hole, points: number): void {
  run.score += points
  run.card.push({ strokes: run.strokes, par: hole.par, stars: run.stars.filter(Boolean).length })
  if (run.hole >= HOLES - 1) {
    run.over = true
    return
  }
  run.hole++
  teeOff(run)
}

function teeOff(run: Run): void {
  const hole = holeFor(run.seed, run.hole)
  run.strokes = 0
  run.clock = 0
  run.ball = { ...hole.tee }
  run.stars = hole.stars.map(() => false)
}

export function startRun(random: () => number = roll): Run {
  const run: Run = { seed: Math.floor(random() * 2 ** 31), hole: 0, strokes: 0, ball: { x: 0, y: 0 }, clock: 0, stars: [], score: 0, card: [], over: false }
  teeOff(run)
  return run
}

// ---- Laying out holes -------------------------------------------------------

function generator(seed: number): () => number {
  let state = seed >>> 0
  return () => {
    state = (state + 0x6d2b79f5) >>> 0
    let t = Math.imul(state ^ (state >>> 15), 1 | state)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** Every pull the solver tries: 60 directions at four strengths. */
const PULLS: Vec[] = Array.from({ length: 240 }, (_, i) => {
  const angle = (i % 60) / 60 * Math.PI * 2
  const power = [120, 92, 66, 42][Math.floor(i / 60)]
  return { x: Math.cos(angle) * power, y: Math.sin(angle) * power }
})

/** How many of the solver's shots go straight in, and the fewest strokes it needs, up to three. */
export function solve(hole: Hole, from: Vec = hole.tee, clock = 0): { aces: number; best: number } {
  const stars = hole.stars.map(() => true)
  const landings: { ball: Vec; clock: number; gap: number }[] = []
  let aces = 0
  for (const pull of PULLS) {
    const ball = simulate(hole, { ball: from, clock, stars }, pull)
    if (ball.end === 'cup') aces++
    else if (ball.end === 'land' || ball.end === 'drift') landings.push({ ball, clock: ball.clock, gap: Math.hypot(ball.x - hole.cup.x, ball.y - hole.cup.y) })
  }
  if (aces) return { aces, best: 1 }
  // Try the closest landings, skipping ones that are nearly the same spot.
  const spread: typeof landings = []
  for (const spot of landings.sort((a, b) => a.gap - b.gap)) {
    if (spread.length < 6 && spread.every(other => Math.hypot(other.ball.x - spot.ball.x, other.ball.y - spot.ball.y) > 26)) spread.push(spot)
  }
  for (const spot of spread) {
    for (const pull of PULLS) if (simulate(hole, { ball: spot.ball, clock: spot.clock, stars }, pull).end === 'cup') return { aces: 0, best: 2 }
  }
  return { aces: 0, best: 3 }
}

function sketch(index: number, random: () => number): Hole {
  const between = (a: number, b: number) => a + random() * (b - a)
  const side = random() < 0.5 ? 0 : 1
  const mirror = (x: number) => side ? W - x : x
  const tee = { x: mirror(between(60, 300)), y: between(490, 515) }
  const cup = { x: mirror(between(60, 300)), y: between(70, index < 2 ? 200 : 130) }
  const spots: { x: number; y: number; r: number }[] = [{ ...tee, r: 34 }, { ...cup, r: 40 }]
  const place = (r: number, top = 110, bottom = 460): Vec | null => {
    for (let i = 0; i < 40; i++) {
      const at = { x: between(r + 8, W - r - 8), y: between(top, bottom) }
      if (spots.every(spot => Math.hypot(spot.x - at.x, spot.y - at.y) > spot.r + r + 20)) {
        spots.push({ ...at, r })
        return at
      }
    }
    return null
  }
  const hole: Hole = { tee, cup, planets: [], holes: [], pads: [], stars: [], par: 2 }
  const addPlanet = (r: number, moving: boolean) => {
    const room = moving ? r + 34 : r
    const at = place(room)
    if (!at) return
    const planet: Planet = { ...at, r, art: Math.floor(random() * 3), mass: r * r * 1150 }
    if (moving) {
      const flat = random() < 0.5
      planet.swing = { cx: at.x, cy: at.y, rx: flat ? 34 : 6, ry: flat ? 6 : 34, speed: between(0.8, 1.5) * (random() < 0.5 ? -1 : 1), phase: random() * 6.28 }
    }
    hole.planets.push(planet)
  }
  // The first planet always sits between the tee and the flag, so a straight shot rarely works.
  const middle = between(0.4, 0.6)
  const first = { x: tee.x + (cup.x - tee.x) * middle + between(-26, 26), y: tee.y + (cup.y - tee.y) * middle }
  const size = between(26, 40)
  first.x = Math.max(size + 10, Math.min(W - size - 10, first.x))
  spots.push({ ...first, r: size })
  hole.planets.push({ ...first, r: size, art: Math.floor(random() * 3), mass: size * size * 1150 })
  for (let i = 0; i < [0, 1, 1, 1, 2, 1, 2, 2, 2][index]; i++) addPlanet(between(18, 34), index === 3 || index === 5 || (index > 5 && i === 0))
  for (let i = 0; i < [0, 0, 1, 1, 0, 1, 1, 2, 2][index]; i++) {
    const at = place(20)
    if (at) hole.pads.push({ ...at, r: 19 })
  }
  for (let i = 0; i < [0, 0, 0, 0, 1, 1, 1, 1, 2][index]; i++) {
    const at = place(30)
    if (at) hole.holes.push({ ...at, r: 17 })
  }
  for (let i = 0; i < 3; i++) {
    const at = place(12, 60, 480)
    if (at) hole.stars.push(at)
  }
  return hole
}

const laid = new Map<string, Hole>()

/** Hole number `index` of a course. Checked by the solver, so it can always be finished. */
export function holeFor(seed: number, index: number): Hole {
  const key = `${seed}:${index}`
  const known = laid.get(key)
  if (known) return known
  const random = generator(seed + index * 7919)
  let chosen: Hole | null = null
  let fallback: Hole | null = null
  for (let attempt = 0; attempt < 24 && !chosen; attempt++) {
    const hole = sketch(index, random)
    if (hole.stars.length < 3) continue
    const { aces, best } = solve(hole)
    if (best > 2) continue
    // Par leaves room for one more stroke than the solver's best, or two when aces are rare.
    hole.par = best === 1 ? (aces >= 6 ? 2 : 3) : 4
    fallback ??= hole
    // Too many winning shots makes a dull hole.
    if (aces <= (index < 2 ? 22 : 12)) chosen = hole
  }
  const hole = chosen ?? fallback ?? openHole()
  laid.set(key, hole)
  return hole
}

/** A plain hole that always works, in case the dice never come up. */
function openHole(): Hole {
  return { tee: { x: 90, y: 500 }, cup: { x: 270, y: 90 }, planets: [{ x: 180, y: 300, r: 34, art: 1, mass: 34 * 34 * 1150 }], holes: [], pads: [], stars: [{ x: 70, y: 260 }, { x: 180, y: 180 }, { x: 290, y: 330 }], par: 3 }
}
