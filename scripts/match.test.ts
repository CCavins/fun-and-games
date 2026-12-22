import assert from 'node:assert/strict'
import test from 'node:test'
import { advance, deal, flip, hide, layout, startRun } from '../src/match/game.ts'
import { loadMatch, saveMatch } from '../src/match/storage.ts'

const seq = (values: number[]) => {
  let i = 0
  return () => values[i++ % values.length]
}

test('each round deals matching pairs and a miss can end the run', () => {
  const first = startRun(seq([0.1, 0.4, 0.8, 0.2]))
  assert.equal(first.cards.length, 16)
  assert.equal(first.budget, layout(1).budget)
  const faces = first.cards.map(card => card.face).sort((a, b) => a - b)
  assert.deepEqual(faces, [0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7])

  const pair = first.cards.findIndex((card, index) => first.cards.findIndex(other => other.face === card.face) !== index)
  const mate = first.cards.findIndex((card, index) => index !== pair && card.face === first.cards[pair].face)
  const opened = flip(flip(first, pair).run, mate)
  assert.equal(opened.event, 'match')
  assert.equal(opened.run.cards[pair].matched, true)

  const other = opened.run.cards.findIndex(card => !card.matched)
  const wrong = opened.run.cards.findIndex((card, index) => !card.matched && card.face !== opened.run.cards[other].face)
  const missed = flip(flip(opened.run, other).run, wrong)
  assert.equal(missed.event, 'miss')
  assert.equal(hide(missed.run).open.length, 0)

  const spent = { ...first, moves: first.budget - 1 }
  const last = flip(flip(spent, other).run, wrong)
  assert.equal(last.run.over, true)
})

test('clearing a board advances the round and raises the score', () => {
  let run = deal(1, 0, seq([0.3, 0.7, 0.1, 0.9]))
  for (let face = 0; face < 8; face++) {
    const spots = run.cards.flatMap((card, index) => card.face === face ? [index] : [])
    run = flip(flip(run, spots[0]).run, spots[1]).run
  }
  assert.equal(run.cards.every(card => card.matched), true)
  assert.ok(run.score >= 800)
  const next = advance(run)
  assert.equal(next.round, 2)
  assert.equal(next.cards.length, 20)
  assert.equal(next.score, run.score)
})

test('refresh restores an unfinished board and starting over keeps the record', () => {
  const storage = new Map<string, string>()
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
    getItem: (key: string) => storage.get(key),
    setItem: (key: string, value: string) => storage.set(key, value),
  } })
  assert.deepEqual(loadMatch(), { best: 0, round: 0, saved: null })
  const run = flip(startRun(seq([0.2, 0.5, 0.8])), 0).run
  saveMatch({ ...run, score: 40 })
  assert.equal(loadMatch().saved?.open[0], 0)
  assert.equal(loadMatch().best, 40)
  saveMatch(null)
  assert.equal(loadMatch().best, 40)
  assert.equal(loadMatch().saved, null)
})
