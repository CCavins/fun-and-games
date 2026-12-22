import assert from 'node:assert/strict'
import test from 'node:test'
import { BOARDS, PICTURES, advance, scramble, slide, solvable, solved, starsFor, startRun, type Run } from '../src/slide/game.ts'
import { loadSlide, saveSlide } from '../src/slide/storage.ts'
import { seeded } from '../src/slot.ts'

const storage = new Map<string, string>()
Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
  getItem: (key: string) => storage.get(key) ?? null,
  setItem: (key: string, value: string) => storage.set(key, value),
} })
const finish = (run: Run): Run => {
  const tiles = Array.from({ length: run.tiles.length }, (_, i) => i + 1)
  tiles[tiles.length - 2] = 0
  tiles[tiles.length - 1] = tiles.length - 1
  return slide({ ...run, tiles }, tiles.length - 1).run
}

test('every scramble is solvable and unsolved', () => {
  for (let seed = 1; seed < 80; seed++) {
    for (const { size, par } of BOARDS) {
      const tiles = scramble(size, par, seeded(seed))
      assert.ok(solvable(tiles, size) && !solved(tiles))
    }
  }
})

test('a tap slides the whole row or column toward the gap as one move', () => {
  const run = { ...startRun(() => 0.3), size: 3, tiles: [1, 2, 3, 0, 4, 5, 6, 7, 8] }
  const row = slide(run, 5)
  assert.deepEqual(row.run.tiles, [1, 2, 3, 4, 5, 0, 6, 7, 8])
  assert.equal(row.run.moves, 1)
  assert.deepEqual(slide(run, 0).run.tiles, [0, 2, 3, 1, 4, 5, 6, 7, 8])
  assert.equal(slide(run, 1).moved, false)
})

test('five boards make a run, with fresh pictures and more stars for fewer moves', () => {
  let run = startRun(seeded(4))
  const pictures = new Set<number>()
  for (let i = 0; i < BOARDS.length; i++) {
    assert.equal(run.size, BOARDS[i].size)
    assert.ok(run.picture >= 0 && run.picture < PICTURES)
    pictures.add(run.picture)
    run = finish(run)
    assert.equal(run.over, i === BOARDS.length - 1)
    if (!run.over) run = advance(run, seeded(i))
  }
  assert.equal(pictures.size, 5)
  console.log(`Tile Slide: a perfect run scores up to ${run.score}`)
  assert.deepEqual([starsFor(10, 10), starsFor(20, 10), starsFor(40, 10)], [3, 2, 1])
})

test('refresh restores a board, even a finished one, and an old best becomes the classic best', () => {
  storage.clear()
  const run = finish(startRun(seeded(2)))
  saveSlide(run)
  assert.equal(solved(loadSlide().saved!.tiles), true)
  assert.equal(advance(loadSlide().saved!).stars.length, 1)
  saveSlide(null)
  assert.deepEqual(loadSlide(), { best: run.score, classic: 0, saved: null })
  storage.set('fag.slide', JSON.stringify({ best: 1800, saved: { size: 4, tiles: scramble(4, 20, seeded(3)), moves: 12, score: 700, solvedCount: 3, over: false } }))
  const old = loadSlide()
  assert.deepEqual([old.best, old.classic, old.saved?.moves, old.saved?.stars.length], [0, 1800, 12, 0])
})
