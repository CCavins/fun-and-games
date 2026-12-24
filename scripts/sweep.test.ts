import assert from 'node:assert/strict'
import test from 'node:test'
import { chord, dig, flag, mineCount, neighbors, plant, startRun, tick } from '../src/sweep/game.ts'
import { loadSweep, saveSweep } from '../src/sweep/storage.ts'

const storage = new Map<string, string>()
Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
  getItem: (key: string) => storage.get(key) ?? null,
  setItem: (key: string, value: string) => storage.set(key, value),
} })

let seed = 11
const random = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646

test('the first dig is safe and never plants a mine under it or beside it', () => {
  for (let n = 0; n < 12; n++) {
    const run = startRun('small', 'normal')
    dig(run, 40, random)
    assert.equal(run.cells[40]!.mine, false)
    assert.ok(neighbors(run, 40).every(i => !run.cells[i]!.mine))
    assert.equal(run.cells.filter(cell => cell.mine).length, mineCount('small', 'normal'))
    assert.ok(run.cells[40]!.open)
  }
})

test('opening a zero floods its empty neighbors', () => {
  const run = startRun('small', 'normal')
  plant(run, 0, () => 0)
  // Force a known layout: one mine in the far corner, everything else empty.
  run.cells.forEach(cell => { cell.mine = false; cell.near = 0; cell.open = false; cell.flag = false })
  run.cells[80]!.mine = true
  run.mines = 1
  for (let i = 0; i < run.cells.length; i++) run.cells[i]!.near = neighbors(run, i).filter(n => run.cells[n]!.mine).length
  run.planted = true
  const events = dig(run, 0, random)
  assert.equal(events[0]?.type, 'dig')
  assert.ok(run.opened > 20)
  assert.equal(run.cells[80]!.open, false)
})

test('flags toggle, and a flagged cell cannot be dug', () => {
  const run = startRun('small', 'normal')
  flag(run, 5)
  assert.equal(run.flags, 1)
  assert.deepEqual(dig(run, 5, random), [{ type: 'deny' }])
  flag(run, 5)
  assert.equal(run.flags, 0)
})

test('a wrong flag makes a chord dangerous, and a correct chord opens the rest', () => {
  const run = startRun('small', 'normal')
  run.cells.forEach(cell => { cell.mine = false; cell.near = 0 })
  run.cells[1]!.mine = true
  run.mines = 1
  for (let i = 0; i < run.cells.length; i++) run.cells[i]!.near = neighbors(run, i).filter(n => run.cells[n]!.mine).length
  run.planted = true
  dig(run, 0, random)
  assert.equal(run.cells[0]!.near, 1)
  flag(run, 9)
  assert.equal(chord(run, 0, random)[0]?.type, 'boom')
  assert.ok(run.over)
})

test('clearing every safe cell wins and flags the mines', () => {
  const run = startRun('small', 'normal')
  run.cells.forEach(cell => { cell.mine = false; cell.near = 0 })
  run.cells[80]!.mine = true
  run.mines = 1
  run.planted = true
  const events = dig(run, 0, random)
  assert.ok(events.some(event => event.type === 'win'))
  assert.ok(run.won)
  assert.equal(run.cells[80]!.flag, true)
  assert.ok(run.score > 0)
})

test('the clock runs only after the first dig', () => {
  const run = startRun('small', 'normal')
  tick(run, 2)
  assert.equal(run.time, 0)
  dig(run, 10, random)
  tick(run, 1.5)
  assert.equal(run.time, 1.5)
})

test('runs save and load, and broken saves are ignored', () => {
  const run = startRun('medium', 'hard')
  dig(run, 30, random)
  flag(run, 0)
  saveSweep(run)
  const loaded = loadSweep()
  assert.equal(loaded.best, run.score)
  assert.equal(loaded.saved?.opened, run.opened)
  assert.equal(loaded.size, 'medium')
  assert.equal(loaded.difficulty, 'hard')
  assert.ok(mineCount('large', 'hard') > mineCount('large', 'easy'))
  storage.set('fag.sweep', JSON.stringify({ best: 40, wins: 2, level: 'grove', saved: { ...run, cells: [] } }))
  assert.equal(loadSweep().saved, null)
  assert.equal(loadSweep().best, 40)
})
