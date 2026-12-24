import assert from 'node:assert/strict'
import test from 'node:test'
import type { Card, Suit } from '../src/cards/deck.ts'
import * as fc from '../src/freecell/game.ts'
import { loadFreecell, saveFreecell } from '../src/freecell/storage.ts'
import * as vp from '../src/poker/game.ts'
import * as spider from '../src/spider/game.ts'
import { loadSpider, saveSpider } from '../src/spider/storage.ts'
import { seeded } from '../src/slot.ts'

const storage = new Map<string, string>()
Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
  getItem: (key: string) => storage.get(key) ?? null,
  setItem: (key: string, value: string) => storage.set(key, value),
} })

const SUIT: Record<string, Suit> = { s: 'spades', h: 'hearts', d: 'diamonds', c: 'clubs' }
let id = 1000
/** "Ah", "10s", "Kd": rank then suit. */
const card = (name: string): Card => {
  const rank = name.slice(0, -1)
  return { id: id++, suit: SUIT[name.slice(-1)]!, rank: { A: 1, J: 11, Q: 12, K: 13 }[rank] ?? Number(rank), up: true }
}
/** A poker hand with real card ids, so the rest of the deck is what is left. */
const hand = (names: string) => names.split(' ').map(name => {
  const made = card(name)
  return { ...made, id: ['spades', 'hearts', 'diamonds', 'clubs'].indexOf(made.suit) * 13 + made.rank - 1 }
})
const cards = (names: string) => names ? names.split(' ').map(card) : []

test('spider deals 104 cards with one face up on each column', () => {
  for (const suits of [1, 2, 4] as const) {
    const run = spider.startRun(suits, seeded(suits))
    assert.equal(run.stock.length, 50)
    assert.deepEqual(run.tableau.map(pile => pile.length), [6, 6, 6, 6, 5, 5, 5, 5, 5, 5])
    assert.ok(run.tableau.every(pile => pile.filter(c => c.up).length === 1))
    assert.equal(new Set([...run.stock, ...run.tableau.flat()].map(c => c.suit)).size, suits)
  }
})

test('spider moves one-suit runs, turns cards and takes finished suits away', () => {
  const run = spider.startRun(2, seeded(1))
  run.tableau = [cards('Ks Qs Js 10s 9s 8s 7s 6s 5s 4s 3s 2s'), [{ ...card('5h'), up: false }, card('As')], cards('8h 7s'), ...Array.from({ length: 7 }, () => cards('Kh'))]
  assert.equal(spider.movable(run.tableau[2]!, 0), false)
  assert.equal(spider.move(run, { from: 2, index: 0, to: 0 }), false)
  assert.ok(spider.move(run, { from: 1, index: 1, to: 0 }))
  assert.equal(run.tableau[0]!.length, 0)
  assert.deepEqual(run.done, ['spades'])
  assert.ok(run.tableau[1]![0]!.up)
  assert.equal(run.score, spider.FACTOR[2] * 105)
})

test('spider will not deal onto an empty column', () => {
  const run = spider.startRun(1, seeded(2))
  run.tableau[3] = []
  assert.equal(spider.dealRow(run), false)
  run.tableau[3] = cards('Ks')
  assert.ok(spider.dealRow(run))
  assert.equal(run.stock.length, 40)
})

test('following spider hints never gets stuck in a loop', () => {
  let finished = 0
  for (let seed = 1; seed <= 30; seed++) {
    const run = spider.startRun(1, seeded(seed))
    let steps = 0
    for (; steps < 1000 && !run.over; steps++) {
      const next = spider.hint(run)
      if (!next) break
      assert.ok(next === 'deal' ? spider.dealRow(run) : spider.move(run, next))
      assert.equal(run.stock.length + run.done.length * 13 + run.tableau.flat().length, 104)
    }
    assert.ok(steps < 1000, `seed ${seed} goes round in circles`)
    if (run.won) finished++
  }
  console.log(`Spider, one suit: hints alone won ${finished} of 30 deals`)
})

test('freecell moves as many cards as the empty cells allow', () => {
  const run = fc.startRun(seeded(1))
  run.tableau = [cards('9s 8h 7s 6h'), cards('10d'), cards('Ks'), cards('Kh'), cards('Kd'), cards('Kc'), cards('Qs'), cards('Qh')]
  const from = { zone: 'tableau', pile: 0, index: 0 } as const
  const to = { zone: 'tableau', pile: 1, index: 1 } as const
  assert.equal(fc.capacity(run, false), 5)
  run.cells = [card('2c'), card('3c'), null, null]
  assert.equal(fc.move(run, from, to), false)
  run.cells = [card('2c'), null, null, null]
  assert.ok(fc.move(run, from, to))
  assert.equal(run.tableau[1]!.length, 5)
})

