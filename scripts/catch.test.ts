import assert from 'node:assert/strict'
import test from 'node:test'
import { H, moveBasket, startRun, step } from '../src/catch/game.ts'
import { loadCatch, saveCatch } from '../src/catch/storage.ts'

test('a caught star scores and a missed star costs a life', () => {
  let run = moveBasket(startRun(), 180)
  run = { ...run, drops: [{ x: 180, y: H - 40, vy: 0, gold: false }], spawn: 9 }
  const caught = step(run, 0.01, () => 0)
  assert.equal(caught.event, 'catch')
  assert.equal(caught.run.score, 10)
  run = { ...startRun(), lives: 1, drops: [{ x: 40, y: H + 20, vy: 0, gold: true }], spawn: 9 }
  const missed = step(run, 0.01, () => 0)
  assert.equal(missed.run.over, true)
})

test('refresh restores a catch run and a finished run keeps the record', () => {
  const storage = new Map<string, string>()
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
    getItem: (key: string) => storage.get(key),
    setItem: (key: string, value: string) => storage.set(key, value),
  } })
  const run = { ...startRun(), score: 30, caught: 3, spawn: 0.5 }
  saveCatch(run)
  assert.equal(loadCatch().best, 30)
  assert.equal(loadCatch().saved?.caught, 3)
  saveCatch({ ...run, over: true, lives: 0, score: 50 })
  assert.equal(loadCatch().best, 50)
  assert.equal(loadCatch().saved, null)
})
