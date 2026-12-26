import assert from 'node:assert/strict'
import test from 'node:test'
import { heartsOf, meters, rescue, startRun, step, type Event, type Run } from '../src/ridge/game.ts'
import { NO_STOCK, STOCK, activeGoals, buyItem, buyPart, buyTruck, claimGoals, emptyGarage } from '../src/ridge/garage.ts'
import { clearRidge, loadGarage, loadRidge, saveGarage, saveRidge } from '../src/ridge/storage.ts'
import { enterDaily, leaveDaily, reseed, seeded } from '../src/slot.ts'

const fresh = () => startRun(seeded(3))
const play = (run: Run, frames: number, lean = 0, jump = false) => {
  const events: Event[] = []
  for (let i = 0; i < frames; i++) events.push(...step(run, { jump: jump && !i, lean }, 1 / 60))
  return events
}
/** Drives to the next ramp, then holds a flip for the given time and coasts to the landing. */
const stunt = (run: Run, lean: number, hold: number, ground = 0) => {
  const events: Event[] = []
  while (run.grounded) events.push(...play(run, 1, ground))
  events.push(...play(run, Math.round(hold * 60), lean))
  while (!run.grounded && !run.over) events.push(...play(run, 1))
  return events
}

test('the truck smashes the first crates, launches off a ramp and refuels', () => {
  const run = fresh()
  const events = play(run, 700)
  assert.ok(run.smashed >= 2)
  assert.equal(run.lives, 3)
  assert.equal(run.flips, 0)
  assert.ok(events.some(event => event.type === 'launch'))
  assert.ok(events.some(event => event.type === 'pickup' && event.prop.kind === 'fuel'))
  assert.ok(events.some(event => event.type === 'pickup' && event.prop.kind === 'star'))
  assert.ok(run.score >= meters(run) + 150)
})

test('gas and brake change speed on the ground and only there', () => {
  const speeds = [-1, 0, 1].map(lean => {
    const run = fresh()
    run.props = []
    play(run, 90, lean)
    return run
  })
  assert.ok(speeds[0]!.speed < 100 && speeds[1]!.speed < 160 && speeds[2]!.speed > 210)
  assert.ok(speeds[2]!.fuel < speeds[1]!.fuel)
  const run = speeds[2]!
  const before = run.speed
  play(run, 20, -1, true)
  assert.equal(run.speed, before)
})

test('a faster truck flies longer off the same ramp', () => {
  const air = [-1, 0, 1].map(lean => {
    const run = fresh()
    while (run.grounded) play(run, 1, lean)
    let frames = 0
    while (!run.grounded) frames += play(run, 1).length + 1
    assert.equal(run.lives, 3)
    return frames
  })
  assert.ok(air[0]! < air[1]! && air[1]! < air[2]!, air.join())
})

test('flips pay on landing, count as they turn, and two in one flight pay four times as much', () => {
  for (const lean of [-1, 1]) {
    const run = fresh()
    const coasting = fresh()
    stunt(coasting, 0, 0.66)
    const events = stunt(run, lean, 0.66)
    assert.ok(events.some(event => event.type === 'spin' && event.count === 1))
    const landing = events.find(event => event.type === 'land')
    assert.ok(landing?.type === 'land' && landing.flips === 1 && landing.points >= 250 && landing.streak === 1)
    assert.ok(run.boost > 0 && run.streak === 1 && run.lives === 3)
    assert.ok(Math.abs(run.fuel - coasting.fuel - 3) < 1e-6)
  }
  const run = fresh()
  run.props = [{ kind: 'kicker', x: 200, height: 0 }]
  const landing = stunt(run, -1, 1.38, 1).find(event => event.type === 'land')
  assert.ok(landing?.type === 'land' && landing.flips === 2 && landing.points >= 1000, JSON.stringify(landing))
})

test('a streak multiplies ramp flips, a hop flip stays flat, and a roof landing resets it', () => {
  const run = fresh()
  const first = stunt(run, -1, 0.66).find(event => event.type === 'land')
  const second = stunt(run, -1, 0.66).find(event => event.type === 'land')
  assert.ok(first?.type === 'land' && second?.type === 'land')
  assert.equal(second.streak, 2)
  assert.ok(second.points >= 500 && second.points > first.points)
  run.props = []
  const fuel = run.fuel
  const hop = [...play(run, 40, 1, true), ...play(run, 30)].find(event => event.type === 'land')
  assert.ok(hop?.type === 'land' && hop.flips === 1 && hop.points < 300 && hop.streak === 0)
  assert.equal(run.streak, 2)
  assert.ok(run.fuel < fuel)
  play(run, 90)
  const crash = [...play(run, 24, 1, true), ...play(run, 42)]
  assert.ok(crash.some(event => event.type === 'crash'))
  assert.equal(run.lives, 2)
  assert.equal(run.streak, 0)
})

test('empty fuel and the last bad landing both end a run exactly once', () => {
  for (const fuel of [0.01, 100]) {
    const run = fresh()
    run.fuel = fuel
    run.lives = 1
    run.props = []
    const events = [...play(run, 24, 1, true), ...play(run, 60)]
    assert.equal(events.filter(event => event.type === 'over').length, 1)
    assert.equal(run.lives, fuel === 100 ? 0 : 1)
    const ended = structuredClone(run)
    play(run, 60, 1, true)
    assert.deepEqual(run, ended)
  }
})

