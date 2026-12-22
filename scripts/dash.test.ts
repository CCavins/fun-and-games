import assert from 'node:assert/strict'
import test from 'node:test'
import { AIR_TIME, jump, row, speed, startRun, steer, step, type Item, type Run } from '../src/dash/game.ts'
import { loadDash, saveDash } from '../src/dash/storage.ts'
import { seeded } from '../src/slot.ts'

const storage = new Map<string, string>()
Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
  getItem: (key: string) => storage.get(key) ?? null,
  setItem: (key: string, value: string) => storage.set(key, value),
} })
const at = (item: Partial<Item>, extra: Partial<Run> = {}): Run => ({ ...startRun(), spawn: 1e6, items: [{ kind: 'rock', lane: 1, y: 450, ...item }], ...extra })
const types = (run: Run, dt = 0.01) => step(run, dt).events.map(event => event.type)

test('steering stays on the road and a rock costs a life', () => {
  assert.equal(steer(startRun(), -1).lane, 0)
  assert.equal(steer({ ...startRun(), lane: 0 }, -1).lane, 0)
  const hit = step(at({}, { lives: 1 }), 0.01)
  assert.equal(hit.events[0].type, 'hit')
  assert.equal(hit.run.over, true)
  assert.deepEqual(types(at({}, { grace: 1 })), [])
})

test('logs must be jumped, rocks cannot be, and shields absorb one crash', () => {
  assert.deepEqual(types(at({ kind: 'log' })), ['hit'])
  assert.deepEqual(types(at({ kind: 'log' }, { air: AIR_TIME })), [])
  assert.deepEqual(types(at({}, { air: AIR_TIME })), ['hit'])
  const saved = step(at({}, { shield: true }), 0.01).run
  assert.equal(saved.lives, 3)
  assert.equal(saved.shield, false)
  const up = jump(startRun())
  assert.equal(jump({ ...up, air: 0.2 }).air, 0.2, 'no jumping in midair')
})

test('coins build a multiplier, magnets reach every lane and close calls pay', () => {
  assert.equal(step(at({ kind: 'coin' }), 0.01).run.bonus, 5)
  assert.equal(step(at({ kind: 'coin' }, { streak: 11 }), 0.01).run.bonus, 10)
  assert.deepEqual(types(at({ kind: 'coin', lane: 0 })), [])
  assert.deepEqual(types(at({ kind: 'coin', lane: 0 }, { magnet: 3 })), ['coin'])
  assert.deepEqual(types(at({ y: 431 }, { lane: 2, from: 1, since: 0.1 })), ['close'])
})

test('every row leaves an open lane next to the last one', () => {
  const random = seeded(9)
  let run = { ...startRun(), distance: 40000 }
  for (let i = 0; i < 4000; i++) {
    const next = row(run, random)
    const rocks = next.items.filter(item => item.kind === 'rock').map(item => item.lane)
    assert.ok(!rocks.includes(next.open) && rocks.length <= 2)
    assert.ok(Math.abs(next.open - run.open) <= 1)
    run = { ...run, open: next.open }
  }
})

test('good reactions last longer than poor ones, and every run ends within minutes', () => {
  // The bot sees a row only after a human-like delay and sometimes slips.
  const play = (seed: number, reaction: number, slip: number) => {
    const random = seeded(seed)
    let run = startRun()
    let think = 0
    let time = 0
    while (!run.over && time < 900) {
      time += 1 / 60
      think -= 1 / 60
      if (think <= 0) {
        think = reaction
        const ahead = run.items.filter(item => item.y < 440 && item.y > 440 - speed(run.distance) * 0.55 && item.kind !== 'coin')
        const log = ahead.find(item => item.kind === 'log')
        if (random() > slip) {
          if (log && log.y > 440 - speed(run.distance) * 0.3) run = jump(run)
          const near = Math.max(...ahead.filter(item => item.kind === 'rock').map(item => item.y))
          const rocks = ahead.filter(item => item.kind === 'rock' && item.y > near - 30).map(item => item.lane)
          if (rocks.includes(run.lane)) {
            const free = [0, 1, 2].filter(lane => !rocks.includes(lane)).sort((a, b) => Math.abs(a - run.lane) - Math.abs(b - run.lane))[0]
            run = steer(run, free < run.lane ? -1 : 1)
          }
        }
      }
      run = step(run, 1 / 60, random).run
    }
    return { time, score: run.score }
  }
  const median = (reaction: number, slip: number) => Array.from({ length: 21 }, (_, i) => play(i + 1, reaction, slip)).sort((a, b) => a.time - b.time)
  const quick = median(0.12, 0.05)
  const slow = median(0.28, 0.2)
  console.log(`Lane Dash: slow ${slow[10].time.toFixed(0)}s ${slow[10].score}, quick ${quick[10].time.toFixed(0)}s ${quick[10].score}, longest ${quick[20].time.toFixed(0)}s ${quick[20].score}`)
  assert.ok(quick[20].time < 420, 'a run should not last past seven minutes')
  assert.ok(quick[10].time > slow[10].time)
  assert.ok(slow[10].time > 15)
})

test('refresh restores a dash, an old save still loads and a finished run keeps the record', () => {
  const run = { ...startRun(), score: 40, distance: 400 }
  saveDash(run)
  assert.equal(loadDash().saved?.score, 40)
  storage.set('fag.dash', JSON.stringify({ best: 900, saved: { lane: 2, rocks: [{ lane: 0, y: 100 }], score: 300, lives: 2, distance: 2400, spawn: 0.4, over: false } }))
  const old = loadDash()
  assert.equal(old.best, 900)
  assert.equal(old.saved?.items[0].kind, 'rock')
  assert.ok(step(old.saved!, 0.01).run.score >= 300)
  storage.set('fag.dash', JSON.stringify({ best: 5, saved: { ...run, items: [{ kind: 'cow', lane: 1, y: 2 }] } }))
  assert.equal(loadDash().saved, null)
  saveDash({ ...run, over: true, lives: 0, score: 70 })
  assert.equal(loadDash().best, 70)
  assert.equal(loadDash().saved, null)
})
