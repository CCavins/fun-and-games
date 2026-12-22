import assert from 'node:assert/strict'
import test from 'node:test'
import { H, launch, layout, movePaddle, paddleWidth, startRun, step } from '../src/bounce/game.ts'
import { loadBounce, saveBounce } from '../src/bounce/storage.ts'

test('levels keep a reachable wall and the paddle stays on the field', () => {
  for (const level of [1, 2, 4, 8]) {
    const bricks = layout(level)
    assert.ok(bricks.length >= 10)
    assert.ok(bricks.every(brick => brick.x >= 0 && brick.x + brick.w <= 360 && brick.hp >= 1))
  }
  const run = movePaddle(startRun(), -40)
  assert.ok(run.paddle >= paddleWidth(1) / 2)
  assert.equal(movePaddle(startRun(), 900).paddle <= 360 - paddleWidth(1) / 2, true)
})

test('launching, wall bounces, brick hits and a missed ball change the run', () => {
  let run = launch(startRun())
  assert.equal(run.stuck, false)
  assert.ok(run.ball.vy < 0)
  run = { ...run, ball: { x: 4, y: 200, vx: -180, vy: -40 } }
  const wall = step(run, 0.02)
  assert.ok(wall.run.ball.vx > 0)

  const brick = run.bricks[0]
  run = {
    ...launch(startRun()),
    ball: { x: brick.x + brick.w / 2, y: brick.y + brick.h + 8, vx: 0, vy: -240 },
  }
  const hit = step(run, 0.05)
  assert.equal(hit.event, 'brick')
  assert.ok(hit.run.score >= 5)
  assert.ok(hit.run.bricks[0].hp < brick.hp)

  run = { ...launch(startRun()), lives: 1, ball: { x: 40, y: H + 20, vx: 0, vy: 200 } }
  const missed = step(run, 0.02)
  assert.equal(missed.run.over, true)
  assert.equal(missed.run.lives, 0)
})

test('refresh restores a launched run and a finished run keeps the record', () => {
  const storage = new Map<string, string>()
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
    getItem: (key: string) => storage.get(key),
    setItem: (key: string, value: string) => storage.set(key, value),
  } })
  assert.deepEqual(loadBounce(), { best: 0, level: 0, saved: null })
  const run = { ...launch(startRun()), score: 40 }
  saveBounce(run)
  assert.equal(loadBounce().best, 40)
  assert.equal(loadBounce().saved?.score, 40)
  saveBounce({ ...run, over: true, lives: 0, score: 90 })
  assert.deepEqual(loadBounce(), { best: 90, level: 1, saved: null })
})

test('the launch follows the aim line and never goes flat', () => {
  const left = launch(startRun(), -0.8)
  const right = launch(startRun(), 0.8)
  assert.ok(left.ball.vx < 0 && right.ball.vx > 0)
  const wild = launch(startRun(), 9)
  assert.ok(wild.ball.vy < 0, 'an extreme angle still sends the ball up')
  assert.ok(Math.abs(Math.hypot(wild.ball.vx, wild.ball.vy) - Math.hypot(left.ball.vx, left.ball.vy)) < 0.001)
})
