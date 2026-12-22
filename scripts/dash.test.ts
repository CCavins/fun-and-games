import assert from 'node:assert/strict'
import test from 'node:test'
import { startRun, steer, step } from '../src/dash/game.ts'
import { loadDash, saveDash } from '../src/dash/storage.ts'

test('steering stays in the lanes and a rock in the lane costs a life', () => {
  assert.equal(steer(startRun(), -1).lane, 0)
  assert.equal(steer({ ...startRun(), lane: 0 }, -1).lane, 0)
  const hit = step({ ...startRun(), lives: 1, rocks: [{ lane: 1, y: 450 }], spawn: 9 }, 0.01)
  assert.equal(hit.event, 'hit')
  assert.equal(hit.run.over, true)
})

test('refresh restores a dash and a finished run keeps the record', () => {
  const storage = new Map<string, string>()
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
    getItem: (key: string) => storage.get(key),
    setItem: (key: string, value: string) => storage.set(key, value),
  } })
  const run = { ...startRun(), score: 40, distance: 400, spawn: 0.4 }
  saveDash(run)
  assert.equal(loadDash().saved?.score, 40)
  saveDash({ ...run, over: true, lives: 0, score: 70 })
  assert.equal(loadDash().best, 70)
  assert.equal(loadDash().saved, null)
})
