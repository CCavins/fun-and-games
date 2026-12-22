import assert from 'node:assert/strict'
import test from 'node:test'
import { PADS, beat, expected, extend, isReverse, padsAt, startRun, tap, type Run } from '../src/echo/game.ts'
import { loadEcho, saveEcho } from '../src/echo/storage.ts'

test('new chimes join, reverse rounds run backward and five wins return a life', () => {
  let run: Run = startRun(() => 0)
  while (run.round < 12) {
    if (run.round === 5) run = { ...run, lives: 1 }
    assert.ok(run.sequence.every(pad => pad < padsAt(run.round)))
    if (isReverse(run.round)) assert.equal(expected(run), run.sequence.at(-1))
    let event = ''
    while (event !== 'round') {
      const result = tap(run, expected(run))
      run = result.run
      event = result.event
    }
    run = extend(run, () => 0.3)
    if (run.round === 6) assert.equal(run.lives, 2)
  }
  assert.ok(run.sequence.includes(PADS - 1))
  assert.ok(beat(10) < beat(2))
  assert.equal(run.score, 20 * 66 + 20 * 12)
})

test('a correct pattern scores and a wrong chime costs a life', () => {
  let run = startRun(() => 0)
  assert.deepEqual(run.sequence, [0])
  const hit = tap(run, 0)
  assert.equal(hit.event, 'round')
  assert.equal(hit.run.score, 20)
  run = extend(hit.run, () => 0.9)
  assert.equal(run.sequence.length, 2)
  assert.equal(run.round, 2)
  const miss = tap(run, 1)
  assert.equal(miss.event, 'miss')
  assert.equal(miss.run.lives, 2)
  const last = tap({ ...miss.run, lives: 1 }, 1)
  assert.equal(last.run.over, true)
})

test('refresh restores an echo run and a finished run keeps the record', () => {
  const storage = new Map<string, string>()
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
    getItem: (key: string) => storage.get(key),
    setItem: (key: string, value: string) => storage.set(key, value),
  } })
  assert.deepEqual(loadEcho(), { best: 0, round: 0, saved: null })
  const run = { ...extend(tap(startRun(() => 0), 0).run, () => 0.5), score: 20 }
  saveEcho(run)
  assert.equal(loadEcho().best, 20)
  assert.equal(loadEcho().saved?.sequence.length, 2)
  assert.equal(loadEcho().saved?.step, 0)
  const { replay: _r, ...old } = run
  localStorage.setItem('fag.echo', JSON.stringify({ best: 20, round: 2, saved: old }))
  assert.equal(loadEcho().saved?.replay, true)
  saveEcho({ ...run, over: true, lives: 0, score: 60 })
  assert.equal(loadEcho().best, 60)
  assert.equal(loadEcho().saved, null)
})
