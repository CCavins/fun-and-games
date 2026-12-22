import assert from 'node:assert/strict'
import test from 'node:test'
import { applyMove, canMove, fromValues, orderAt, removeFruit, slide, startBoard, swapFruit, type Dir } from '../src/merge/game.ts'
import { loadMerge, saveMerge } from '../src/merge/storage.ts'
import { seeded } from '../src/slot.ts'

test('orders pay out powers, and powers rescue a full board', () => {
  const filled = applyMove(fromValues([4, 4, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), 'left', () => 0)
  assert.equal(filled.earned, 'remove')
  assert.deepEqual([filled.board.remove, filled.board.order], [1, 1])
  assert.deepEqual(orderAt(1), { value: 8, count: 2, reward: 'swap' })
  const full = { ...fromValues([2, 4, 2, 4, 4, 2, 4, 2, 2, 4, 2, 4, 4, 2, 4, 2]), over: false, remove: 1, swap: 1 }
  assert.equal(canMove(removeFruit(full, 5)), true)
  const swapped = swapFruit(full, 0, 1)
  assert.deepEqual([swapped.cells[0]?.value, swapped.cells[1]?.value, swapped.swap], [4, 2, 0])
  assert.equal(swapFruit(full, 0, 2), full)
})

test('orders keep coming through a normal game', () => {
  const orders = Array.from({ length: 15 }, (_, i) => {
    const random = seeded(i + 1)
    let board = startBoard(random)
    let moves = 0
    while (!board.over && moves++ < 5000) {
      const result = (['down', 'left', 'right', 'up'] as Dir[]).map(dir => applyMove(board, dir, random)).find(move => move.moved)
      if (result) board = result.board
      else if (board.remove) board = removeFruit(board, board.cells.findIndex(tile => tile!.value === Math.min(...board.cells.map(item => item!.value))))
      else {
        const other = board.cells.findIndex(tile => tile!.value !== board.cells[0]!.value)
        board = swapFruit(board, 0, other)
      }
    }
    return { orders: board.order, score: board.score }
  }).sort((a, b) => a.score - b.score)
  console.log(`Berry Merge: a simple bot fills ${orders[7].orders} orders for ${orders[7].score}, best ${orders[14].orders} for ${orders[14].score}`)
  assert.ok(orders[7].orders >= 4)
})

const seq = (values: number[]) => {
  let i = 0
  return () => values[i++ % values.length]
}

test('a slide packs fruit toward the edge and merges each pair once', () => {
  const board = fromValues([
    2, 2, 2, 0,
    4, 0, 4, 4,
    0, 0, 0, 0,
    8, 8, 8, 8,
  ])
  const left = slide(board, 'left')
  assert.deepEqual(left.board.cells.map(tile => tile?.value ?? 0), [
    4, 2, 0, 0,
    8, 4, 0, 0,
    0, 0, 0, 0,
    16, 16, 0, 0,
  ])
  assert.equal(left.gained, 4 + 8 + 16 + 16)
  assert.equal(left.moved, true)
  const blocked = slide(fromValues([2, 4, 8, 16, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), 'left')
  assert.equal(blocked.moved, false)
  assert.equal(blocked.gained, 0)
})

test('a move spawns one fruit and a locked board ends the run', () => {
  const start = startBoard(seq([0, 0.2, 0.5, 0.95]))
  assert.equal(start.cells.filter(Boolean).length, 2)
  const moved = applyMove(fromValues([
    2, 0, 0, 0,
    0, 0, 0, 0,
    0, 0, 0, 0,
    0, 0, 0, 0,
  ]), 'right', seq([0, 0.1]))
  assert.equal(moved.moved, true)
  assert.equal(moved.board.cells.filter(Boolean).length, 2)
  assert.equal(moved.board.cells[3]?.value, 2)
  const locked = fromValues([
    2, 4, 2, 4,
    4, 2, 4, 2,
    2, 4, 2, 4,
    4, 2, 4, 2,
  ])
  assert.equal(canMove(locked), false)
  assert.equal(locked.over, true)
  assert.equal(applyMove(locked, 'left').moved, false)
})

test('refresh restores the board and starting over keeps the record', () => {
  const storage = new Map<string, string>()
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
    getItem: (key: string) => storage.get(key),
    setItem: (key: string, value: string) => storage.set(key, value),
  } })
  assert.deepEqual(loadMerge(), { best: 0, tile: 0, saved: null })
  const board = fromValues([2, 2, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], 0, 1)
  const moved = applyMove(board, 'left', seq([0.2, 0.1])).board
  saveMerge(moved)
  const loaded = loadMerge()
  assert.equal(loaded.best, 4)
  assert.equal(loaded.tile, 4)
  assert.deepEqual(loaded.saved?.cells.map(tile => tile?.value ?? 0), moved.cells.map(tile => tile?.value ?? 0))
  saveMerge({ ...moved, order: 3, made: 1, remove: 2 })
  assert.deepEqual([loadMerge().saved?.order, loadMerge().saved?.made, loadMerge().saved?.remove], [3, 1, 2])
  saveMerge(null)
  assert.equal(loadMerge().best, 4)
  assert.equal(loadMerge().saved, null)
})
