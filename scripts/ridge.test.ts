import assert from 'node:assert/strict'
import test from 'node:test'
import { meters, startRun, step, type Event, type Run } from '../src/ridge/game.ts'
import { clearRidge, loadRidge, saveRidge } from '../src/ridge/storage.ts'
import { enterDaily, leaveDaily, reseed, seeded } from '../src/slot.ts'

const fresh = () => startRun(seeded(3))
const play = (run: Run, frames: number, tilt = 0, jump = false) => {
  const events: Event[] = []
  for (let i = 0; i < frames; i++) events.push(...step(run, { jump: jump && !i, tilt }, 1 / 60))
  return events
}

test('the truck smashes the first pile, launches off a ramp and refuels', () => {
  const run = fresh()
  const events = play(run, 350)
  assert.equal(run.smashed, 2)
  assert.equal(run.lives, 3)
  assert.ok(events.some(event => event.type === 'launch'))
  assert.ok(events.some(event => event.type === 'pickup' && event.prop.kind === 'fuel'))
  assert.ok(run.fuel > 90 && run.fuel <= 100)
  assert.ok(run.score >= meters(run) + 210)
})

test('front and back flips pay only on landing and trigger nitro', () => {
  for (const tilt of [-1, 1]) {
    const run = fresh()
    play(run, 46, tilt, true)
    assert.equal(run.grounded, false)
    assert.equal(run.flips, 0)
    assert.ok(!play(run, 1, 0, true).some(event => event.type === 'jump'))
    const events = play(run, 20)
    assert.ok(events.some(event => event.type === 'land' && event.flips === 1 && event.points >= 250))
    assert.ok(run.boost > 0 && run.speed > 165)
    assert.equal(run.lives, 3)
  }
})

test('roof landings cost a heart and mines can be jumped', () => {
  const run = fresh()
  play(run, 24, 1, true)
  play(run, 42)
  assert.equal(run.lives, 2)
  assert.equal(run.flips, 0)
  for (const jump of [true, false]) {
    const truck = fresh()
    truck.props = [{ kind: 'mine', x: 72, height: 0 }]
    play(truck, 65, 0, jump)
    assert.equal(truck.lives, jump ? 3 : 2)
  }
})

test('empty fuel and the last hit both end a run exactly once', () => {
  for (const fuel of [0.01, 100]) {
    const run = fresh()
    run.fuel = fuel
    run.lives = 1
    run.props = [{ kind: 'mine', x: 60, height: 0 }]
    const events = play(run, 100)
    assert.equal(events.filter(event => event.type === 'over').length, 1)
    assert.equal(run.lives, fuel === 100 ? 0 : 1)
    const ended = structuredClone(run)
    play(run, 60, 1, true)
    assert.deepEqual(run, ended)
  }
})

test('timed jumps beat idle driving across seeded tracks with bounded scenery', () => {
  for (let seed = 1; seed <= 20; seed++) {
    const race = (active: boolean) => {
      const run = startRun(seeded(seed))
      for (let frame = 0; frame < 60 * 240 && !run.over; frame++) {
        const jump = active && run.props.some(p => p.kind === 'mine' && p.x > run.x && p.x - run.x < run.speed * 0.42)
        step(run, { jump, tilt: 0 }, 1 / 60)
        assert.ok(run.props.length < 50)
      }
      assert.ok(run.over)
      return run
    }
    const idle = race(false)
    const active = race(true)
    assert.ok(meters(active) >= 450)
    assert.ok(active.score > idle.score, `seed ${seed}: ${active.score} vs ${idle.score}`)
  }
})

test('resume a jump and its upcoming track, preserve records and isolate daily runs', () => {
  const slots = new Map<string, string>()
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
    getItem: (key: string) => slots.get(key) ?? null,
    setItem: (key: string, value: string) => slots.set(key, value),
    removeItem: (key: string) => slots.delete(key),
  } })
  const run = fresh()
  play(run, 30, -1, true)
  saveRidge(run)
  const restored = loadRidge().saved!
  assert.deepEqual(restored, run)
  play(run, 500)
  play(restored, 500)
  assert.deepEqual(restored, run)
  enterDaily('ridge', '2026-12-23')
  const daily = startRun()
  reseed()
  assert.deepEqual(startRun(), daily)
  assert.equal(loadRidge().saved, null)
  leaveDaily()
  saveRidge(run)
  clearRidge()
  assert.deepEqual(loadRidge(), { saved: null, best: run.score, distance: meters(run) })
  slots.set('fag.ridge', JSON.stringify({ best: 310, saved: { ...run, props: [{ kind: 'bad' }] } }))
  assert.equal(loadRidge().saved, null)
  assert.equal(loadRidge().best, 310)
})
