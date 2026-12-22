import assert from 'node:assert/strict'
import test from 'node:test'
import { seeded } from '../src/slot.ts'
import { BOSS_EVERY, FOES, PAIRS, friends, lightNeeded, makeOffers, pick, startRun, step, type OfferId, type Run } from '../src/swarm/game.ts'
import { loadSwarm, saveSwarm } from '../src/swarm/storage.ts'

const store = new Map<string, string>()
globalThis.localStorage = { getItem: key => store.get(key) ?? null, setItem: (key, value) => void store.set(key, value), removeItem: key => void store.delete(key) } as Storage

/** Runs from crowds and toward light. A casual player notices less, and picks at random. */
function play(seed: number, skill: 'casual' | 'sharp', limit = 1500): Run {
  const random = seeded(seed)
  const run = startRun()
  const sight = skill === 'sharp' ? 120 : 62
  const beat = skill === 'sharp' ? 5 : 16
  let move = { x: 0, y: 0 }
  for (let frame = 0; !run.over && run.time < limit; frame++) {
    if (run.offers.length) {
      const worth = (id: OfferId) => id.endsWith('+') ? 9 : id in run.powers ? 6 : id in PAIRS ? 5 : Object.entries(PAIRS).some(([power, charm]) => charm === id && power in run.powers && !run.charms[charm]) ? 5.5 : id === 'heart' ? 4 : 3
      pick(run, skill === 'sharp' ? run.offers.toSorted((a, b) => worth(b) - worth(a))[0] : run.offers[Math.floor(random() * run.offers.length)], random)
      continue
    }
    if (frame % beat === 0) {
      let [x, y] = [0, 0]
      for (const foe of [...run.foes.map(f => ({ ...f, reach: FOES[f.kind].size })), ...(skill === 'sharp' ? run.spits.map(s => ({ ...s, reach: 0 })) : [])]) {
        const [dx, dy] = [run.x - foe.x, run.y - foe.y]
        const gap = Math.max(1, Math.hypot(dx, dy) - foe.reach)
        if (gap > sight) continue
        const push = (sight - gap) / sight * 3 / Math.hypot(dx, dy)
        x += dx * push + dy * push * 0.5
        y += dy * push - dx * push * 0.5
      }
      const orb = run.orbs.toSorted((a, b) => Math.hypot(a.x - run.x, a.y - run.y) - Math.hypot(b.x - run.x, b.y - run.y))[0]
      if (orb) {
        const gap = Math.hypot(orb.x - run.x, orb.y - run.y) || 1
        x += (orb.x - run.x) / gap
        y += (orb.y - run.y) / gap
      }
      const length = Math.hypot(x, y)
      move = length > 0.1 ? { x: x / length, y: y / length } : { x: 0, y: 0 }
    }
    step(run, 1 / 60, move, random)
  }
  return run
}

test('sparks fire on their own, and light raises your level', () => {
  const random = seeded(2)
  const run = startRun()
  for (let i = 0; i < 60 * 40 && !run.offers.length; i++) step(run, 1 / 60, { x: Math.sin(i / 90), y: Math.cos(i / 90) }, random)
  assert.ok(run.kills > 0)
  assert.equal(run.level, 2)
  assert.equal(new Set(run.offers).size, 3)
  const time = run.time
  step(run, 1 / 60, { x: 1, y: 0 }, random)
  assert.equal(run.time, time, 'the world waits while you choose')
  assert.ok(pick(run, run.offers[0], random))
  assert.equal(run.offers.length, 0)
})

test('a full power and its charm combine into a final form', () => {
  for (const id of Object.keys(PAIRS) as (keyof typeof PAIRS)[]) {
    const run = startRun()
    run.powers[id] = 5
    run.charms[PAIRS[id]] = 0
    assert.ok(!makeOffers(run, seeded(1)).includes(`${id}+`))
    run.charms[PAIRS[id]] = 1
    run.offers = makeOffers(run, seeded(1))
    run.owed = 1
    assert.equal(run.offers[0], `${id}+`)
    assert.ok(pick(run, `${id}+`))
    assert.ok(run.evolved.includes(id))
    assert.ok(!makeOffers(run, seeded(1)).includes(`${id}+`))
  }
})

test('with everything learned, a level still offers a rest', () => {
  const run = startRun()
  for (const [power, charm] of Object.entries(PAIRS)) {
    run.powers[power as keyof typeof PAIRS] = 5
    run.charms[charm] = 4
    run.evolved.push(power as keyof typeof PAIRS)
  }
  assert.deepEqual(makeOffers(run, seeded(3)), ['rest'])
  assert.equal(friends(run).length, 14)
})

test('a boss arrives every three minutes', () => {
  const run = startRun()
  run.time = BOSS_EVERY - 0.01
  const events = step(run, 1 / 30, { x: 0, y: 0 }, seeded(1))
  assert.ok(events.some(event => event.type === 'boss' && event.kind === 'king'))
  const king = run.foes.find(foe => foe.kind === 'king')!
  king.hp = 0.1
  king.x = run.x + 60
  king.y = run.y
  run.safe = 99
  run.ready.spark = 0
  for (let i = 0; i < 60 && run.bosses === 0; i++) step(run, 1 / 60, { x: 0, y: 0 }, seeded(1))
  assert.equal(run.bosses, 1)
  assert.ok(run.orbs.some(orb => orb.kind === 'heart') || run.hp === run.max)
})

test('each level needs more light than the last', () => {
  for (let level = 1; level < 60; level++) assert.ok(lightNeeded(level + 1) > lightNeeded(level))
})

test('saves come back whole, and damaged ones are dropped', () => {
  store.clear()
  const run = play(4, 'casual', 50)
  saveSwarm(run)
  assert.deepEqual(loadSwarm().saved, JSON.parse(JSON.stringify(run)))
  for (const wreck of [{ hp: null }, { foes: [{ kind: 'dragon' }] }, { offers: ['laser'] }, { ready: {} }, { x: 'left' }]) {
    store.set('fag.swarm', JSON.stringify({ best: 12, saved: { ...run, ...wreck } }))
    assert.equal(loadSwarm().saved, null)
    assert.equal(loadSwarm().best, 12)
  }
})

test('a sharp player outlasts a casual one, and every run ends', () => {
  const seeds = [1, 2, 3, 4, 5, 6, 7, 8]
  const casual = seeds.map(seed => play(seed, 'casual'))
  const sharp = seeds.map(seed => play(seed, 'sharp'))
  const middle = (runs: Run[], of: (run: Run) => number) => runs.map(of).sort((a, b) => a - b)[4]
  for (const [name, runs] of [['casual', casual], ['sharp', sharp]] as const) console.log(name, runs.map(run => `${Math.round(run.time)}s L${run.level} ${run.score} k${run.kills} e${run.evolved.length}`).join(', '))
  assert.ok(middle(casual, run => run.time) > 90)
  assert.ok(middle(casual, run => run.time) < 330)
  assert.ok(middle(sharp, run => run.time) > middle(casual, run => run.time) * 1.4)
  assert.ok(sharp.every(run => run.over))
})
