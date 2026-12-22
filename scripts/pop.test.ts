import assert from 'node:assert/strict'
import test from 'node:test'
import { COLS, ROWS, group, hasMove, pop, startRun } from '../src/pop/game.ts'
import { loadPop, savePop } from '../src/pop/storage.ts'

test('a group of three pops, scores, and a short tap does nothing', () => {
  const cells = Array.from({ length: COLS * ROWS }, () => 2)
  cells[0] = 1
  cells[1] = 1
  cells[COLS] = 1
  const run = { cells, score: 0, pops: 0, over: false }
  assert.equal(group(cells, 0).length, 3)
  cells[2] = 3
  const missed = pop({ ...run, cells }, 2)
  assert.equal(missed.removed, 0)
  const cleared = pop(run, 0, () => 0)
  assert.equal(cleared.removed, 3)
  assert.equal(cleared.gained, 45)
  assert.equal(cleared.run.score, 45)
  assert.equal(cleared.run.cells.length, COLS * ROWS)
})

test('a board with no group of three has no move', () => {
  const cells = Array.from({ length: COLS * ROWS }, (_, index) => (index % 2) + 1)
  assert.equal(hasMove(cells), false)
  const start = startRun(() => 0.2)
  assert.equal(start.cells.length, COLS * ROWS)
})

test('refresh restores a pond and starting over keeps the record', () => {
  const storage = new Map<string, string>()
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
    getItem: (key: string) => storage.get(key),
    setItem: (key: string, value: string) => storage.set(key, value),
  } })
  assert.deepEqual(loadPop(), { best: 0, saved: null })
  const cells = Array.from({ length: COLS * ROWS }, () => 1)
  const run = pop({ cells, score: 0, pops: 0, over: false }, 0, () => 0.4).run
  savePop(run)
  assert.equal(loadPop().best, run.score)
  assert.equal(loadPop().saved?.pops, 1)
  savePop(null)
  assert.equal(loadPop().best, run.score)
  assert.equal(loadPop().saved, null)
})
