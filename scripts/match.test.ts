import assert from 'node:assert/strict'
import test from 'node:test'
import { advance, cleared, deal, flip, hide, layout, startRun, traitsAt, type Run } from '../src/match/game.ts'
import { loadMatch, saveMatch } from '../src/match/storage.ts'
import { seeded } from '../src/slot.ts'

test('a wild pair lights another pair and a missed swap lantern moves', () => {
  const run = deal(4, 0, seeded(3))
  const spots = (trait: string) => run.cards.flatMap((card, at) => card.trait === trait ? [at] : [])
  const [a, b] = spots('wild')
  const wild = flip(flip(run, a).run, b, () => 0)
  assert.equal(wild.bonus?.length, 2)
  assert.equal(wild.run.cards.filter(card => card.matched).length, 4)
  const swap = spots('swap')[0]
  const other = run.cards.findIndex(card => !card.trait)
  const missed = flip(flip(run, swap).run, other)
  assert.equal(missed.trait, 'swap')
  assert.notDeepEqual(hide(missed.run, () => 0.5).cards, run.cards)
  assert.equal(traitsAt(1).length, 0)
})

test('a better memory reaches later rounds, and every run ends', () => {
  const play = (seed: number, seen: number, span: number) => {
    const random = seeded(seed)
    let run: Run = startRun(random)
    while (!run.over && run.round < 60) {
      let memory: number[] = run.cards.map((_, at) => at).filter(() => random() < seen)
      const note = (at: number) => { memory = [...memory.filter(item => item !== at), at].slice(-span) }
      while (!run.over && !cleared(run)) {
        const dark = run.cards.flatMap((card, at) => card.matched ? [] : [at])
        const known = memory.filter(at => dark.includes(at))
        const pair = known.find(at => known.some(mate => mate !== at && run.cards[mate].face === run.cards[at].face))
        const fresh = dark.filter(at => !known.includes(at))
        const first = pair ?? (fresh.length ? fresh : dark)[Math.floor(random() * (fresh.length || dark.length))]
        run = flip(run, first, random).run
        const rest = dark.filter(at => at !== first)
        const mate = known.find(at => at !== first && run.cards[at].face === run.cards[first].face)
        const second = mate ?? (rest.filter(at => !known.includes(at)).length ? rest.filter(at => !known.includes(at)) : rest)[0]
        const result = flip(run, second, random)
        note(first)
        note(second)
        if (result.trait === 'swap' && result.event === 'miss') memory = memory.filter(at => run.cards[at].trait !== 'swap')
        run = result.run.over ? result.run : hide(result.run, random)
      }
      if (!run.over) run = advance(run, random)
    }
    return run
  }
  const runs = (seen: number, span: number) => Array.from({ length: 31 }, (_, i) => play(i + 1, seen, span)).sort((a, b) => a.score - b.score)
  const casual = runs(0.25, 5)
  const sharp = runs(0.45, 9)
  const tell = (run: Run) => `round ${run.round} for ${run.score}`
  console.log(`Lantern Match: casual ${tell(casual[15])}, sharp ${tell(sharp[15])}, best ${tell(sharp[30])}`)
  assert.ok(sharp[15].round > casual[15].round)
  assert.ok(sharp.every(run => run.over))
})

const seq = (values: number[]) => {
  let i = 0
  return () => values[i++ % values.length]
}

test('each round deals matching pairs and a miss can end the run', () => {
  const first = startRun(seq([0.1, 0.4, 0.8, 0.2]))
  assert.equal(first.cards.length, 12)
  assert.equal(first.budget, layout(1).budget)
  const faces = first.cards.map(card => card.face).sort((a, b) => a - b)
  assert.deepEqual(faces, [0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5])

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
  for (let face = 0; face < 6; face++) {
    const spots = run.cards.flatMap((card, index) => card.face === face ? [index] : [])
    run = flip(flip(run, spots[0]).run, spots[1]).run
  }
  assert.equal(run.cards.every(card => card.matched), true)
  assert.ok(run.score >= 600)
  const next = advance(run)
  assert.equal(next.round, 2)
  assert.equal(next.cards.length, 16)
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
  const cards = Array.from({ length: 24 }, (_, i) => ({ face: i % 12, matched: false }))
  localStorage.setItem('fag.match', JSON.stringify({ best: 40, round: 3, saved: { cards, cols: 4, rows: 6, round: 3, score: 40, moves: 9, budget: 64, open: [], combo: 0, over: false } }))
  assert.equal(loadMatch().saved?.budget, 64)
  saveMatch(null)
  assert.equal(loadMatch().best, 40)
  assert.equal(loadMatch().saved, null)
})
