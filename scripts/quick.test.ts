import assert from 'node:assert/strict'
import test from 'node:test'
import { MAX_LEVEL, NO_LEVELS, NO_STOCK, UPGRADES, earnings, metres, price, rocket, startFlight, step as fly, tap, type Levels } from '../src/fling/game.ts'
import { clearCamp, loadCamp, saveCamp } from '../src/fling/storage.ts'
import { BRANCH, WATER, score, startSwing, step as swing, target } from '../src/swing/game.ts'
import { loadSwinging, saveSwinging } from '../src/swing/storage.ts'

const storage = new Map<string, string>()
Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
  getItem: (key: string) => storage.get(key) ?? null,
  setItem: (key: string, value: string) => storage.set(key, value),
} })

const dt = 1 / 60

function flight(levels: Levels, seed: number) {
  const run = startFlight(levels, seed)
  run.swing = 0.65
  tap(run)
  run.swing = 0.8
  tap(run)
  let time = 0
  while (run.phase === 'flight' && time < 600) {
    time += dt
    const hold = run.vy < -40 && run.y < 200
    fly(run, { boost: hold, glide: hold }, dt)
  }
  return run
}

test('two taps fire the cannon, and every flight comes to rest', () => {
  for (let seed = 1; seed <= 30; seed++) {
    const run = flight(NO_LEVELS, seed)
    assert.equal(run.phase, 'done', `seed ${seed}`)
    assert.ok(metres(run) >= 150, `seed ${seed} flew ${metres(run)} m`)
  }
})

test('even a badly timed launch with no boost goes a good way', () => {
  for (let seed = 1; seed <= 30; seed++) {
    const run = startFlight(NO_LEVELS, seed)
    run.swing = 0.05
    tap(run)
    run.swing = 0.02
    tap(run)
    for (let time = 0; run.phase === 'flight' && time < 600; time += dt) fly(run, { boost: false, glide: false }, dt)
    assert.equal(run.phase, 'done', `seed ${seed}`)
    assert.ok(metres(run) >= 100, `seed ${seed} flew ${metres(run)} m`)
  }
})

test('gliding never spends boost, and saved boost lifts a slide back into the air', () => {
  const run = startFlight(NO_LEVELS, 4)
  tap(run)
  tap(run)
  for (let time = 0; !run.sliding && time < 600; time += dt) fly(run, { boost: false, glide: true }, dt)
  assert.equal(run.phase, 'flight')
  assert.equal(run.fuel, run.tank)
  for (let i = 0; i < 40; i++) fly(run, { boost: true, glide: false }, dt)
  assert.ok(run.y > 60, `only reached ${run.y}`)
  assert.ok(run.fuel < run.tank && run.fuel > 0)
  const left = run.fuel
  for (let i = 0; i < 20; i++) fly(run, { boost: false, glide: true }, dt)
  assert.equal(run.fuel, left)
})

test('one-flight extras change that flight, and a second wind is used once', () => {
  const plain = startFlight(NO_LEVELS, 8)
  const packed = startFlight(NO_LEVELS, 8, ['mega', 'tank', 'wind'])
  assert.equal(packed.tank, plain.tank * 2)
  for (const run of [plain, packed]) {
    tap(run)
    tap(run)
  }
  assert.ok(packed.vx > plain.vx * 1.25)
  let winds = 0
  for (let time = 0; packed.phase === 'flight' && time < 600; time += dt) winds += fly(packed, { boost: false, glide: false }, dt).filter(event => event.type === 'wind').length
  assert.equal(winds, 1)
  assert.equal(packed.phase, 'done')
})

test('holding glides at once, even while climbing, and carries the flight farther', () => {
  const far = (glide: boolean) => Array.from({ length: 30 }, (_, i) => {
    const run = startFlight(NO_LEVELS, i + 1)
    run.swing = 0.65
    tap(run)
    run.swing = 0.8
    tap(run)
    fly(run, { boost: false, glide }, dt)
    assert.equal(run.gliding, glide)
    for (let time = 0; run.phase === 'flight' && time < 600; time += dt) fly(run, { boost: false, glide }, dt)
    assert.equal(run.phase, 'done')
    return metres(run)
  }).reduce((a, b) => a + b, 0)
  assert.ok(far(true) > far(false) * 1.3, `${far(true)} against ${far(false)}`)
})

test('a rescue rocket refills the tank and lifts a slide, but never a finished flight', () => {
  const run = startFlight(NO_LEVELS, 4)
  assert.deepEqual(rocket(run), [])
  tap(run)
  tap(run)
  for (let time = 0; !run.sliding && time < 600; time += dt) fly(run, { boost: true, glide: false }, dt)
  assert.equal(run.fuel, 0)
  assert.equal(rocket(run).length, 1)
  assert.equal(run.fuel, run.tank)
  for (let i = 0; i < 30; i++) fly(run, { boost: false, glide: false }, dt)
  assert.ok(run.y > 150)
  run.phase = 'done'
  assert.deepEqual(rocket(run), [])
})

