import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { seeded } from '../src/slot.ts'
import { COLS, LIVES, SIZE, SPARE, WORDS, blast, findWords, hasWord, lettersNeeded, play, shuffle, startRun, trace, unpack, wordOf, worth, type Run } from '../src/words/game.ts'
import { loadWords, saveWords } from '../src/words/storage.ts'

const store = new Map<string, string>()
globalThis.localStorage = { getItem: key => store.get(key) ?? null, setItem: (key, value) => void store.set(key, value), removeItem: key => void store.delete(key) } as Storage

const list = unpack(readFileSync(new URL('../src/words/words.txt', import.meta.url), 'utf8'))

function board(letters: string): Run {
  const run = startRun(list, seeded(1))
  run.tiles = [...letters.replace(/\s/g, '')].map((letter, id) => ({ id, letter, kind: 'plain', timer: 0 }))
  assert.equal(run.tiles.length, SIZE)
  return run
}
const PLAIN = 'stone rxkcv bdgmp fhwzj clnvb rxkcv'

/** A casual player spots short words. A sharp one sees more and goes for thorns. */
function game(seed: number, sees: number, longest: number): Run {
  const random = seeded(seed)
  const run = startRun(list, random)
  for (let turn = 0; !run.over && turn < 800; turn++) {
    const all = [...findWords(run, list).values()].filter(path => wordOf(run, path).length <= longest)
    if (!all.length) {
      if (!shuffle(run, list, random)) break
      continue
    }
    const spotted = Array.from({ length: sees }, () => all[Math.floor(random() * all.length)])
    const value = (path: number[]) => worth(run, path) + [...path, ...blast(run, path)].reduce((sum, cell) => sum + (run.tiles[cell].kind === 'thorn' ? 500 / run.tiles[cell].timer : 0), 0)
    play(run, spotted.toSorted((a, b) => value(b) - value(a))[0], list, random)
  }
  return run
}

test('the word list unpacks in order and knows common words', () => {
  assert.ok(list.length > 240000)
  assert.ok(list.every((word, i) => /^[a-z]{3,15}$/.test(word) && (!i || list[i - 1] < word)))
  for (const word of ['cat', 'stone', 'quiz', 'jungle', 'elephant']) assert.ok(hasWord(list, word), word)
  for (const word of ['xqz', 'ca', 'stonee', '']) assert.ok(!hasWord(list, word), word)
})

test('plurals, past tenses, British spellings and newer words all count', () => {
  for (const word of ['cats', 'boxes', 'berries', 'mice', 'walked', 'running', 'faster', 'happiest', 'colours', 'selfies', 'emailed', 'blogging', 'wifi', 'extraordinary', 'tyranny']) assert.ok(hasWord(list, word), word)
  for (const word of ['at', 'zzxq', 'runned']) assert.ok(!hasWord(list, word), word)
})

test('only touching, unused tiles that spell a word can be played', () => {
  const run = board(PLAIN)
  assert.equal(play(run, [0, 2, 3], list), null)
  assert.equal(play(run, [0, 1, 0], list), null)
  assert.equal(play(run, [5, 6, 7], list), null)
  assert.equal(run.words, 0)
  const result = play(run, [2, 3, 4], list, seeded(2))
  assert.equal(result?.word, 'one')
  assert.equal(result?.gained, 30)
  assert.equal(run.tiles.length, SIZE)
})

test('longer words score more and clear more', () => {
  const run = board(PLAIN)
  assert.ok(worth(run, [0, 1, 2, 3, 4]) > worth(run, [2, 3, 4]) * 3)
  assert.deepEqual(blast(run, [2, 3, 4]), [])
  assert.deepEqual(blast(run, [0, 1, 2, 3, 4]), [4 + COLS])
  run.tiles[2].kind = 'gold'
  assert.equal(worth(run, [2, 3, 4]), 60)
})

test('Q always brings its U', () => {
  const run = board('qizne rxkcv bdgmp fhwzj clnvb rxkcv')
  assert.equal(wordOf(run, [0, 1, 2]), 'quiz')
  assert.ok(play(run, [0, 1, 2], list, seeded(1)))
  assert.deepEqual(trace(board('qizne rxkcv bdgmp fhwzj clnvb rxkcv'), 'quiz'), [0, 1, 2])
})

