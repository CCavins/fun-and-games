import assert from 'node:assert/strict'
import test from 'node:test'
import { seeded } from '../src/slot.ts'
import { BALL, HOLES, MAX_PULL, holeFor, holeScore, maxStrokes, planetAt, settleShot, simulate, solve, startRun, type Hole, type Run, type Vec } from '../src/comet/game.ts'
import { loadComet, saveComet } from '../src/comet/storage.ts'

const store = new Map<string, string>()
globalThis.localStorage = { getItem: key => store.get(key) ?? null, setItem: (key, value) => void store.set(key, value), removeItem: key => void store.delete(key) } as Storage

const empty: Hole = { tee: { x: 180, y: 500 }, cup: { x: 180, y: 100 }, planets: [], holes: [], pads: [], stars: [{ x: 180, y: 300 }, { x: 20, y: 20 }, { x: 340, y: 20 }], par: 2 }

/** Looks at a few shots, then plays the best one with a shaky hand. */
function play(seed: number, tries: number, shake: number): Run {
  const random = seeded(seed)
  const run = startRun(random)
  while (!run.over) {
    const hole = holeFor(run.seed, run.hole)
    let best: { pull: Vec; worth: number } | null = null
    const toCup = Math.atan2(run.ball.y - hole.cup.y, run.ball.x - hole.cup.x)
    for (let i = 0; i < tries; i++) {
      const angle = toCup + (random() - 0.5) * 2.4
      const power = 45 + random() * (MAX_PULL - 45)
      const pull = { x: Math.cos(angle) * power, y: Math.sin(angle) * power }
      const ball = simulate(hole, run, pull)
      const worth = (ball.end === 'cup' ? 1000 : ball.end === 'lost' || ball.end === 'swallowed' ? -900 : 0) - Math.hypot(ball.x - hole.cup.x, ball.y - hole.cup.y) + ball.stars.filter(Boolean).length * 60
      if (!best || worth > best.worth) best = { pull, worth }
    }
    const lean = (random() - 0.5) * shake
    const { x, y } = best!.pull
    settleShot(run, hole, simulate(hole, run, { x: x * Math.cos(lean) - y * Math.sin(lean), y: x * Math.sin(lean) + y * Math.cos(lean) }))
  }
  return run
}

test('a straight shot collects a star and drops in the cup', () => {
  const ball = simulate(empty, { ball: empty.tee, clock: 0, stars: [false, false, false] }, { x: 0, y: MAX_PULL })
  assert.equal(ball.end, 'cup')
  assert.deepEqual(ball.stars, [true, false, false])
})

test('planets bend a shot and catch the comet on their surface', () => {
  const planet = { x: 250, y: 300, r: 36, art: 0, mass: 36 * 36 * 1150 }
  const bent = simulate({ ...empty, planets: [planet], cup: { x: -400, y: 0 } }, { ball: empty.tee, clock: 0, stars: [true, true, true] }, { x: 0, y: 90 }, 1)
  assert.ok(bent.x > 184, `bent to ${bent.x}`)
  const landed = simulate({ ...empty, planets: [{ ...planet, x: 180 }] }, { ball: empty.tee, clock: 0, stars: [true, true, true] }, { x: 0, y: 90 })
  assert.equal(landed.end, 'land')
  assert.ok(Math.abs(Math.hypot(landed.x - 180, landed.y - 300) - 36 - BALL) < 1)
  // And it can leave again.
  const away = simulate({ ...empty, planets: [{ ...planet, x: 180 }] }, { ball: landed, clock: 0, stars: [true, true, true] }, { x: 0, y: -MAX_PULL })
  assert.ok(away.time > 0.3)
})

test('black holes and deep space return the comet for a stroke', () => {
  const random = seeded(1)
  const run = startRun(random)
  run.ball = { ...empty.tee }
  const pit = { ...empty, holes: [{ x: 180, y: 320, r: 17 }] }
  assert.equal(settleShot(run, pit, simulate(pit, run, { x: 0, y: 100 })), 'swallowed')
  assert.deepEqual([run.ball, run.strokes], [empty.tee, 1])
  assert.equal(settleShot(run, empty, simulate(empty, run, { x: MAX_PULL, y: 0 })), 'lost')
  assert.deepEqual([run.ball, run.strokes], [empty.tee, 2])
})

