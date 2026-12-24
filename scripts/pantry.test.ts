import assert from 'node:assert/strict'
import test from 'node:test'
import { COLS, MAZES, ROWS, STEP, chasing, layout, open, startRun, step, type Cat, type Dir, type Run } from '../src/pantry/game.ts'
import { loadPantry, savePantry } from '../src/pantry/storage.ts'

const storage = new Map<string, string>()
Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
  getItem: (key: string) => storage.get(key) ?? null,
  setItem: (key: string, value: string) => storage.set(key, value),
} })

/** A run with the cats parked far away at home, ready to move. */
const quiet = (extra: Partial<Run> = {}): Run => {
  const run = startRun()
  run.ready = 0
  run.cats.forEach(cat => Object.assign(cat, { state: 'home', x: 9, y: 9, wait: 1e6 }))
  return Object.assign(run, extra)
}
const roam = (cat: Partial<Cat>): Cat => ({ name: 'red', x: 1, y: 1, dir: 'left', state: 'roam', scared: false, wait: 0, ...cat })
const run = (state: Run, seconds: number, want?: Dir) => {
  const events = []
  for (let i = 0; i < seconds * 60; i++) events.push(...step(state, { want }, 1 / 60, () => 0.3))
  return events
}

const total = (maze: number) => layout(maze).crumbs.length + layout(maze).cheese.length

test('every maze is closed, has no dead ends, and every crumb can be reached', () => {
  MAZES.forEach((rows, maze) => {
    assert.equal(rows.length, ROWS)
    assert.ok(rows.every(row => row.length === COLS), `maze ${maze}`)
    const seen = new Set(['9,15'])
    const queue = [[9, 15]]
    while (queue.length) {
      const [x, y] = queue.shift()!
      const ways = Object.values(STEP).map(dir => [(x! + dir.x + COLS) % COLS, y! + dir.y] as const)
        .filter(([nx, ny]) => ny >= 0 && ny < ROWS && open(maze, nx, ny))
      if (y !== 9) assert.ok(ways.length >= 2, `dead end at ${x},${y} in maze ${maze}`)
      for (const [nx, ny] of ways) {
        if (seen.has(`${nx},${ny}`)) continue
        seen.add(`${nx},${ny}`)
        queue.push([nx, ny])
      }
    }
    const full = layout(maze)
    assert.equal(full.cheese.length, 4)
    assert.ok([...full.crumbs, ...full.cheese].every(at => seen.has(at)), `maze ${maze}`)
    assert.equal(open(maze, 9, 8), false, 'the mouse cannot enter the cats’ house')
    assert.ok(open(maze, 8, 15), 'the mouse can set off')
  })
})

test('an unfinished run saved before the new mazes still loads', () => {
  const state = quiet({ level: 2, score: 50 })
  Object.assign(state, { maze: 0, ...layout(0) })
  const old = { ...state } as Partial<Run>
  delete old.maze
  storage.set('fag.pantry', JSON.stringify({ best: 50, saved: old }))
  assert.equal(loadPantry().saved?.maze, 0)
  storage.clear()
})

test('a turn asked for early is taken at the next opening, and walls stop the mouse', () => {
  const state = quiet()
  run(state, 0.1, 'left')
  assert.ok(state.x < 9 && state.y === 15)
  // Ask for up while running left: the first opening up from row 15 is column 8.
  run(state, 0.5, 'up')
  assert.equal(state.x, 8)
  assert.ok(state.y < 15)
  const blocked = quiet({ x: 1, y: 19, dir: 'left', want: 'left' })
  run(blocked, 0.5)
  assert.deepEqual([blocked.x, blocked.y, blocked.moving], [1, 19, false])
})

test('the side tunnel wraps around', () => {
  const state = quiet({ x: 1, y: 9, dir: 'left', want: 'left' })
  run(state, 0.4)
  assert.ok(state.x > COLS - 3, `wrapped to ${state.x}`)
})

test('crumbs score, cheese scares the cats and scared cats pay double each time', () => {
  const state = quiet({ x: 2, y: 3, dir: 'left', want: 'left' })
  run(state, 0.3)
  assert.equal(state.score, 20, 'two crumbs, then the wall')
  // The mouse waits on the cheese against a wall, and eating it turns the cats around into it.
  const cheesy = quiet({ x: 1, y: 2, dir: 'left', want: 'left' })
  cheesy.cats[0] = roam({ x: 2.6, y: 3, dir: 'right' })
  cheesy.cats[1] = roam({ name: 'pink', x: 3.4, y: 3, dir: 'right' })
  const events = run(cheesy, 1)
  assert.ok(events.some(event => event.type === 'cheese'))
  assert.deepEqual(events.filter(event => event.type === 'cat').map(event => 'points' in event && event.points), [200, 400])
  assert.equal(cheesy.lives, 3)
})

test('a cat that catches the mouse costs a life and resets the board', () => {
  const state = quiet({ x: 5, y: 1, dir: 'left', want: 'left' })
  state.cats[0] = roam({ x: 3, y: 1, dir: 'right' })
  const events = run(state, 2)
  assert.ok(events.some(event => event.type === 'die'))
  assert.equal(state.lives, 2)
  assert.deepEqual([state.x, state.y], [9, 15])
  const last = quiet({ lives: 1, x: 5, y: 1, dir: 'left', want: 'left' })
  last.cats[0] = roam({ x: 3, y: 1, dir: 'right' })
  run(last, 2)
  assert.equal(last.over, true)
})

test('cats leave home one at a time and an eaten cat goes home and comes back', () => {
  const state = startRun()
  state.ready = 0
  const out: string[] = []
  for (let i = 0; i < 11 * 60 && !state.dying; i++) {
    step(state, {}, 1 / 60, () => 0.3)
    assert.ok(state.cats.filter(cat => cat.state === 'leaving').length <= 1)
    for (const cat of state.cats) if (cat.state === 'roam' && !out.includes(cat.name)) out.push(cat.name)
  }
  assert.deepEqual(out, ['red', 'pink', 'cyan'])
  assert.ok(state.cats[3]!.wait < 6, 'orange is next')
  const eyes = quiet()
  eyes.cats[0] = roam({ x: 3, y: 7, dir: 'right', state: 'eaten' })
  run(eyes, 4)
  assert.equal(eyes.cats[0]!.state, 'roam')
  assert.equal(eyes.cats[0]!.scared, false)
})

test('cats scatter first and then chase', () => {
  assert.equal(chasing(0), false)
  assert.equal(chasing(8), true)
  assert.equal(chasing(30), false)
  assert.equal(chasing(500), true)
})

test('clearing the last crumb moves on to a faster level with a full board', () => {
  const state = quiet({ crumbs: ['2,3'], cheese: [], x: 3, y: 3, dir: 'left', want: 'left' })
  const events = run(state, 3)
  assert.ok(events.some(event => event.type === 'clear'))
  assert.equal(state.level, 2)
  assert.equal(state.maze, 1)
  assert.equal(state.crumbs.length + state.cheese.length, total(1))
})

test('runs save and load, and broken saves are ignored', () => {
  const state = quiet({ score: 120 })
  run(state, 0.5, 'left')
  savePantry(state)
  const loaded = loadPantry()
  assert.equal(loaded.best, state.score)
  assert.deepEqual(loaded.saved?.crumbs, state.crumbs)
  storage.set('fag.pantry', JSON.stringify({ best: 5, saved: { ...state, cats: [] } }))
  assert.equal(loadPantry().saved, null)
  assert.equal(loadPantry().best, 5)
})
