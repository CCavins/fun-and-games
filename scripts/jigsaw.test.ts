import assert from 'node:assert/strict'
import { existsSync, readdirSync } from 'node:fs'
import test from 'node:test'
import { BOARDS, HINTS, choosePicture, LEVELS, advance, deal, groupOf, hint, joins, move, pulls, solved, skipPicture, refill, spendHint, startRun, type Level, type Run } from '../src/jigsaw/game.ts'
import { PICTURES, SETS } from '../src/jigsaw/pictures.ts'
import { addToAlbum, loadAlbum, loadJigsaw, loadResults, saveJigsaw } from '../src/jigsaw/storage.ts'
import { MEDALS } from '../src/medals.ts'
import { seeded } from '../src/slot.ts'

const storage = new Map<string, string>()
Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
  getItem: (key: string) => storage.get(key) ?? null,
  setItem: (key: string, value: string) => storage.set(key, value),
} })

const with3 = (cards: number[]): Run => ({ ...startRun('classic', [], seeded(1)), size: 3, cards })

/** Always knows where a card goes. */
function finish(run: Run): Run {
  for (let i = 0; i < 400 && !solved(run); i++) {
    const { from, to } = hint(run)!
    run = move(run, from, to).run
  }
  assert.ok(solved(run))
  return run
}

function playOut(level: Level, seed: number): Run {
  const random = seeded(seed)
  let run = startRun(level, [], random)
  while (true) {
    run = finish(run)
    if (run.over) return run
    run = advance(run, random)
  }
}

test('a deal uses every card, puts none in its home spot, and joins none of them', () => {
  for (const size of [3, 4, 5, 6, 7, 8, 9]) for (let seed = 1; seed < 40; seed++) {
    const cards = deal(size, seeded(seed))
    assert.deepEqual(cards.slice().sort((a, b) => a - b), Array.from({ length: size * size }, (_, i) => i))
    const run = { ...with3(cards), size }
    assert.ok(cards.every((card, cell) => card !== cell && groupOf(run, cell).length === 1), `${size} seed ${seed}`)
  }
})

test('boards open completely separated and re-shuffle when skipping or picking a picture', () => {
  for (const level of Object.keys(LEVELS) as Level[]) for (let seed = 1; seed < 20; seed++) {
    const run = startRun(level, [], seeded(seed))
    assert.ok(!solved(run) && run.moves === 0)
    assert.ok(run.cards.every((card, cell) => card !== cell && groupOf(run, cell).length === 1), `${level} seed ${seed}`)
  }
  const run = startRun('classic', [], seeded(5))
  const skipped = skipPicture(run, [], 'any', seeded(6))
  assert.notDeepEqual(skipped.cards, run.cards)
  const picked = choosePicture(run, run.pictures[3]!, seeded(7))
  assert.notDeepEqual(picked.cards, run.cards)
})

test('two cards trade places, and matching neighbors join', () => {
  const run = with3([8, 1, 3, 2, 7, 0, 6, 5, 4])
  const { run: next, moved } = move(run, 5, 0)
  assert.ok(moved)
  assert.deepEqual(next.cards, [0, 1, 3, 2, 7, 8, 6, 5, 4])
  assert.deepEqual(joins(next, 0), [false, true, false, false])
  // 7 and 8 joined as well, away from their home row.
  assert.deepEqual(groupOf(next, 4).sort(), [4, 5])
  assert.equal(next.moves, 1)
})

test('a joined group moves as one, stops at the edge and swaps with what it covers', () => {
  const run = with3([0, 1, 5, 7, 3, 2, 8, 6, 4])
  assert.deepEqual(groupOf(run, 0), [0, 1])
  // One step right overlaps itself, so the covered card goes to the cell left empty.
  assert.deepEqual(move(run, 0, 1).run.cards, [5, 0, 1, 7, 3, 2, 8, 6, 4])
  // Aiming the left card at the last column holds the pair on the board.
  assert.deepEqual(move(run, 0, 5).run.cards, [3, 2, 5, 7, 0, 1, 8, 6, 4])
  assert.equal(move(run, 1, 2).run.moves, 1)
  assert.equal(move(run, 0, 0).moved, false)
})

