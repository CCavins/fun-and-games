import assert from 'node:assert/strict'
import test from 'node:test'
import { H, MISS_COST, W, moveBasket, multiplier, pace, startRun, step, type Drop, type Run } from '../src/catch/game.ts'
import { loadCatch, saveCatch } from '../src/catch/storage.ts'
import { seeded } from '../src/slot.ts'

const storage = new Map<string, string>()
Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
  getItem: (key: string) => storage.get(key) ?? null,
  setItem: (key: string, value: string) => storage.set(key, value),
} })
const at = (drop: Partial<Drop>, extra: Partial<Run> = {}): Run => ({ ...startRun(), spawn: 99, shower: 99, drops: [{ kind: 'star', x: 180, y: H - 60, vy: 0, ...drop }], ...extra })

test('stars score with a combo and a missed star costs points, never a life', () => {
  const caught = step(at({}), 0.01, () => 0)
  assert.equal(caught.events[0].type, 'catch')
  assert.equal(caught.run.score, 10)
  assert.equal(step(at({ kind: 'gold' }, { combo: 9 }), 0.01).run.score, 25 * multiplier(10))
  const missed = step(at({ y: H + 20 }, { lives: 1, combo: 8, score: 40 }), 0.01)
  assert.equal(missed.run.lives, 1)
  assert.equal(missed.run.score, 40 - MISS_COST)
  assert.equal(step(at({ y: H + 20 }), 0.01).run.score, 0)
  assert.equal(missed.run.combo, 0)
  assert.equal(step(at({ y: H + 20, free: true }), 0.01).run.lives, 3)
  assert.equal(step(at({ y: H + 20, free: true }, { score: 40, combo: 5 }), 0.01).run.score, 40)
})

test('meteors burn, pickups help and a magnet pulls stars but not meteors', () => {
  assert.equal(step(at({ kind: 'meteor' }), 0.01).run.lives, 2)
  assert.equal(step(at({ kind: 'meteor', y: H + 20 }), 0.01).run.lives, 3)
  assert.equal(step(at({ kind: 'heart' }, { lives: 1 }), 0.01).run.lives, 2)
  assert.ok(step(at({ kind: 'wide' }), 0.01).run.wide > 0)
  assert.ok(step(at({ x: 60, y: 200 }, { magnet: 5 }), 0.05).run.drops[0].x > 60)
  assert.equal(step(at({ kind: 'meteor', x: 60, y: 200 }, { magnet: 5 }), 0.05).run.drops[0].x, 60)
})

test('basket speed decides how long a run lasts, and no run goes on forever', () => {
  const play = (seed: number, hand: number, wobble: number, sight: number) => {
    const random = seeded(seed)
    let run = startRun()
    while (!run.over && run.time < 900) {
      const wanted = run.drops.filter(drop => drop.kind !== 'meteor' && drop.y < H - 45).sort((a, b) => (H - a.y) / a.vy - (H - b.y) / b.vy)[0]
      const danger = run.drops.filter(drop => drop.kind === 'meteor' && drop.y > H - 60 - sight && drop.y < H - 50)
      // Give up a star rather than burn, and pick the nearest safe spot.
      const wish = (wanted?.x ?? run.basket) + (random() - 0.5) * wobble
      const spots = Array.from({ length: 30 }, (_, i) => 36 + i * (W - 72) / 29)
      const cost = (x: number) => Math.abs(x - wish) + Math.abs(x - run.basket) * 0.15 + danger.reduce((sum, drop) => sum + (Math.abs(drop.x - x) < 44 ? 1000 : 0), 0)
      const goal = spots.reduce((best, x) => cost(x) < cost(best) ? x : best)
      run = moveBasket(run, run.basket + Math.max(-hand / 60, Math.min(hand / 60, goal - run.basket)))
      run = step(run, 1 / 60, random).run
      assert.ok(run.drops.every(drop => drop.x > -60 && drop.x < W + 60))
    }
    return run
  }
  const runs = (hand: number, wobble: number, sight: number) => Array.from({ length: 21 }, (_, i) => play(i + 1, hand, wobble, sight)).sort((a, b) => a.time - b.time)
  const slow = runs(300, 60, 170)
  const quick = runs(700, 20, 260)
  console.log(`Star Catch: slow ${slow[10].time.toFixed(0)}s ${slow[10].score}, quick ${quick[10].time.toFixed(0)}s ${quick[10].score}, longest ${quick[20].time.toFixed(0)}s ${quick[20].score}`)
  assert.ok(quick[10].time > slow[10].time)
  assert.ok(quick[20].time < 480)
  assert.ok(pace(120) > pace(60))
})

test('refresh restores a run, an old save still loads and a finished run keeps the record', () => {
  const run = { ...startRun(), score: 30, caught: 3 }
  saveCatch(run)
  assert.equal(loadCatch().saved?.caught, 3)
  storage.set('fag.catch', JSON.stringify({ best: 400, saved: { basket: 90, drops: [{ x: 10, y: 20, vy: 150, gold: true }], score: 60, lives: 2, caught: 5, spawn: 0.3, over: false } }))
  assert.equal(loadCatch().saved?.drops[0].kind, 'gold')
  assert.equal(loadCatch().best, 400)
  storage.set('fag.catch', JSON.stringify({ best: 4, saved: { ...run, drops: [null] } }))
  assert.equal(loadCatch().saved, null)
  saveCatch({ ...run, over: true, lives: 0, score: 50 })
  assert.equal(loadCatch().best, 50)
  assert.equal(loadCatch().saved, null)
})
