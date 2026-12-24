import assert from 'node:assert/strict'
import test from 'node:test'
import { blackjack, double, handValue, hit, stand, startRun as startBlack } from '../src/blackjack/game.ts'
import { draw as drawGolf, play as playGolf, startRun as startGolf } from '../src/golf/game.ts'
import { covers, draw as drawPeak, free, play as playPeak, startRun as startPeak } from '../src/peaks/game.ts'
import { canFound, canStack, drawStock, move, startRun as startSolitaire, toFoundation } from '../src/solitaire/game.ts'
import type { Card } from '../src/cards/deck.ts'

let seed = 3
const random = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646
const card = (rank: number, suit: Card['suit'] = 'spades', up = true): Card => ({ id: rank, suit, rank, up })

test('solitaire deals seven piles and only the top card of each starts face up', () => {
  const run = startSolitaire(1, random)
  assert.deepEqual(run.tableau.map(pile => pile.length), [1, 2, 3, 4, 5, 6, 7])
  assert.equal(run.stock.length, 24)
  assert.ok(run.tableau.every(pile => pile.every((card, i) => card.up === (i === pile.length - 1))))
})

test('solitaire stacks down in alternating colors and foundations climb by suit', () => {
  assert.ok(canStack(card(12, 'hearts'), card(13, 'spades')))
  assert.ok(!canStack(card(12, 'spades'), card(13, 'clubs')))
  assert.ok(canStack(card(13, 'hearts'), undefined))
  assert.ok(canFound(card(1, 'clubs'), []))
  assert.ok(canFound(card(2, 'clubs'), [card(1, 'clubs')]))
  assert.ok(!canFound(card(2, 'hearts'), [card(1, 'clubs')]))
})

test('drawing the stock moves cards to the waste and recycles when empty', () => {
  const run = startSolitaire(1, random)
  drawStock(run)
  assert.equal(run.waste.length, 1)
  assert.equal(run.stock.length, 23)
  run.stock = []
  drawStock(run)
  assert.equal(run.waste.length, 0)
  assert.equal(run.stock.length, 1)
})

test('an ace can move from the waste to a foundation', () => {
  const run = startSolitaire(1, random)
  run.waste = [card(1, 'hearts')]
  assert.ok(toFoundation(run, { zone: 'waste' }))
  assert.equal(run.foundations.flat().length, 1)
})

test('a tableau card can move onto the opposite color one rank higher', () => {
  const run = startSolitaire(1, random)
  run.tableau[0] = [card(6, 'hearts')]
  run.tableau[1] = [card(7, 'spades')]
  assert.ok(move(run, { zone: 'tableau', pile: 0, index: 0 }, { zone: 'tableau', pile: 1, index: 0 }))
  assert.equal(run.tableau[1]!.length, 2)
})

test('tripeaks deals three peaks and only the bottom row starts free', () => {
  const run = startPeak(random)
  assert.equal(run.tableau.length, 28)
  assert.equal(run.stock.length, 23)
  assert.deepEqual(covers(0), [3, 4])
  assert.deepEqual(covers(12), [21, 22])
  assert.ok(free(run, 18))
  assert.ok(!free(run, 0))
})

test('tripeaks plays a free card one rank away and wraps from king to ace', () => {
  const run = startPeak(random)
  run.waste = [card(1, 'hearts')]
  run.tableau[18] = card(13, 'spades')
  assert.ok(playPeak(run, 18))
  assert.equal(run.waste.at(-1)!.rank, 13)
  run.tableau[19] = card(5, 'clubs')
  assert.ok(!playPeak(run, 19))
  assert.ok(drawPeak(run))
})

test('card golf deals seven columns and plays one rank away without wrapping', () => {
  const run = startGolf(random)
  assert.equal(run.columns.length, 7)
  assert.ok(run.columns.every(column => column.length === 5))
  assert.equal(run.stock.length, 16)
  run.waste = [card(7)]
  run.columns[0] = [card(8, 'hearts')]
  assert.ok(playGolf(run, 0))
  run.columns[1] = [card(1, 'clubs')]
  run.waste = [card(13)]
  assert.ok(!playGolf(run, 1))
  assert.ok(drawGolf(run))
})

test('blackjack counts aces as 11 or 1 and pays a natural 3 to 2', () => {
  assert.deepEqual(handValue([card(1), card(13)]), { total: 21, soft: true })
  assert.deepEqual(handValue([card(1), card(1), card(9)]), { total: 21, soft: true })
  assert.equal(blackjack([card(1), card(12)]), true)
  const run = startBlack(random, 100)
  assert.equal(run.player.length, 2)
  if (!run.done) {
    hit(run, random)
    if (!run.done) stand(run, random)
  }
  assert.ok(run.done)
  assert.ok(['win', 'lose', 'push', 'blackjack'].includes(run.result))
})

test('doubling takes one card and settles the hand', () => {
  const run = startBlack(() => 0.2, 100)
  if (run.done) return
  const before = run.player.length
  assert.ok(double(run, () => 0.2))
  assert.equal(run.player.length, before + 1)
  assert.ok(run.done)
})
