import assert from 'node:assert/strict'
import test from 'node:test'
import { COLOR_PAD, COLS, ROWS, ROW_PAD, STONE, deal, group, hasMove, markOf, plan, pop, startRun, type Run } from '../src/pop/game.ts'
import { loadPop, savePop } from '../src/pop/storage.ts'
import { seeded } from '../src/slot.ts'

const storage = new Map<string, string>()
Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
  getItem: (key: string) => storage.get(key) ?? null,
  setItem: (key: string, value: string) => storage.set(key, value),
} })
/** A pond with no groups at all, to paint test shapes onto. */
const quiet = () => Array.from({ length: COLS * ROWS }, (_, i) => 1 + (i % COLS + Math.floor(i / COLS)) % 2)
const pond = (paint: Record<number, number>, extra: Partial<Run> = {}): Run => {
  const cells = quiet()
  for (const [at, cell] of Object.entries(paint)) cells[Number(at)] = cell
  return { ...startRun(() => 0.3), cells, ...extra }
}

test('a group of three pops and scores, and a smaller tap does nothing', () => {
  const run = pond({ 0: 3, 1: 3, 7: 3, 20: 4 })
  assert.equal(group(run.cells, 0).length, 3)
  assert.equal(pop(run, 20).removed.length, 0)
  const popped = pop(run, 0, () => 0)
  assert.equal(popped.gained, 45)
  assert.equal(popped.run.left, run.left - 1)
  assert.equal(hasMove(quiet()), false)
})

test('big groups make special pads, which clear a row or a color, and stones break', () => {
  const six = pop(pond({ 0: 3, 1: 3, 2: 3, 3: 3, 4: 3, 5: 3 }), 0, () => 0)
  assert.equal(six.made, 'row')
  assert.equal(markOf(six.run.cells[0]), 'row')
  assert.equal(pop(pond({ 0: 3 + ROW_PAD, 7: 3, 14: 3 }), 0, () => 0).removed.length, 3 + COLS - 1)
  assert.equal(pop(pond({ 0: 3 + COLOR_PAD, 1: 3, 2: 3, 40: 3, 62: 3 }), 0, () => 0).removed.length, 5)
  assert.ok(pop(pond({ 0: 3, 1: 3, 2: 3, 3: STONE }), 0, () => 0).removed.includes(3))
})

test('reaching the target clears the level, and running out of pops ends the run', () => {
  const paint = { 0: 3, 1: 3, 2: 3 }
  const cleared = pop(pond(paint, { progress: plan(1).target - 10, left: 4 }), 0)
  assert.equal(cleared.cleared, true)
  assert.equal(cleared.run.level, 2)
  assert.equal(cleared.bonus, 3 * 40)
  assert.equal(pop(pond(paint, { left: 1 }), 0).run.over, true)
  for (let level = 1; level < 30; level++) assert.ok(hasMove(deal(level)))
})

test('planning ahead beats popping anything, and every run ends', () => {
  // Planning means asking what the pond will look like after each pop.
  const value = (run: Run, at: number, plans: boolean) => {
    const result = pop(run, at, () => 0.999)
    if (!plans || result.cleared) return result.gained
    const { cells } = result.run
    const seen = new Set<number>()
    const promise = cells.reduce((sum, _, i) => {
      if (seen.has(i)) return sum
      const found = group(cells, i)
      found.forEach(cell => seen.add(cell))
      return sum + found.length * found.length * 2 + found.filter(cell => markOf(cells[cell])).length * 60
    }, 0)
    return result.gained + promise
  }
  const play = (seed: number, plans: boolean) => {
    const random = seeded(seed)
    let run = startRun(random)
    while (!run.over && run.pops < 3000) {
      const seen = new Set<number>()
      const options = run.cells.flatMap((_, at) => {
        if (seen.has(at)) return []
        const found = group(run.cells, at)
        found.forEach(cell => seen.add(cell))
        return found.length >= 3 ? [at] : []
      })
      const at = plans ? options.map(option => [option, value(run, option, true)]).sort((a, b) => b[1] - a[1])[0][0] : options[Math.floor(random() * options.length)]
      run = pop(run, at, random).run
    }
    return run
  }
  const runs = (plans: boolean) => Array.from({ length: 31 }, (_, i) => play(i + 1, plans)).sort((a, b) => a.score - b.score)
  const casual = runs(false)
  const sharp = runs(true)
  const tell = (run: Run) => `level ${run.level} in ${run.pops} pops for ${run.score}`
  console.log(`Pond Pop: casual ${tell(casual[15])}, sharp ${tell(sharp[15])}, best ${tell(sharp[30])}`)
  assert.ok(sharp[15].level > casual[15].level)
  assert.ok(sharp.every(run => run.over))
})

test('refresh restores a pond, and an old best becomes the classic best', () => {
  storage.clear()
  assert.deepEqual(loadPop(), { best: 0, level: 0, classic: 0, saved: null })
  const run = pop(pond({ 0: 3, 1: 3, 2: 3, 30: 4, 31: 4, 32: 4 }), 0, () => 0.4).run
  savePop(run)
  assert.equal(loadPop().saved?.pops, 1)
  savePop(null)
  assert.equal(loadPop().best, run.score)
  storage.set('fag.pop', JSON.stringify({ best: 5200, saved: { cells: run.cells, score: 900, pops: 12, over: false } }))
  const old = loadPop()
  assert.deepEqual([old.best, old.classic, old.saved?.level, old.saved?.score], [0, 5200, 1, 0])
  savePop(old.saved && { ...old.saved, score: 70, pops: 1 })
  assert.deepEqual([loadPop().best, loadPop().classic], [70, 5200])
})