test('the picture clears the frame on open sides and stays unbroken across joined ones', () => {
  const random = seeded(4)
  let bent = 0
  for (let round = 0; round < 40; round++) {
    let run = startRun('classic', [], random)
    assert.deepEqual(pulls(run, 0), [[1, 1], [-1, 1], [-1, -1], [1, -1]])
    while (!solved(run)) {
      const { from, to } = hint(run)!
      run = move(run, from, to).run
      if (solved(run)) break
      run.cards.forEach((_, cell) => {
        const [tl, tr, br, bl] = pulls(run, cell)
        const [top, right, bottom, left] = joins(run, cell)
        if (!top) assert.deepEqual([tl[1], tr[1]], [1, 1])
        if (!right) assert.deepEqual([tr[0], br[0]], [-1, -1])
        if (!bottom) assert.deepEqual([bl[1], br[1]], [-1, -1])
        if (!left) assert.deepEqual([tl[0], bl[0]], [1, 1])
        if (right) {
          const next = pulls(run, cell + 1)
          assert.deepEqual([tr, br], [next[0], next[3]])
        }
        if (bottom) {
          const next = pulls(run, cell + run.size)
          assert.deepEqual([bl, br], [next[0], next[1]])
        }
        if (tl[0] !== bl[0] || tl[1] !== tr[1]) bent++
      })
    }
    assert.ok(run.cards.every((_, cell) => pulls(run, cell).flat().every(value => value === 0)))
  }
  assert.ok(bent > 0)
})

test('no move ever loses a card', () => {
  const random = seeded(9)
  for (let round = 0; round < 60; round++) {
    let run = startRun('classic', [], random)
    for (let i = 0; i < 40; i++) {
      const pick = () => Math.floor(random() * run.cards.length)
      run = move(run, pick(), pick()).run
      assert.equal(new Set(run.cards).size, run.size * run.size)
    }
  }
})

test('hints always point somewhere legal, and run out', () => {
  let run = startRun('expert', [], seeded(3))
  for (let i = 0; i < HINTS; i++) run = spendHint(run)
  assert.equal(run.hints, 0)
  assert.equal(spendHint(run), run)
  const { from, to } = hint(run)!
  assert.equal(move(run, from, to).run.cards[to], to)
})

test('every level can be finished, inside par by a sharp player', () => {
  for (const level of Object.keys(LEVELS) as Level[]) {
    const runs = Array.from({ length: 30 }, (_, seed) => playOut(level, seed + 1))
    const average = Math.round(runs.reduce((sum, run) => sum + run.score, 0) / runs.length)
    console.log(`Picture Snap ${level}: perfect play averages ${average}`)
    assert.ok(runs.every(run => run.over && run.stars.length === BOARDS && run.stars.every(stars => stars === 3)))
    if (level === 'classic') assert.ok(average > MEDALS.jigsaw[2])
  }
})

test('new pictures are random and unsolved, from the chosen theme first', () => {
  const ids = PICTURES.map(picture => picture.id)
  const run = startRun('classic', [], seeded(5))
  assert.equal(new Set(run.pictures).size, BOARDS)
  assert.notDeepEqual(run.pictures, startRun('classic', [], seeded(6)).pictures)
  const seen = ids.filter(id => id !== 'babel' && id !== 'parrot')
  assert.deepEqual(startRun('classic', seen, seeded(5)).pictures.slice(0, 2).sort(), ['babel', 'parrot'])
  const setOf = (id: string) => PICTURES.find(picture => picture.id === id)!.set
  assert.ok(startRun('classic', [], seeded(5), 'magic').pictures.every(id => setOf(id) === 'magic'))
  const later = refill(run, [], 'real', seeded(2))
  assert.equal(later.pictures[0], run.pictures[0])
  assert.ok(later.pictures.slice(1).every(id => setOf(id) === 'real'))
})

test('skipping brings a different unsolved picture and keeps the score', () => {
  let run = advance(finish(startRun('classic', [], seeded(5))), seeded(5))
  const { score, stars } = run
  for (let i = 0; i < 30; i++) {
    const begun = move(run, hint(run)!.from, hint(run)!.to).run
    const next = skipPicture(begun, [run.pictures[0]!], 'any', seeded(i))
    assert.notEqual(next.pictures[1], run.pictures[1])
    assert.notEqual(next.pictures[1], run.pictures[0])
    assert.deepEqual([next.board, next.moves, next.hints, next.score, next.stars], [1, 0, HINTS, score, stars])
    assert.equal(new Set(next.pictures).size, BOARDS)
    run = next
  }
})

