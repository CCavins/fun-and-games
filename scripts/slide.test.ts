import assert from 'node:assert/strict'
import test from 'node:test'
import { shuffle, slide, solvable, startRun } from '../src/slide/game.ts'
import { loadSlide, saveSlide } from '../src/slide/storage.ts'

test('a shuffled board is solvable and a neighboring tile can slide', () => {
  const tiles = shuffle(3, () => 0.3)
  assert.equal(solvable(tiles, 3), true)
  const run = { ...startRun(() => 0.3), tiles: [1, 2, 3, 4, 0, 5, 6, 7, 8] }
  const moved = slide(run, 5)
  assert.equal(moved.moved, true)
  assert.equal(moved.run.tiles[4], 5)
  assert.equal(slide(run, 0).moved, false)
})

test('solving a board scores and refresh keeps the record', () => {
  const storage = new Map<string, string>()
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
    getItem: (key: string) => storage.get(key),
    setItem: (key: string, value: string) => storage.set(key, value),
  } })
  const almost = { size: 3, tiles: [1, 2, 3, 4, 5, 6, 7, 0, 8], moves: 4, score: 0, solvedCount: 0, over: false }
  const solved = slide(almost, 8, () => 0.2)
  assert.equal(solved.solvedNow, true)
  assert.ok(solved.run.score > 0)
  saveSlide({ ...solved.run, moves: 1 })
  assert.equal(loadSlide().best, solved.run.score)
  saveSlide(null)
  assert.equal(loadSlide().saved, null)
  assert.equal(loadSlide().best, solved.run.score)
})
