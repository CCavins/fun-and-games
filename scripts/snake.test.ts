import assert from 'node:assert/strict'
import test from 'node:test'
import { COLS, ROWS, TREAT_STEPS, chainMultiplier, startRun, step, stonesFor, turn, type Cell, type Dir, type Run } from '../src/snake/game.ts'
import { loadSnake, saveSnake } from '../src/snake/storage.ts'
import { seeded } from '../src/slot.ts'

const MOVES: [Dir, number, number][] = [['up', 0, -1], ['down', 0, 1], ['left', -1, 0], ['right', 1, 0]]

/** Shortest first move toward a goal, or how many cells are reachable without one. */
function search(run: Run, from: Cell, goal?: Cell): { dir?: Dir; size: number } {
  const blocked = new Set([...run.snake.slice(0, -1), ...run.stones].map(cell => cell.x + cell.y * COLS))
  const queue: { x: number; y: number; first?: Dir }[] = [from]
  for (let i = 0; i < queue.length; i++) {
    const at = queue[i]
    if (goal && at.x === goal.x && at.y === goal.y) return { dir: at.first, size: queue.length }
    for (const [dir, dx, dy] of MOVES) {
      const x = at.x + dx
      const y = at.y + dy
      if (x < 0 || y < 0 || x >= COLS || y >= ROWS || blocked.has(x + y * COLS)) continue
      blocked.add(x + y * COLS)
      queue.push({ x, y, first: at.first ?? dir })
    }
  }
  return { size: queue.length }
}

test('every garden leaves all open cells connected and keeps stones off the snake', () => {
  const run = startRun(() => 0)
  assert.equal(stonesFor(0, run.snake).length, 0)
  for (let garden = 1; garden <= 12; garden++) {
    for (const x of [0, 5, 10]) {
      const stones = stonesFor(garden, [{ x, y: 0 }])
      assert.ok(stones.length >= 4)
      assert.equal(search({ ...run, snake: [], stones }, { x, y: 0 }).size, COLS * ROWS - stones.length + 1)
    }
  }
})

test('treats, chains and stones each do their job', () => {
  const run: Run = { ...turn(startRun(() => 0), 'right'), food: { x: 0, y: 0 } }
  const treat = (kind: 'gold' | 'slow' | 'shrink') => step({ ...run, treat: { x: 6, y: 8, kind, left: 10 }, snake: [...run.snake, { x: 2, y: 8 }, { x: 1, y: 8 }, { x: 0, y: 8 }] })
  assert.equal(treat('gold').run.score, 50)
  assert.ok(treat('slow').run.slow > 0)
  assert.equal(treat('shrink').run.snake.length, 3)
  assert.equal(step({ ...run, treat: { x: 0, y: 1, kind: 'gold', left: 1 } }).run.treat, null)
  assert.equal(step({ ...run, food: { x: 6, y: 8 }, chain: 2, since: 4 }).run.score, 10 * chainMultiplier(3))
  assert.equal(step({ ...run, food: { x: 6, y: 8 }, chain: 5, since: 99 }).run.chain, 1)
  assert.equal(step({ ...run, stones: [{ x: 6, y: 8 }] }).event, 'crash')
  assert.ok(TREAT_STEPS > COLS + ROWS)
})

test('a careful bot sees several gardens and still loses in the end', () => {
  const play = (seed: number, slip: number) => {
    const random = seeded(seed)
    let run = turn(startRun(random), 'right')
    let steps = 0
    while (!run.over && steps++ < 20000) {
      let { dir } = search(run, run.snake[0], run.treat && run.treat.left > 14 ? run.treat : run.food)
      const room = (move: Dir) => {
        const result = step(turn({ ...run, nextDir: run.dir, queued: undefined }, move), () => 0)
        return result.event === 'crash' ? -1 : search(result.run, result.run.snake[0]).size
      }
      if (!dir || room(dir) < run.snake.length) dir = MOVES.map(move => move[0]).sort((a, b) => room(b) - room(a))[0]
      if (random() > slip) run = turn(run, dir)
      run = step(run, random).run
    }
    return { run, steps }
  }
  const runs = Array.from({ length: 15 }, (_, i) => play(i + 1, 0.04)).sort((a, b) => a.run.score - b.run.score)
  const tell = ({ run, steps }: { run: Run; steps: number }) => `${run.eaten} berries, ${run.score} points, about ${Math.round(steps * 0.12)}s`
  console.log(`Garden Snake: low ${tell(runs[2])}; middle ${tell(runs[7])}; best ${tell(runs[14])}`)
  assert.ok(runs[7].run.eaten >= 8)
  assert.ok(runs.every(({ run }) => run.over))
})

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
  const { treat: _t, stones: _s, slow: _w, chain: _c, since: _n, ...old } = run
  localStorage.setItem('fag.snake', JSON.stringify({ best: 25, length: 4, saved: old }))
  assert.deepEqual(loadSnake().saved?.stones, [])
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