test('flipping off ramps beats idle driving across seeded tracks with bounded scenery', () => {
  for (let seed = 1; seed <= 20; seed++) {
    const race = (active: boolean) => {
      const run = startRun(seeded(seed))
      let turned = 0
      for (let frame = 0; frame < 60 * 400 && !run.over; frame++) {
        if (run.grounded) turned = 0
        const lean = active && !run.grounded && run.ramped && turned < 5 && run.vy > -150 ? -1 : 0
        turned += Math.abs(lean) * 9 / 60
        // Both drivers know to hop a boulder.
        const jump = run.props.some(prop => prop.kind === 'rock' && prop.x - run.x > 40 && prop.x - run.x < 80)
        step(run, { jump, lean }, 1 / 60)
        assert.ok(run.props.length < 50)
      }
      assert.ok(run.over)
      return run
    }
    const idle = race(false)
    const active = race(true)
    assert.equal(idle.lives, 3)
    assert.ok(meters(idle) >= 450 && idle.score < 5000)
    assert.ok(meters(active) > meters(idle) && active.score > idle.score * 4, `seed ${seed}: ${active.score} vs ${idle.score}`)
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
  play(run, 400)
  play(run, 10, -1)
  assert.ok(!run.grounded && run.ramped)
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

test('a boulder costs a heart unless it is jumped, and mud slows a truck down', () => {
  const driving = fresh()
  driving.props = [{ kind: 'rock', x: 200, height: 0 }]
  assert.ok(play(driving, 120).some(event => event.type === 'crash'))
  assert.equal(driving.lives, 2)
  const jumping = fresh()
  jumping.props = [{ kind: 'rock', x: 200, height: 0 }]
  const events: Event[] = []
  while (jumping.x < 300) {
    const jump = jumping.grounded && 200 - jumping.x < 75 && 200 - jumping.x > 50
    events.push(...step(jumping, { jump, lean: 0 }, 1 / 60))
  }
  assert.ok(events.some(event => event.type === 'cleared'))
  assert.equal(jumping.lives, 3)
  assert.equal(jumping.rocks, 1)
  const muddy = fresh()
  muddy.props = [{ kind: 'mud', x: 120, height: 0 }]
  assert.equal(play(muddy, 60).filter(event => event.type === 'splash').length, 1)
  assert.ok(muddy.speed < 140)
})

test('coins buy trucks and parts, goals pay out once and move up', () => {
  const garage = emptyGarage()
  assert.equal(buyTruck(garage, 'ember'), false)
  garage.coins = 400
  assert.ok(buyTruck(garage, 'ember'))
  assert.ok(buyPart(garage, 'engine'))
  assert.equal(garage.coins, 100)
  assert.equal(garage.rig.engine, 1)
  assert.ok(buyTruck(garage, 'bolt') && garage.coins === 100)
  const goals = activeGoals(garage)
  assert.equal(goals.length, 3)
  const stats = { meters: 320, flips: 0, smashed: 0, stars: 0, doubles: 0, rocks: 0 }
  assert.deepEqual(claimGoals(garage, stats).map(goal => goal.id), ['meters'])
  assert.deepEqual(claimGoals(garage, stats), [])
  assert.ok(!activeGoals(garage).some(goal => goal.id === 'meters' && goal.tier === 0))
})

test('power-ups stack in stock, change one drive, and a rescue refuels and heals', () => {
  const garage = emptyGarage()
  assert.equal(buyItem(garage, 'fuel'), false)
  garage.coins = 5000
  assert.ok(buyItem(garage, 'fuel') && buyItem(garage, 'fuel') && !buyItem(garage, 'fuel'))
  assert.deepEqual([garage.coins, garage.stock], [600, { ...NO_STOCK, fuel: 2 }])
  const plain = startRun(seeded(3))
  const long = startRun(seeded(3), STOCK, 'fuel')
  const tough = startRun(seeded(3), STOCK, 'heart')
  assert.equal(tough.lives, 4)
  plain.props = long.props = []
  play(plain, 120)
  play(long, 120)
  assert.ok(100 - long.fuel < (100 - plain.fuel) * 0.75)
  plain.lives = 1
  assert.equal(rescue(plain).length, 1)
  assert.deepEqual([plain.fuel, plain.lives], [100, 2])
  for (let i = 0; i < 5; i++) rescue(plain)
  assert.equal(plain.lives, heartsOf(plain))
  plain.over = true
  assert.deepEqual(rescue(plain), [])
})

test('the rig goes with the drive, and an older save without one still loads', () => {
  const run = startRun(seeded(3), { ...STOCK, truck: 'bus', tank: 2 })
  assert.equal(run.lives, 4)
  const stock = fresh()
  stock.props = run.props = []
  play(run, 120)
  play(stock, 120)
  assert.ok(run.fuel > stock.fuel)
  const slots = new Map<string, string>()
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
    getItem: (key: string) => slots.get(key) ?? null,
    setItem: (key: string, value: string) => slots.set(key, value),
  } })
  const old = fresh()
  play(old, 200)
  const { rig: _rig, coins: _coins, stars: _stars, doubles: _doubles, rocks: _rocks, pack: _pack, paid: _paid, ...legacy } = old
  slots.set('fag.ridge', JSON.stringify({ best: 9, saved: legacy }))
  assert.equal(loadRidge().saved?.rig.truck, 'bolt')
  const garage = emptyGarage()
  garage.coins = 77
  saveGarage(garage)
  saveRidge(old)
  assert.equal(loadGarage().coins, 77)
  assert.equal(loadRidge().best, Math.max(9, old.score))
})
