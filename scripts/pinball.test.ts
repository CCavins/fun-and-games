import assert from 'node:assert/strict'
import test from 'node:test'
import { FLIPPER, H, LANE, R, W, awaiting, inLane, mission, nudge, startRun, step, type Ball, type Event, type Run } from '../src/pinball/game.ts'
import { TABLES, type TableId } from '../src/pinball/tables.ts'
import { loadPinball, savePinball } from '../src/pinball/storage.ts'
import { seeded } from '../src/slot.ts'

const storage = new Map<string, string>()
Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
  getItem: (key: string) => storage.get(key) ?? null,
  setItem: (key: string, value: string) => storage.set(key, value),
} })

const idle = { left: false, right: false, plunger: false }

function play(run: Run, seconds: number, input = idle): Event[] {
  const events: Event[] = []
  for (let t = 0; t < seconds; t += 1 / 60) events.push(...step(run, input, 1 / 60))
  return events
}

/** A ball in flight, away from the lane. */
function loose(run: Run, x: number, y: number, vx = 0, vy = 0): Ball {
  const ball = run.balls[0]!
  Object.assign(ball, { x, y, vx, vy })
  run.fresh = false
  run.skill = -1
  return ball
}

const launch = (run: Run, pull = 0.5) => [...play(run, pull, { ...idle, plunger: true }), ...play(run, 1 / 60)]

test('holding and letting go launches the ball out of the lane at any strength', () => {
  for (const table of TABLES) for (const pull of [0.02, 0.45, 1.2]) {
    const run = startRun(table.id)
    play(run, 1)
    assert.equal(awaiting(run), true, 'the ball waits to be launched')
    assert.ok(launch(run, pull).some(event => event.type === 'launch'))
    play(run, 1)
    assert.ok(run.balls.every(ball => !inLane(ball)), `${table.id} at ${pull} left the lane`)
    assert.ok(run.save > 0, 'ball save starts')
  }
})

test('a simple player finishes games on every table without the ball escaping or sticking', t => {
  const real = Math.random
  t.after(() => { Math.random = real })
  for (const table of TABLES) for (let seed = 1; seed <= 6; seed++) {
    const rand = seeded(seed * 31)
    Math.random = rand
    const run = startRun(table.id)
    const flips = { left: 0, right: 0 }
    let hold = 0
    let changed = 0
    let score = 0
    let time = 0
    while (!run.over && time < 600) {
      time += 1 / 60
      const input = { left: flips.left > 0, right: flips.right > 0, plunger: false }
      if (awaiting(run)) {
        hold += 1 / 60
        input.plunger = hold < 0.4
        if (!input.plunger) hold = 0
      }
      for (const ball of run.balls) {
        assert.ok(ball.x > 0 && ball.x < W && ball.y > 0, `${table.id} ball left the table at ${ball.x},${ball.y}`)
        if (ball.y < 505 || ball.y > 565 || ball.vy < -50 || inLane(ball)) continue
        for (const side of ['left', 'right'] as const) {
          const near = side === 'left' ? ball.x > 100 && ball.x < 170 : ball.x > 162 && ball.x < 232
          if (near && flips[side] < -0.1 && rand() < 0.3) flips[side] = 0.18
        }
      }
      flips.left -= 1 / 60
      flips.right -= 1 / 60
      step(run, input, 1 / 60)
      if (run.score !== score) {
        score = run.score
        changed = time
      }
      assert.ok(time - changed < 40, `${table.id} seed ${seed} stopped scoring: ${JSON.stringify(run.balls)}`)
    }
    assert.ok(run.over || run.score > 100000, `${table.id} seed ${seed} never ended`)
    assert.ok(run.score > 3000, `${table.id} scored ${run.score}`)
  }
})

test('a ball lost early comes straight back, a later one costs a ball and pays the bonus', () => {
  const run = startRun('orbit')
  launch(run)
  loose(run, 166, H + 10, 0, 100)
  run.save = 5
  let events = play(run, 1.5)
  assert.ok(events.some(event => event.type === 'saved'))
  assert.equal(run.ball, 1)
  assert.equal(run.balls.length, 1)

  run.save = 0
  run.tally = { bumpers: 10, ramps: 2, targets: 4 }
  run.mult = 2
  const before = run.score
  loose(run, 166, H + 19, 0, 300)
  run.queue = 0
  events = play(run, 0.1)
  assert.equal(events.find(event => event.type === 'ballEnd')?.points, (1000 + 3000 + 1000) * 2)
  assert.ok(run.score >= before + 10000)
  assert.equal(run.ball, 2)
  play(run, 2)
  assert.equal(awaiting(run), true)
  assert.equal(run.mult, 1)

  run.ball = 3
  loose(run, 166, H + 19, 0, 300)
  run.save = 0
  assert.ok(play(run, 0.1).some(event => event.type === 'over'))
  assert.equal(run.over, true)
})