test('bounce pads turn a comet around', () => {
  const pad = { ...empty, pads: [{ x: 180, y: 300, r: 19 }], cup: { x: -400, y: 0 } }
  const ball = simulate(pad, { ball: empty.tee, clock: 0, stars: [true, true, true] }, { x: 0, y: 100 }, 1.2)
  assert.equal(ball.bounced, 1)
  assert.ok(ball.dy > 0)
})

test('a hole ends at the stroke limit', () => {
  const run = startRun(seeded(5))
  const hole = holeFor(run.seed, 0)
  for (let i = 1; i < maxStrokes(hole); i++) assert.equal(settleShot(run, hole, { ...simulate(hole, run, { x: 0, y: 1 }), end: 'lost' }), 'lost')
  assert.equal(settleShot(run, hole, { ...simulate(hole, run, { x: 0, y: 1 }), end: 'lost' }), 'gave up')
  assert.deepEqual([run.hole, run.strokes], [1, 0])
})

test('fewer strokes always score more', () => {
  for (const par of [2, 3, 4]) for (let strokes = 1; strokes < par + 2; strokes++) assert.ok(holeScore(par, strokes, 0) > holeScore(par, strokes + 1, 0))
})

test('every hole on fifty courses can be finished under par, with a clear tee and flag', () => {
  for (let seed = 0; seed < 50; seed++) {
    for (let index = 0; index < HOLES; index++) {
      const hole = holeFor(seed * 1013, index)
      const { best } = solve(hole)
      assert.ok(best < hole.par, `course ${seed} hole ${index + 1}: solver ${best}, par ${hole.par}`)
      assert.equal(hole.stars.length, 3)
      for (const planet of hole.planets) {
        const at = planetAt(planet, 0)
        for (const spot of [hole.tee, hole.cup]) assert.ok(Math.hypot(at.x - spot.x, at.y - spot.y) > planet.r + BALL, `course ${seed} hole ${index + 1}`)
      }
    }
  }
})

test('the same seed lays out the same course', () => {
  const [a, b] = [startRun(seeded(9)), startRun(seeded(9))]
  assert.equal(a.seed, b.seed)
  assert.deepEqual(a.ball, b.ball)
})

test('saves come back whole, and damaged ones are dropped', () => {
  store.clear()
  const run = startRun(seeded(3))
  const hole = holeFor(run.seed, 0)
  settleShot(run, hole, simulate(hole, run, { x: 10, y: 60 }))
  saveComet(run)
  assert.deepEqual(loadComet().saved, run)
  for (const wreck of [{ hole: 12 }, { ball: null }, { stars: [1] }, { card: [{}] }]) {
    store.set('fag.comet', JSON.stringify({ best: 70, saved: { ...run, ...wreck } }))
    assert.deepEqual([loadComet().best, loadComet().saved], [70, null])
  }
})

test('careful players score higher', () => {
  const seeds = Array.from({ length: 12 }, (_, i) => i + 1)
  const total = (runs: Run[]) => runs.map(run => run.score).sort((a, b) => a - b)[6]
  const casual = seeds.map(seed => play(seed, 4, 0.24))
  const sharp = seeds.map(seed => play(seed, 30, 0.05))
  const best = seeds.map(seed => play(seed, 200, 0.005))
  const show = (runs: Run[]) => `${total(runs)} in ${runs[0].card.reduce((sum, line) => sum + line.strokes, 0)} strokes, top ${Math.max(...runs.map(run => run.score))}`
  console.log(`Comet Golf: casual ${show(casual)} | sharp ${show(sharp)} | best ${show(best)}`)
  assert.ok(total(sharp) > total(casual) * 1.3)
  assert.ok(total(best) > total(sharp))
})
