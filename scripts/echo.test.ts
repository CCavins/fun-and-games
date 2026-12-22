import assert from 'node:assert/strict'
import test from 'node:test'
import { GROOVE, LIVES, SONG_BONUS, VERSES, advance, beatOf, expected, gapBefore, hasDuets, lengthOf, singersAt, startRun, swapSeats, tap, twistOf, versePoints, type Run } from '../src/echo/game.ts'
import { loadEcho, saveEcho } from '../src/echo/storage.ts'
import { seeded } from '../src/slot.ts'

const store = new Map<string, string>()
globalThis.localStorage = { getItem: key => store.get(key) ?? null, setItem: (key, value) => void store.set(key, value), removeItem: key => void store.delete(key) } as Storage

/** Echo the whole phrase and return the last event. */
function echo(run: Run, inTime = false) {
  let event = ''
  while (event !== 'verse' && event !== 'song') for (const pad of [...expected(run).pads]) event = tap(run, pad, inTime).event
  return event
}
const until = (song: number, random = seeded(4)) => {
  const run = startRun(random)
  while (run.song < song) { echo(run); advance(run, random) }
  return run
}
const wrong = (run: Run) => Array.from({ length: singersAt(run.song) }, (_, i) => i).find(pad => !expected(run).pads.includes(pad))!

test('a song has four growing verses that build on the same tune', () => {
  const random = seeded(2)
  const run = startRun(random)
  let tune = ''
  for (let verse = 0; verse < VERSES; verse++) {
    assert.equal(run.phrase.length, lengthOf(1, verse))
    assert.ok(JSON.stringify(run.phrase).startsWith(tune))
    tune = JSON.stringify(run.phrase).slice(0, -1)
    assert.equal(echo(run), verse === VERSES - 1 ? 'song' : 'verse')
    advance(run, random)
  }
  assert.deepEqual([run.song, run.verse, run.phrase.length], [2, 0, lengthOf(2, 0)])
})

test('a wrong singer costs a life and the verse starts again', () => {
  const run = startRun(seeded(1))
  tap(run, expected(run).pads[0], false)
  assert.equal(run.step, 1)
  assert.equal(tap(run, wrong(run), false).event, 'miss')
  assert.deepEqual([run.lives, run.step, run.over], [LIVES - 1, 0, false])
  run.lives = 1
  tap(run, wrong(run), false)
  assert.ok(run.over)
  assert.equal(tap(run, 0, false).event, 'ignore')
})

test('finishing a song pays a bonus and gives back a life', () => {
  const run = startRun(seeded(3))
  while (run.verse < VERSES - 1) { echo(run); advance(run, seeded(1)) }
  run.lives = 1
  const before = run.score
  const points = versePoints(run)
  assert.equal(echo(run), 'song')
  assert.equal(run.score, before + points + SONG_BONUS)
  advance(run, seeded(1))
  assert.equal(run.lives, 2)
})

test('duets need both singers in either order', () => {
  const run = until(2)
  assert.equal(twistOf(2), 'duet')
  run.phrase = [{ pads: [1, 3], beats: 1 }, { pads: [0], beats: 1 }]
  assert.equal(tap(run, 3, false).event, 'half')
  assert.equal(tap(run, 3, false).event, 'ignore')
  assert.equal(tap(run, 1, false).event, 'note')
  assert.equal(run.step, 1)
  assert.ok(hasDuets(12))
})

test('backward songs run from the last note, and swaps always move someone', () => {
  const run = until(4)
  assert.equal(twistOf(4), 'backward')
  run.phrase = [{ pads: [0], beats: 0.5 }, { pads: [1], beats: 1 }, { pads: [2], beats: 1 }]
  assert.deepEqual(expected(run).pads, [2])
  tap(run, 2, false)
  assert.deepEqual([expected(run).pads[0], gapBefore(run)], [1, 1])
  tap(run, 1, false)
  assert.equal(gapBefore(run), 0.5)
  for (let seed = 0; seed < 40; seed++) {
    const before = [...run.seats]
    swapSeats(run, seeded(seed))
    assert.notDeepEqual(run.seats, before)
    assert.deepEqual([...run.seats].sort(), [...before].sort())
  }
})

test('taps in time add points and a groove doubles them, but slow play is never punished', () => {
  const slow = startRun(seeded(5))
  const quick = startRun(seeded(5))
  echo(slow)
  echo(quick, true)
  assert.equal(quick.score - slow.score, 5 * (slow.phrase.length - 1))
  assert.equal(slow.lives, LIVES)
  quick.groove = GROOVE
  advance(quick, seeded(1))
  tap(quick, expected(quick).pads[0], true)
  assert.equal(tap(quick, expected(quick).pads[0], true).gained, 10)
})

test('better memories go further, and every run ends', () => {
  const play = (seed: number, span: number) => {
    const random = seeded(seed)
    const run = startRun(random)
    for (let turn = 0; !run.over && turn < 5000; turn++) {
      // Longer phrases and stranger songs are easier to forget.
      const load = run.phrase.reduce((sum, note) => sum + note.pads.length, 0) * (twistOf(run.song) === 'plain' ? 1 : 1.15)
      const slipUp = 1 / (1 + Math.exp((span - load) * 0.9)) / run.phrase.length
      const note = expected(run)
      const { event } = random() < slipUp ? tap(run, wrong(run), false) : tap(run, note.pads.find(pad => !run.held.includes(pad))!, random() < 0.5)
      if (event === 'verse' || event === 'song') advance(run, random)
    }
    return run
  }
  const runs = (span: number) => Array.from({ length: 21 }, (_, i) => play(i + 1, span)).sort((a, b) => a.score - b.score)
  const tell = (run: Run) => `song ${run.song} for ${run.score}`
  const [casual, good, great] = [6, 8, 11].map(runs)
  console.log(`Echo Chime: casual ${tell(casual[10])}, good ${tell(good[10])}, great ${tell(great[10])}, best ${tell(great[20])}`)
  assert.ok([...casual, ...good, ...great].every(run => run.over))
  assert.ok(good[10].score > casual[10].score && great[10].score > good[10].score)
  assert.ok(beatOf(8) < beatOf(1))
})

test('saves come back at the start of the verse, and old ones keep only the best score', () => {
  store.clear()
  assert.deepEqual(loadEcho(), { best: 0, song: 0, saved: null })
  const run = until(3)
  tap(run, expected(run).pads[0], false)
  saveEcho(run)
  assert.deepEqual(loadEcho().saved, { ...run, step: 0, held: [] })
  assert.equal(loadEcho().song, 3)
  store.set('fag.echo', JSON.stringify({ best: 900, round: 9, saved: { sequence: [0, 1], step: 0, lives: 2, score: 60, round: 2, replay: true, over: false } }))
  assert.deepEqual(loadEcho(), { best: 900, song: 0, saved: null })
  saveEcho({ ...run, over: true, lives: 0, score: 1200 })
  assert.deepEqual([loadEcho().best, loadEcho().saved], [1200, null])
})