test('a full bank lights the lock, and two locks start a three-ball multiball', () => {
  const run = startRun('orbit')
  launch(run)
  const bank = TABLES[0]!.banks[0]!
  for (let t = 0; t < 3; t++) {
    const [x1, y1, x2, y2] = bank.targets[t]!
    loose(run, (x1 + x2) / 2 + 20, (y1 + y2) / 2 - 6, -500, 0)
    play(run, 0.06)
  }
  assert.equal(run.lockLit, true)
  play(run, 2)
  assert.equal(run.down[0], 0, 'targets stand up again')

  const scoop = TABLES[0]!.scoop
  const shoot = () => {
    Object.assign(run.balls[0]!, { x: scoop.x, y: scoop.y, vx: 0, vy: 0, cool: 0, held: 0, ramp: -1 })
    return play(run, 1 / 60)
  }
  assert.ok(shoot().some(event => event.type === 'lock'))
  assert.equal(run.locked, 1)
  run.lockLit = true
  const events = shoot()
  assert.ok(events.some(event => event.type === 'multiball'))
  run.save = 30
  play(run, 3)
  assert.equal(run.multiball, true)
  assert.equal(run.balls.length + run.queue, 3)
})

test('missions count the right shots, and finishing them all doubles the points', () => {
  const run = startRun('temple')
  launch(run)
  run.mission = TABLES[2]!.missions.length - 1
  run.progress = mission(run).need - 1
  assert.equal(mission(run).task, 'bank')
  run.down = [3, 0]
  const [x1, y1, x2, y2] = TABLES[2]!.banks[0]!.targets[2]!
  loose(run, (x1 + x2) / 2 + 18, (y1 + y2) / 2 - 5, -500, 0)
  const events = play(run, 0.06)
  assert.ok(events.some(event => event.type === 'wizard'))
  assert.equal(run.stage, 1)
  assert.equal(run.mission, 0)
  assert.ok(run.frenzy > 29)
})

test('the kickback saves one ball from the left outlane', () => {
  const run = startRun('manor')
  launch(run)
  run.save = 0
  loose(run, 20, 530, 0, 100)
  assert.ok(play(run, 1 / 60).some(event => event.type === 'kickback'))
  play(run, 0.4)
  assert.ok(run.balls[0]!.y < 420, 'it comes back up into play')
  assert.equal(run.kickback, false)
})

test('nudging helps, but too much of it tilts and the flippers rest', () => {
  const run = startRun('orbit')
  launch(run)
  loose(run, 166, 300)
  for (let i = 0; i < 3; i++) assert.equal(nudge(run).some(event => event.type !== 'nudge'), false)
  assert.ok(nudge(run).some(event => event.type === 'warn'))
  assert.ok(nudge(run).some(event => event.type === 'tilt'))
  assert.equal(run.save, 0)
  play(run, 0.3, { left: true, right: true, plunger: false })
  assert.equal(run.left, FLIPPER.rest)
  assert.equal(run.right, FLIPPER.rest)
})

test('a resting flipper and a raised one both hold the ball without it sinking through', () => {
  const run = startRun('orbit')
  launch(run)
  run.save = 0
  loose(run, FLIPPER.left + 24, FLIPPER.y - 40)
  play(run, 2, { left: true, right: false, plunger: false })
  assert.equal(run.balls.length, 1)
  assert.ok(run.balls[0]!.y < FLIPPER.y)
})

test('a saved game comes back with the ball in the lane and the score kept, per table', () => {
  storage.clear()
  const run = startRun('manor')
  launch(run)
  play(run, 1)
  run.score = 12345
  run.ball = 2
  savePinball(run)
  const loaded = loadPinball()
  assert.equal(loaded.best, 12345)
  assert.deepEqual(loaded.tables, { orbit: 0, manor: 12345, temple: 0 })
  assert.equal(loaded.saved?.score, 12345)
  assert.equal(loaded.saved?.ball, 2)
  assert.equal(loaded.saved!.balls.length, 1)
  assert.ok(Math.abs(loaded.saved!.balls[0]!.x - LANE.x) < 1 && loaded.saved!.balls[0]!.y > LANE.floor - R - 3)
  loaded.saved!.over = true
  savePinball(loaded.saved)
  assert.equal(loadPinball().saved, null)
  storage.set('fag.pinball', JSON.stringify({ best: 5, saved: { table: 'nowhere' as TableId } }))
  assert.equal(loadPinball().saved, null)
})
