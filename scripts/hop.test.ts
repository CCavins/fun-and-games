import assert from 'node:assert/strict'
import test from 'node:test'
import { jump, offset, startClimb, target } from '../src/hop/game.ts'
import { loadClimb, saveClimb } from '../src/hop/storage.ts'

test('each cloud passes through the center, stays on screen and gives time to land', () => {
  for (const hops of [0, 1, 5, 10, 30, 45, 46, 1000]) {
    const { width, speed } = target(hops)
    const edge = (360 - width) / 2 - 5
    assert.ok(width / speed >= 0.4)
    assert.ok(Math.abs(offset(hops, edge / speed)) < 0.001)
    for (let frame = 0; frame <= 600; frame++) {
      assert.ok(Math.abs(offset(hops, frame / 60)) <= edge)
    }
  }
})

test('edge hits, perfect landings, star bonuses and misses score independently', () => {
  const first = startClimb()
  const edge = target(0).width / 2
  assert.equal(jump(first, -edge).points, 10)
  assert.equal(jump(first, edge + 1).next.hearts, 2)
  assert.equal(jump(first, 0).points, 15)
  const star = { ...first, hops: 4, score: 40 }
  const missed = jump(star, 100)
  assert.deepEqual(missed.next, { ...star, hearts: 2 })
  assert.deepEqual(jump(missed.next, 0).next, { score: 80, hops: 5, hearts: 2 })
})

test('refresh restores progress and losing or starting over keeps the record', () => {
  const storage = new Map<string, string>()
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
    getItem: (key: string) => storage.get(key),
    setItem: (key: string, value: string) => storage.set(key, value),
  } })
  assert.deepEqual(loadClimb(), { best: 0, saved: null })
  let climb = jump(startClimb(), 0).next
  saveClimb(climb)
  assert.deepEqual(loadClimb(), { best: 15, saved: climb })
  for (let i = 0; i < 3; i++) {
    climb = jump(climb, 100).next
    saveClimb(climb)
  }
  assert.deepEqual(loadClimb(), { best: 15, saved: null })
  saveClimb(startClimb())
  assert.deepEqual(loadClimb(), { best: 15, saved: null })
})