test('every picture has a file and a credit, and the album groups them in order', () => {
  const folder = new URL('../src/jigsaw/pictures/', import.meta.url)
  assert.ok(PICTURES.length >= 100)
  assert.equal(new Set(PICTURES.map(picture => picture.id)).size, PICTURES.length)
  assert.equal(readdirSync(folder).filter(name => name.endsWith('.webp')).length, PICTURES.length)
  for (const { id, title, by, license, source, set } of PICTURES) {
    assert.ok(existsSync(new URL(`${id}.webp`, folder)), id)
    assert.ok(title && by && set in SETS, id)
    if (license === 'Original') assert.equal(source, '', id)
    else assert.ok(['CC0', 'Public domain'].includes(license) && source.startsWith('https://commons.wikimedia.org/'), id)
  }
  // Numbers in the album count up through one theme after another.
  const order = PICTURES.map(picture => Object.keys(SETS).indexOf(picture.set))
  assert.deepEqual(order, order.slice().sort((a, b) => a - b))
})

test('any picture can be picked from the album at any time', () => {
  const run = startRun('classic', [], seeded(5))
  const pick = PICTURES.map(picture => picture.id).find(id => !run.pictures.includes(id))!
  assert.equal(choosePicture(run, pick).pictures[0], pick)
  assert.deepEqual(choosePicture(run, run.pictures[3]!).pictures.slice().sort(), run.pictures.slice().sort())
  const begun = move(run, hint(run)!.from, hint(run)!.to).run
  const swapped = choosePicture(begun, pick, seeded(1))
  assert.deepEqual([swapped.pictures[0], swapped.moves, swapped.board], [pick, 0, 0])
  const done = finish(begun)
  assert.equal(advance(choosePicture(done, pick), seeded(1)).pictures[1], pick)
  // One solved earlier can be played again.
  const again = advance(choosePicture(done, run.pictures[0]!), seeded(1))
  assert.deepEqual([again.board, again.pictures[1]], [1, run.pictures[0]])
})

test('refresh restores a board or a finished picture, and damaged saves are dropped', () => {
  storage.clear()
  const run = startRun('classic', [], seeded(2))
  saveJigsaw(run)
  assert.equal(loadJigsaw().saved, null)
  const begun = move(run, hint(run)!.from, hint(run)!.to).run
  saveJigsaw(begun)
  assert.deepEqual(loadJigsaw().saved, begun)
  const done = finish(begun)
  saveJigsaw(done)
  assert.equal(advance(loadJigsaw().saved!, seeded(1)).board, 1)
  for (const broken of [{ cards: [0, 0, 1] }, { size: 9 }, { level: 'toString' }, { pictures: ['nope'] }, { stars: [] }, { hints: 9 }]) {
    storage.set('fag.jigsaw', JSON.stringify({ best: 70, saved: { ...done, ...broken } }))
    assert.deepEqual(loadJigsaw(), { best: 70, saved: null })
  }
  addToAlbum('babel')
  addToAlbum('babel')
  assert.deepEqual(loadAlbum(), ['babel'])
})

test('the album keeps the best score for each picture', () => {
  storage.clear()
  addToAlbum('babel', { points: 300, stars: 2, moves: 20, cards: 16 })
  addToAlbum('babel', { points: 200, stars: 1, moves: 40, cards: 9 })
  assert.equal(loadResults().babel.points, 300)
  addToAlbum('babel', { points: 420, stars: 3, moves: 11, cards: 25 })
  assert.deepEqual(loadResults().babel, { points: 420, stars: 3, moves: 11, cards: 25 })
  storage.set('fag.jigsaw.results', '{"babel":{"points":-1},"nope":{"points":1,"stars":1,"moves":1,"cards":9}}')
  assert.deepEqual(loadResults(), {})
  assert.deepEqual(loadAlbum(), ['babel'])
})