test('upgrades carry the penguin much farther', () => {
  const full = Object.fromEntries(UPGRADES.map(item => [item.id, MAX_LEVEL])) as Levels
  const average = (levels: Levels) => Array.from({ length: 20 }, (_, i) => metres(flight(levels, i + 1))).reduce((a, b) => a + b, 0) / 20
  const bare = average(NO_LEVELS)
  const kitted = average(full)
  assert.ok(bare >= 1000 && bare < 2600, `bare ${bare}`)
  assert.ok(kitted > bare * 3, `kitted ${kitted} against ${bare}`)
})

test('the first flight earns enough for an upgrade, and milestones pay once', () => {
  const run = flight(NO_LEVELS, 3)
  // About the weakest launch there is, with no coins picked up.
  run.x = 100 * 12
  run.coins = 0
  const first = earnings(run, 0)
  assert.ok(first.picked + first.distance + first.bonus >= price(0)!)
  assert.equal(earnings(run, 110).bonus, 0)
  assert.equal(price(MAX_LEVEL), null)
})

test('workshop progress is saved, and a reset keeps the record and the collection', () => {
  storage.clear()
  saveCamp({ best: 420, coins: 90, levels: { ...NO_LEVELS, cannon: 3, magnet: 99 }, flights: 7, stock: { ...NO_STOCK, wind: 3 }, armed: 'wind', skins: ['penguin', 'fox'], skin: 'fox', trails: ['frost'], trail: 'frost' })
  assert.deepEqual([loadCamp().stock.wind, loadCamp().armed, loadCamp().skins, loadCamp().skin, loadCamp().trail], [3, 'wind', ['penguin', 'fox'], 'fox', 'frost'])
  assert.equal(loadCamp().levels.magnet, MAX_LEVEL)
  assert.equal(loadCamp().levels.cannon, 3)
  clearCamp()
  assert.deepEqual(loadCamp(), { best: 420, coins: 0, levels: NO_LEVELS, flights: 0, stock: NO_STOCK, armed: null, skins: ['penguin', 'fox'], skin: 'fox', trails: ['frost'], trail: 'frost' })
  // Extras packed under the old shop move into stock, and things never bought are not worn or armed.
  storage.set('fag.fling', JSON.stringify({ coins: 5, packed: ['mega', 'rocket'], armed: 'tank', skin: 'dragon', trail: 'gold' }))
  const old = loadCamp()
  assert.deepEqual([old.coins, old.stock, old.armed, old.skin, old.trail], [5, { ...NO_STOCK, mega: 1 }, null, 'penguin', null])
})

test('the monkey waits on its branch, then grabs the circled vine', () => {
  const run = startSwing(5)
  for (let i = 0; i < 60; i++) swing(run, false, dt)
  assert.deepEqual([run.x, run.y, run.started], [BRANCH.x, BRANCH.y, false])
  assert.equal(target(run), 0)
  const events = swing(run, true, dt)
  assert.ok(events.some(event => event.type === 'grab'))
  assert.equal(run.held, 0)
  for (let i = 0; i < 600; i++) swing(run, true, dt)
  assert.equal(run.over, false, 'a held vine never drops the monkey in the river')
  assert.ok(run.y < WATER - 40)
})

test('good timing swings a long way, and letting go for good ends in the river', () => {
  let longest = 0
  for (let seed = 1; seed <= 8; seed++) {
    const run = startSwing(seed)
    let holding = true
    let wait = 0
    for (let t = 0; t < 120 && !run.over; t += dt) {
      if (run.held >= 0) {
        const anchor = run.anchors[run.held]!
        if (Math.atan2(run.x - anchor.x, run.y - anchor.y) > 0.5 && run.vx > 0) {
          holding = false
          wait = 0.14
        }
      } else if (!holding) {
        wait -= dt
        if (wait <= 0 && run.vy > -120) holding = true
      }
      swing(run, holding, dt)
    }
    longest = Math.max(longest, score(run))
    for (let t = 0; t < 10 && !run.over; t += dt) swing(run, false, dt)
    assert.equal(run.over, true)
  }
  assert.ok(longest > 500, `best ${longest}`)
})

test('the monkey can fly off the top and fall back into view', () => {
  const run = startSwing(5)
  swing(run, true, dt)
  swing(run, false, dt)
  Object.assign(run, { x: 400, y: 60, vx: 100, vy: -600 })
  let top = 0
  for (let i = 0; i < 100; i++) {
    swing(run, false, dt)
    top = Math.min(top, run.y)
  }
  assert.ok(top < -80, `rose to ${top}`)
  assert.ok(run.y > 0 && !run.over)
})

test('the swinging record only goes up', () => {
  storage.clear()
  saveSwinging(300, 250)
  saveSwinging(120, 100)
  assert.deepEqual(loadSwinging(), { best: 300, distance: 250 })
})