test('thorns bite when their timer runs out, and playing one removes it', () => {
  const run = board(PLAIN)
  Object.assign(run.tiles[29], { kind: 'thorn', timer: 1 })
  const bite = play(run, [2, 3, 4], list, seeded(3))!
  assert.ok(bite.events.some(event => event.type === 'bite'))
  assert.equal(run.lives, LIVES - 1)
  const safe = board(PLAIN)
  Object.assign(safe.tiles[2], { kind: 'thorn', timer: 1 })
  play(safe, [2, 3, 4], list, seeded(3))
  assert.equal(safe.lives, LIVES)
})

test('running out of words costs a life, and filling the vine early pays', () => {
  const short = { ...board(PLAIN), left: 1 }
  const empty = play(short, [2, 3, 4], list, seeded(3))!
  assert.ok(empty.events.some(event => event.type === 'empty'))
  assert.deepEqual([short.lives, short.left, short.level, short.climbed], [LIVES - 1, WORDS, 1, 3])
  const last = { ...board(PLAIN), left: 1, lives: 1 }
  play(last, [2, 3, 4], list, seeded(3))
  assert.ok(last.over)
  const full = { ...board(PLAIN), left: 5, climbed: lettersNeeded(1) - 3 }
  play(full, [2, 3, 4], list, seeded(3))
  assert.deepEqual([full.level, full.left, full.climbed, full.lives, full.score], [2, WORDS, 0, LIVES, 30 + 4 * SPARE])
  // Even the last word can fill it.
  const just = { ...board(PLAIN), left: 1, climbed: lettersNeeded(1) - 3 }
  play(just, [2, 3, 4], list, seeded(3))
  assert.deepEqual([just.level, just.lives], [2, LIVES])
})

test('typing a word finds tiles that spell it, and prefers thorns', () => {
  const run = board('one ab one cd xxxxx xxxxx xxxxx xxxxx'.replace(/\s/g, ''))
  run.tiles[5].kind = 'thorn'
  run.tiles[5].timer = 2
  const path = trace(run, 'one')!
  assert.equal(wordOf(run, path), 'one')
  assert.ok(path.includes(5))
  assert.equal(trace(run, 'zebra'), null)
})

test('fresh boards and shuffles always leave plenty to spell', () => {
  for (let seed = 0; seed < 30; seed++) {
    const random = seeded(seed)
    const run = startRun(list, random)
    assert.ok(findWords(run, list, 25).size >= 25)
    const letters = run.tiles.map(tile => tile.letter).sort().join('')
    assert.ok(shuffle(run, list, random))
    assert.equal(run.tiles.map(tile => tile.letter).sort().join(''), letters)
    assert.ok(findWords(run, list, 12).size >= 12)
  }
})

test('saves come back whole, and damaged ones are dropped', () => {
  store.clear()
  const run = board(PLAIN)
  play(run, [0, 1, 2, 3, 4], list, seeded(3))
  saveWords(run)
  assert.deepEqual(loadWords().saved, run)
  assert.equal(loadWords().longest, 'stone')
  const { left: _left, ...old } = run
  store.set('fag.words', JSON.stringify({ best: 70, saved: old }))
  assert.equal(loadWords().saved?.left, WORDS)
  for (const wreck of [{ tiles: [] }, { lives: 9 }, { tiles: run.tiles.map(tile => ({ ...tile, letter: '<b>' })) }]) {
    store.set('fag.words', JSON.stringify({ best: 70, saved: { ...run, ...wreck } }))
    assert.deepEqual([loadWords().best, loadWords().saved], [70, null])
  }
})

test('sharper players last longer and score more, and every run ends', () => {
  const seeds = Array.from({ length: 10 }, (_, i) => i + 1)
  const middle = (runs: Run[], of: (run: Run) => number) => runs.map(of).sort((a, b) => a - b)[5]
  const casual = seeds.map(seed => game(seed, 2, 4))
  const sharp = seeds.map(seed => game(seed, 7, 6))
  // Plays the best of everything it sees and never forgets a thorn.
  const expert = seeds.map(seed => game(seed, 60, 8))
  const show = (runs: Run[]) => `level ${middle(runs, run => run.level)}, ${middle(runs, run => run.words)} words, ${middle(runs, run => run.score)} (best ${Math.max(...runs.map(run => run.score))})`
  console.log(`Word Vine: casual ${show(casual)} | sharp ${show(sharp)} | expert ${show(expert)}`)
  assert.ok([...casual, ...sharp, ...expert].every(run => run.over))
  assert.ok(middle(casual, run => run.words) >= 15)
  assert.ok(middle(sharp, run => run.score) > middle(casual, run => run.score) * 2)
})