test('freecell only sends home cards that cannot be wanted again', () => {
  const run = fc.startRun(seeded(1))
  run.tableau = [cards('3h'), cards('2c'), [], [], [], [], [], []]
  run.foundations = [[], cards('Ah 2h'), [], cards('Ac')]
  assert.equal(fc.autoHome(run)?.rank, 2)
  // The three of hearts waits until both black twos are home.
  assert.equal(fc.autoHome(run), null)
})

test('the freecell solver wins deals, move by legal move', () => {
  let wins = 0
  const deals = 20
  const started = performance.now()
  for (let seed = 1; seed <= deals; seed++) {
    const run = fc.startRun(seeded(seed))
    const { path, solved } = fc.solve(run)
    if (!solved) continue
    for (const step of path) {
      assert.ok(fc.move(run, step.from, step.to), `seed ${seed}`)
      while (fc.autoHome(run)) { /* as in play */ }
    }
    assert.ok(run.won, `seed ${seed}`)
    wins++
  }
  console.log(`FreeCell solver: ${wins} of ${deals} deals, ${Math.round((performance.now() - started) / deals)} ms each`)
  assert.ok(wins >= deals * 0.7)
})

test('poker hands are named and paid by the full-pay table', () => {
  const made = (names: string) => vp.evaluate(...hand(names) as [Card, Card, Card, Card, Card])
  assert.deepEqual(['10s Js Qs Ks As', '5h 6h 7h 8h 9h', '9s 9h 9d 9c 2s', 'Ks Kh Kd 4c 4s', '2d 7d 9d Jd Kd', '10s Jh Qs Ks As',
    'As 2h 3s 4s 5s', 'Qs Qh Qd 4c 9s', '8s 8h 3d 3c As', 'As Ah 3d 7c 9s', '10s 10h 3d 7c 9s', 'Qs Kh As 2c 3s'].map(made),
  [0, 1, 2, 3, 4, 5, 5, 6, 7, 8, -1, -1])
  assert.equal(vp.payout(0, 5), 4000)
  assert.equal(vp.payout(0, 4), 1000)
  assert.equal(vp.payout(3, 5), 45)
  assert.equal(vp.payout(-1, 5), 0)
})

test('a hand costs its bet, keeps held cards and ends the run when broke', () => {
  const run = vp.startRun()
  assert.ok(vp.deal(run, seeded(4)))
  assert.equal(run.credits, vp.START - 5)
  const kept = run.hand[2]!.id
  run.held = [false, false, true, false, false]
  assert.ok(vp.draw(run))
  assert.equal(run.hand[2]!.id, kept)
  assert.equal(new Set(run.hand.map(c => c.id)).size, 5)
  assert.equal(run.credits, vp.START - 5 + run.win)
  assert.ok(run.score >= vp.START)
  Object.assign(run, { credits: 1, bet: 1, phase: 'bet' })
  for (let i = 0; i < 40 && !run.over; i++) {
    vp.deal(run, seeded(i + 9))
    run.held = [false, false, false, false, false]
    vp.draw(run)
  }
  assert.equal(run.over, run.credits === 0)
})

test('the poker hint follows best strategy', () => {
  const held = (names: string) => vp.bestHold(hand(names)).map((keep, i) => keep ? names.split(' ')[i] : '').filter(Boolean).join(' ')
  assert.equal(held('10h Jh Qh Kh 4h'), '10h Jh Qh Kh')
  assert.equal(held('Js Jd 4s 7s 9s'), 'Js Jd')
  assert.equal(held('5h 5d 9s 10c Jh'), '5h 5d')
  assert.equal(held('2s 7s 9s Js 5d'), '2s 7s 9s Js')
  assert.equal(held('8s 8h 8d 3c 3s'), '8s 8h 8d 3c 3s')
  assert.equal(held('2s 4h 6d 8c Ks'), 'Ks')
})

test('saved tables come back, and damaged ones are dropped', () => {
  storage.clear()
  const web = spider.startRun(2, seeded(3))
  saveSpider(web)
  assert.equal(loadSpider().saved, null)
  assert.equal(loadSpider().suits, 2)
  web.moves = 1
  saveSpider(web)
  assert.deepEqual(loadSpider().saved, web)
  web.stock.pop()
  saveSpider(web)
  assert.equal(loadSpider().saved, null)

  const free = fc.startRun(seeded(3))
  free.moves = 2
  saveFreecell(free)
  assert.deepEqual(loadFreecell().saved, free)
  saveFreecell({ ...free, over: true, won: true, score: 900 })
  saveFreecell({ ...free, over: true, won: true, score: 900 })
  assert.deepEqual(loadFreecell(), { best: 900, wins: 1, saved: null })
})
