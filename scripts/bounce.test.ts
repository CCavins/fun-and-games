import assert from 'node:assert/strict'
import test from 'node:test'
import { H, PADDLE_Y, W, ballSpeed, comboMultiplier, isBoss, launch, layout, movePaddle, paddleWidth, startRun, step, type Run } from '../src/bounce/game.ts'
import { loadBounce, saveBounce } from '../src/bounce/storage.ts'
import { seeded } from '../src/slot.ts'

const storage = new Map<string, string>()
Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
  getItem: (key: string) => storage.get(key) ?? null,
  setItem: (key: string, value: string) => storage.set(key, value),
} })
const flying = (extra: Partial<Run> = {}): Run => ({ ...launch(startRun()), ...extra })

test('every wall fits the field, even while it sways, and bosses arrive every five levels', () => {
  for (let level = 1; level <= 40; level++) {
    const bricks = layout(level)
    assert.ok(bricks.length >= 12, `level ${level}`)
    assert.ok(bricks.every(brick => brick.home - brick.sway >= 0 && brick.home + brick.sway + brick.w <= W && brick.y + brick.h < 260 && brick.hp >= 1), `level ${level}`)
    assert.equal(bricks.some(brick => brick.kind === 'core'), isBoss(level))
  }
  assert.deepEqual(layout(17), layout(17))
  const run = movePaddle(startRun(), -40)
  assert.ok(run.paddle >= paddleWidth(run) / 2)
  assert.ok(movePaddle(startRun(), 900).paddle <= W - paddleWidth(run) / 2)
})

test('the launch follows the aim line and never goes flat', () => {
  assert.ok(launch(startRun(), -0.8).balls[0].vx < 0 && launch(startRun(), 0.8).balls[0].vx > 0)
  const wild = launch(startRun(), 9).balls[0]
  assert.ok(wild.vy < 0)
  assert.ok(Math.abs(Math.hypot(wild.vx, wild.vy) - ballSpeed(1)) < 0.001)
})

test('bricks break, combos build until the paddle and a missed ball costs a life', () => {
  const brick = layout(1)[14]
  const under = [{ x: brick.x + brick.w / 2, y: brick.y + brick.h + 8, vx: 0, vy: -240 }]
  const hit = step(flying({ balls: under, combo: 7 }), 0.02, () => 0.9)
  assert.equal(hit.run.score, 10 * comboMultiplier(8))
  assert.equal(step(flying({ combo: 7, balls: [{ x: W / 2, y: PADDLE_Y - 10, vx: 0, vy: 240 }] }), 0.02).run.combo, 0)
  const low = { x: 40, y: H + 20, vx: 0, vy: 200 }
  assert.equal(step(flying({ lives: 1, balls: [low] }), 0.02).run.over, true)
  const spare = step(flying({ balls: [low, { x: 90, y: 300, vx: 0, vy: 200 }] }), 0.02)
  assert.equal(spare.run.lives, 3)
  assert.equal(spare.run.balls.length, 1)
})

test('bombs chain, fire pierces, pickups work and a broken core clears the level', () => {
  const at = (level: number, kind: string, extra: Partial<Run> = {}) => {
    const bricks = layout(level)
    const brick = bricks.find(item => item.kind === kind)!
    return flying({ level, bricks, balls: [{ x: brick.x + brick.w / 2, y: brick.y + brick.h + 8, vx: 0, vy: -240 }], ...extra })
  }
  const boom = step(at(2, 'bomb'), 0.02, () => 0.9).run
  assert.ok(boom.bricks.filter(brick => brick.hp === 0).length >= 4)
  assert.ok(step(at(1, 'gift', { fire: 3 }), 0.02, () => 0.9).run.balls[0].vy < 0)
  const caught = (kind: 'multi' | 'wide' | 'heart') => step(flying({ lives: 2, balls: [{ x: 90, y: 300, vx: 0, vy: 200 }], pickups: [{ kind, x: W / 2, y: PADDLE_Y }] }), 0.02).run
  assert.equal(caught('multi').balls.length, 3)
  assert.ok(paddleWidth(caught('wide')) > paddleWidth(startRun()))
  assert.equal(caught('heart').lives, 3)
  const boss = at(5, 'core')
  boss.bricks.find(brick => brick.kind === 'core')!.hp = 1
  const down = step(boss, 0.02)
  assert.equal(down.run.level, 6)
  assert.equal(down.run.stuck, true)
})

test('runs end, and a steadier hand gets much further', () => {
  const play = (seed: number, hand: number, error: number) => {
    const random = seeded(seed)
    let run = startRun()
    let miss = 0
    while (!run.over && run.time < 2400) {
      if (run.stuck) run = launch(run, (random() - 0.5) * 1.4)
      const ball = run.balls.reduce((low, item) => (item.vy > 0 ? item.y : -1) > (low.vy > 0 ? low.y : -1) ? item : low)
      if (ball.vy > 0) run = movePaddle(run, run.paddle + Math.max(-hand / 60, Math.min(hand / 60, ball.x + miss - run.paddle)))
      const result = step(run, 1 / 60, random)
      run = result.run
      if (result.events.some(event => event.type === 'paddle')) miss = (random() + random() + random() - 1.5) * error * ballSpeed(run.level) / 250
    }
    return run
  }
  const runs = (hand: number, error: number) => Array.from({ length: 15 }, (_, i) => play(i + 1, hand, error)).sort((a, b) => a.score - b.score)
  const casual = runs(260, 75)
  const steady = runs(420, 52)
  const tell = (run: Run) => `level ${run.level} in ${(run.time / 60).toFixed(1)}m for ${run.score}`
  console.log(`Brick Bounce: casual ${tell(casual[7])}, steady ${tell(steady[7])}, best ${tell(steady[14])}`)
  assert.ok(casual[7].level >= 2)
  assert.ok(steady[7].score > casual[7].score)
  assert.ok(steady.every(run => run.over))
})

test('refresh restores a run, an old save still loads and a finished run keeps the record', () => {
  storage.clear()
  assert.deepEqual(loadBounce(), { best: 0, level: 0, saved: null })
  const run = { ...launch(startRun()), score: 40 }
  saveBounce(run)
  assert.equal(loadBounce().saved?.score, 40)
  storage.set('fag.bounce', JSON.stringify({ best: 900, level: 3, saved: {
    level: 3, score: 700, lives: 2, paddle: 180, ball: { x: 100, y: 300, vx: 100, vy: -200 }, stuck: false,
    bricks: [{ x: 14, y: 56, w: 60, h: 20, hp: 1, max: 2, row: 0 }], over: false, cleared: 2,
  } }))
  const old = loadBounce().saved!
  assert.equal(old.balls.length, 1)
  assert.equal(step(old, 0.02).run.bricks[0].x, 14)
  storage.set('fag.bounce', JSON.stringify({ best: 9, saved: { ...run, bricks: [null] } }))
  assert.equal(loadBounce().saved, null)
  saveBounce({ ...run, over: true, lives: 0, score: 90 })
  assert.deepEqual(loadBounce(), { best: 90, level: 1, saved: null })
})
