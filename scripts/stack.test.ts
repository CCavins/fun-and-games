import assert from 'node:assert/strict'
import test from 'node:test'
import { W, drop, startRun, stepMove } from '../src/stack/game.ts'
import { loadStack, saveStack } from '../src/stack/storage.ts'

test('a lined-up drop keeps the width and a short overlap slices the block', () => {
  const start = startRun()
  const perfect = drop({ ...start, moverX: start.slabs[0].x })
  assert.equal(perfect.event, 'perfect')
  assert.equal(perfect.run.slabs[1].w, start.slabs[0].w)
  assert.ok(perfect.gained > 10)
  const narrowed = drop({ ...start, moverX: start.slabs[0].x + 40 }).run
  const recovered = drop({ ...narrowed, moverX: narrowed.slabs[1].x, moverW: narrowed.slabs[1].w })
  assert.equal(recovered.event, 'perfect')
  assert.ok(recovered.run.slabs[2].w > narrowed.slabs[1].w)

  const sliced = drop({ ...start, moverX: start.slabs[0].x + 40 })
  assert.equal(sliced.event, 'drop')
  assert.ok(sliced.run.slabs[1].w < start.slabs[0].w)
  assert.equal(sliced.run.combo, 0)

  const missed = drop({ ...start, moverX: 8, moverW: 30 })
  assert.equal(missed.event, 'miss')
  assert.equal(missed.run.over, true)
})

test('the moving block stays on the field and turns at the edges', () => {
  let run = startRun()
  for (let i = 0; i < 80; i++) run = stepMove(run, 0.05)
  assert.ok(run.moverX >= 8)
  assert.ok(run.moverX + run.moverW <= W - 8)
  const edge = stepMove({ ...run, moverX: W - run.moverW - 8, dir: 1 }, 0.2)
  assert.equal(edge.dir, -1)
})

test('refresh restores a stacked run and a miss keeps the record', () => {
  const storage = new Map<string, string>()
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
    getItem: (key: string) => storage.get(key),
    setItem: (key: string, value: string) => storage.set(key, value),
  } })
  assert.deepEqual(loadStack(), { best: 0, height: 0, saved: null })
  const run = drop({ ...startRun(), moverX: startRun().slabs[0].x }).run
  saveStack(run)
  assert.equal(loadStack().best, run.score)
  assert.equal(loadStack().height, 1)
  assert.equal(loadStack().saved?.slabs.length, 2)
  saveStack({ ...run, over: true, score: 80 })
  assert.deepEqual(loadStack(), { best: 80, height: 1, saved: null })
})
