import assert from 'node:assert/strict'
import test from 'node:test'
import { COLS, startRun, step, turn } from '../src/snake/game.ts'
import { loadSnake, saveSnake } from '../src/snake/storage.ts'

test('the snake grows on food, ignores a reverse turn and crashes on a wall', () => {
  let run = startRun(() => 0)
  run = { ...run, food: { x: 6, y: 8 } }
  assert.equal(turn(run, 'left').nextDir, 'right')
  run = turn(run, 'right')
  const eaten = step(run)
  assert.equal(eaten.event, 'eat')
  assert.equal(eaten.run.snake.length, 4)
  assert.equal(eaten.run.score, 10)

  run = { ...startRun(() => 0), live: true, snake: [{ x: COLS - 1, y: 4 }, { x: COLS - 2, y: 4 }, { x: COLS - 3, y: 4 }], dir: 'right', nextDir: 'right', food: { x: 0, y: 0 } }
  const crash = step(run)
  assert.equal(crash.event, 'crash')
  assert.equal(crash.run.over, true)
})

test('refresh restores the garden and a finished run keeps the record', () => {
  const storage = new Map<string, string>()
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
    getItem: (key: string) => storage.get(key),
    setItem: (key: string, value: string) => storage.set(key, value),
  } })
  assert.deepEqual(loadSnake(), { best: 0, length: 0, saved: null })
  const run = { ...turn(startRun(() => 0.2), 'up'), score: 25, eaten: 2, food: { x: 1, y: 1 }, snake: [
    { x: 5, y: 6 }, { x: 5, y: 7 }, { x: 5, y: 8 }, { x: 4, y: 8 },
  ] }
  saveSnake(run)
  assert.equal(loadSnake().best, 25)
  assert.equal(loadSnake().length, 4)
  assert.equal(loadSnake().saved?.live, false)
  assert.equal(loadSnake().saved?.snake.length, 4)
  saveSnake({ ...run, over: true, live: false, score: 60 })
  assert.equal(loadSnake().best, 60)
  assert.equal(loadSnake().saved, null)
})

test('two quick turns are both kept, and a queued reverse is refused', () => {
  let run = { ...turn(startRun(() => 0), 'right'), food: { x: 0, y: 0 } }
  run = turn(turn(run, 'up'), 'left')
  const head = run.snake[0]
  run = step(run).run
  assert.deepEqual(run.snake[0], { x: head.x, y: head.y - 1 })
  run = step(run).run
  assert.deepEqual(run.snake[0], { x: head.x - 1, y: head.y - 1 })

  let safe = { ...turn(startRun(() => 0), 'right'), food: { x: 0, y: 0 } }
  safe = turn(turn(safe, 'up'), 'down')
  safe = step(step(safe).run).run
  assert.equal(safe.over, false)
  assert.equal(safe.snake[0].y, head.y - 2)
})
