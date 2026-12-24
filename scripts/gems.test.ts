import assert from 'node:assert/strict'
import test from 'node:test'
import { COLS, KINDS, LOCK_DELAY, MAX_RESETS, ROWS, SPARE, cells, fits, ghost, gravity, hardDrop, hold, nudge, rotate, shift, startRun, step, type Kind, type Run } from '../src/gems/game.ts'
import { loadGems, saveGems, saveSettings } from '../src/gems/storage.ts'

const storage = new Map<string, string>()
Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
  getItem: (key: string) => storage.get(key) ?? null,
  setItem: (key: string, value: string) => storage.set(key, value),
} })

let seed = 7
const random = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646

/** A run whose current piece and queue are chosen by the test. */
function rig(kind: Kind, queue: Kind[] = ['O', 'O', 'O', 'O', 'O']): Run {
  const run = startRun(random)
  run.piece = { kind, rot: 0, x: 3, y: SPARE }
  run.queue = [...queue]
  return run
}
const fill = (run: Run, row: number, except: number[] = []) => {
  run.board[row] = Array.from({ length: COLS }, (_, x) => except.includes(x) ? '' : 'X')
}

test('every seven pieces is one of each kind', () => {
  const run = startRun(random)
  const seen: Kind[] = [run.piece.kind]
  while (seen.length < 21) {
    hold(run, random)
    run.held = false
    seen.push(run.piece.kind)
    run.hold = null
  }
  for (let i = 0; i < 21; i += 7) assert.deepEqual([...seen.slice(i, i + 7)].sort(), [...KINDS].sort())
})

test('pieces turn through four states and back, and the O never moves', () => {
  for (const kind of KINDS) {
    const run = rig(kind)
    const start = cells(run.piece).sort().join()
    for (let i = 0; i < 4; i++) rotate(run, 1)
    assert.equal(cells(run.piece).sort().join(), start, kind)
    rotate(run, -1)
    rotate(run, 1)
    assert.equal(cells(run.piece).sort().join(), start, kind)
  }
  const o = rig('O')
  assert.deepEqual(rotate(o, 1), [])
})

test('walls stop sliding, and a turn against a wall kicks the piece back in', () => {
  const run = rig('I')
  rotate(run, 1)
  for (let i = 0; i < 12; i++) shift(run, -1)
  assert.equal(Math.min(...cells(run.piece).map(([x]) => x)), 0)
  assert.deepEqual(shift(run, -1), [])
  // A vertical I hugging the wall can still turn flat.
  assert.equal(rotate(run, 1).length, 1)
  assert.ok(cells(run.piece).every(([x]) => x >= 0 && x < COLS))
})

test('a T can spin into an overhang slot using the kick table', () => {
  const run = rig('T')
  const bottom = ROWS + SPARE - 1
  fill(run, bottom, [4])
  fill(run, bottom - 1, [3, 4, 5])
  run.board[bottom - 2]![3] = 'X'
  run.piece = { kind: 'T', rot: 3, x: 3, y: bottom - 3 }
  while (nudge(run).length === 0 && fits(run.board, { ...run.piece, y: run.piece.y + 1 }));
  rotate(run, -1)
  const events = hardDrop(run, random)
  const clear = events.find(event => event.type === 'clear')
  assert.ok(clear && clear.type === 'clear' && clear.spin, JSON.stringify(events))
})

test('gravity pulls the piece down and it locks after the delay', () => {
  const run = rig('O')
  const y = run.piece.y
  step(run, {}, gravity(1) * 1.01, random)
  assert.equal(run.piece.y, y + 1)
  run.piece = ghost(run)
  const events = []
  for (let t = 0; t < LOCK_DELAY - 0.05; t += 1 / 60) events.push(...step(run, {}, 1 / 60, random))
  assert.ok(!events.some(event => event.type === 'lock'))
  for (let t = 0; t < 0.1; t += 1 / 60) events.push(...step(run, {}, 1 / 60, random))
  assert.ok(events.some(event => event.type === 'lock'))
})

test('sliding on the floor resets the lock, but only so many times', () => {
  const run = rig('T')
  run.piece = ghost(run)
  let locked = false
  for (let i = 0; i < MAX_RESETS + 5 && !locked; i++) {
    for (let t = 0; t < 0.3; t += 1 / 60) locked ||= step(run, {}, 1 / 60, random).some(event => event.type === 'lock')
    rotate(run, 1)
  }
  assert.ok(locked)
  assert.ok(run.pieces === 1)
})

test('hard drop scores two a row, and line clears score by level', () => {
  const run = rig('I')
  const bottom = ROWS + SPARE - 1
  for (let y = bottom - 3; y <= bottom; y++) fill(run, y, [9])
  rotate(run, 1)
  for (let i = 0; i < 6; i++) shift(run, 1)
  run.level = 2
  const dropped = ghost(run).y - run.piece.y
  const events = hardDrop(run, random)
  const clear = events.find(event => event.type === 'clear')
  assert.ok(clear && clear.type === 'clear')
  assert.equal(clear.count, 4)
  assert.ok(clear.perfect)
  assert.equal(run.score, dropped * 2 + 800 * 2 + 2000 * 2)
  assert.equal(run.lines, 4)
  assert.ok(run.board.every(row => row.every(cell => !cell)))
})

test('hold swaps once per piece', () => {
  const run = rig('T', ['S', 'Z', 'L', 'J', 'I'])
  hold(run, random)
  assert.equal(run.hold, 'T')
  assert.equal(run.piece.kind, 'S')
  assert.deepEqual(hold(run, random), [])
  hardDrop(run, random)
  hold(run, random)
  assert.equal(run.piece.kind, 'T')
  assert.equal(run.hold, 'Z')
})

test('ten lines raise the level and the speed', () => {
  assert.ok(gravity(5) < gravity(1))
  assert.ok(gravity(30) >= 0.05)
  const run = rig('I')
  run.lines = 9
  const bottom = ROWS + SPARE - 1
  fill(run, bottom, [0, 1, 2, 3])
  for (let i = 0; i < 3; i++) shift(run, -1)
  const events = hardDrop(run, random)
  assert.ok(events.some(event => event.type === 'level'))
  assert.equal(run.level, 2)
})

test('stacking to the top ends the game', () => {
  const run = startRun(random)
  for (let y = SPARE; y < ROWS + SPARE; y++) fill(run, y, [9])
  run.piece = { kind: 'O', rot: 0, x: 3, y: 0 }
  const events = hardDrop(run, random)
  assert.ok(run.over)
  assert.ok(events.some(event => event.type === 'over'))
})

test('runs save and load, and broken saves are ignored', () => {
  const run = startRun(random)
  hardDrop(run, random)
  saveGems(run)
  const loaded = loadGems()
  assert.equal(loaded.best, run.score)
  assert.deepEqual(loaded.saved?.board, run.board)
  storage.set('fag.gems', JSON.stringify({ best: 9, saved: { ...run, board: [] } }))
  assert.equal(loadGems().saved, null)
  assert.equal(loadGems().best, 9)
})

test('a run can begin higher up, and settings survive saving a run', () => {
  const run = startRun(undefined, 5)
  assert.equal(run.level, 5)
  assert.equal(run.start, 5)
  saveSettings({ start: 5, feel: 'High', all: true })
  run.pieces = 1
  saveGems(run)
  saveGems(null)
  assert.deepEqual(loadGems().settings, { start: 5, feel: 'High', all: true })
})
