import assert from 'node:assert/strict'
import test from 'node:test'
import {
  advise, blackjack, canDouble, canSplit, canSurrender, deal, double, handValue, hit, insure, rebet, setBet, split, stand, startRun as startBlack, surrender,
} from '../src/blackjack/game.ts'
import { draw as drawGolf, HOLES, nextHole, PAR, play as playGolf, startRun as startGolf, total } from '../src/golf/game.ts'
import {
  covers, draw as drawPeak, free, nextRound, play as playPeak, PLACES, playable, ROUNDS, startRun as startPeak, useWild,
} from '../src/peaks/game.ts'
import { canFound, canStack, drawStock, hint, move, startRun as startSolitaire, toFoundation } from '../src/solitaire/game.ts'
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

/** A run whose shoe deals the given ranks in order: player, dealer up, player, dealer hole, then hits. */
function rigged(ranks: number[], chips = 100) {
  const run = startBlack(random, chips)
  run.shoe = [...ranks].reverse().map((rank, i) => ({ ...card(rank, 'spades', false), id: 1000 + i }))
  // Pad the bottom so the shoe never runs short or hits the cut card.
  run.shoe.unshift(...Array.from({ length: 100 }, (_, i) => ({ ...card(2), id: 2000 + i })))
  return run
}

test('blackjack counts aces as 11 or 1', () => {
  assert.deepEqual(handValue([card(1), card(13)]), { total: 21, soft: true })
  assert.deepEqual(handValue([card(1), card(1), card(9)]), { total: 21, soft: true })
  assert.deepEqual(handValue([card(1), card(9), card(5)]), { total: 15, soft: false })
  assert.equal(blackjack([card(1), card(12)]), true)
})

test('a natural pays 3 to 2 and a played hand settles', () => {
  const run = rigged([1, 9, 13, 8])
  assert.ok(deal(run))
  assert.equal(run.phase, 'bet')
  assert.equal(run.hands[0]!.result, 'blackjack')
  assert.equal(run.chips, 115)

  const played = startBlack(random, 100)
  assert.ok(deal(played, random))
  while (played.phase === 'insurance') insure(played, false, random)
  if (played.phase === 'play') stand(played, random)
  assert.equal(played.phase, 'bet')
  assert.ok(played.hands[0]!.result)
})

test('the dealer peeks for blackjack under a ten and stands on soft 17', () => {
  const peeked = rigged([9, 10, 8, 1])
  deal(peeked)
  assert.equal(peeked.phase, 'bet')
  assert.equal(peeked.hands[0]!.result, 'lose')
  assert.equal(peeked.chips, 90)

  const soft = rigged([10, 6, 8, 1])
  deal(soft)
  stand(soft)
  assert.equal(soft.dealer.length, 2)
  assert.equal(soft.hands[0]!.result, 'win')
})

test('insurance pays 2 to 1 when the dealer has blackjack', () => {
  const run = rigged([10, 1, 9, 13])
  deal(run)
  assert.equal(run.phase, 'insurance')
  assert.ok(insure(run, true))
  assert.equal(run.hands[0]!.result, 'lose')
  assert.equal(run.chips, 100)
})

test('doubling doubles the bet, takes one card and ends the hand', () => {
  const run = rigged([6, 9, 5, 7, 10, 10])
  deal(run)
  assert.ok(canDouble(run))
  assert.ok(double(run))
  assert.equal(run.hands[0]!.cards.length, 3)
  assert.equal(run.hands[0]!.bet, 20)
  assert.equal(run.hands[0]!.result, 'win')
  assert.equal(run.chips, 120)
})

test('a short stack can double for less', () => {
  const run = rigged([1, 6, 7, 10, 3, 10], 30)
  setBet(run, 25)
  deal(run)
  assert.equal(run.chips, 0)
  assert.equal(canDouble(run), false)

  const short = rigged([1, 6, 7, 10, 3, 10], 30)
  setBet(short, 15)
  deal(short)
  assert.equal(short.chips, 5)
  assert.ok(double(short))
  assert.equal(short.hands[0]!.bet, 30)
  assert.equal(short.hands[0]!.result, 'win')
  assert.equal(short.chips, 60)
})

test('splitting a pair plays two hands, each with its own bet', () => {
  const run = rigged([8, 10, 8, 7, 3, 13])
  deal(run)
  assert.ok(canSplit(run))
  assert.ok(split(run))
  assert.equal(run.hands.length, 2)
  assert.deepEqual(run.hands[0]!.cards.map(c => c.rank), [8, 3])
  assert.ok(canDouble(run))
  stand(run)
  assert.equal(run.active, 1)
  assert.deepEqual(run.hands[1]!.cards.map(c => c.rank), [8, 13])
  stand(run)
  assert.equal(run.phase, 'bet')
  assert.equal(run.hands[0]!.result, 'lose')
  assert.equal(run.hands[1]!.result, 'win')
  assert.equal(run.chips, 100)
})

test('split aces take one card each and 21 is not a natural', () => {
  const run = rigged([1, 9, 1, 8, 13, 13])
  deal(run)
  assert.ok(split(run))
  assert.equal(run.phase, 'bet')
  assert.ok(run.hands.every(hand => hand.cards.length === 2))
  assert.ok(run.hands.every(hand => hand.result === 'win'))
  assert.equal(run.chips, 120)
})

test('surrender gives back half the bet on the first two cards only', () => {
  const run = rigged([10, 10, 6, 9])
  deal(run)
  assert.ok(canSurrender(run))
  assert.ok(surrender(run))
  assert.equal(run.hands[0]!.result, 'surrender')
  assert.equal(run.chips, 95)

  const late = rigged([5, 10, 4, 7, 2])
  deal(late)
  hit(late)
  assert.equal(canSurrender(late), false)
})

test('bets carry over and the run ends below the table minimum', () => {
  const run = rigged([10, 10, 6, 9], 10)
  setBet(run, 0)
  assert.equal(deal(run), false)
  setBet(run, 25)
  assert.equal(run.bet, 10)
  deal(run)
  stand(run)
  assert.equal(run.chips, 0)
  assert.ok(run.over)
})

/** An empty Solitaire table to lay cards out on. */
function bare() {
  const run = startSolitaire(1, random)
  run.stock = []
  run.tableau = run.tableau.map(() => [])
  return run
}

test('solitaire hints the best move and knows when nothing is left', () => {
  const run = bare()
  run.tableau[0] = [card(9, 'clubs', false), card(6, 'hearts')]
  run.tableau[1] = [card(7, 'spades')]
  assert.deepEqual(hint(run), { from: { zone: 'tableau', pile: 0, index: 1 }, to: { zone: 'tableau', pile: 1, index: 0 } })

  run.tableau[1] = [card(9, 'spades')]
  assert.equal(hint(run), null)
  run.stock = [card(8, 'hearts', false)]
  assert.deepEqual(hint(run), { draw: true })
  run.stock = [card(4, 'hearts', false)]
  assert.equal(hint(run), null)
})

test('solitaire does not count shuffling a king between empty piles as a move', () => {
  const run = bare()
  run.tableau[0] = [card(13, 'hearts')]
  assert.equal(hint(run), null)
})

test('taking a card back off a suit pile returns its points', () => {
  const run = bare()
  run.waste = [card(1, 'hearts')]
  run.tableau[0] = [card(2, 'spades')]
  assert.ok(toFoundation(run, { zone: 'waste' }))
  assert.equal(run.score, 10)
  assert.ok(move(run, { zone: 'foundation', pile: 0 }, { zone: 'tableau', pile: 0, index: 0 }))
  assert.equal(run.score, 0)
})

test('a quick solitaire win earns a time bonus', () => {
  const run = bare()
  run.foundations = run.foundations.map((_, s) => Array.from({ length: s ? 13 : 12 }, (_, i) => card(i + 1, (['spades', 'hearts', 'diamonds', 'clubs'] as const)[s])))
  run.tableau[0] = [card(13, 'spades')]
  run.time = 100
  assert.ok(toFoundation(run, { zone: 'tableau', pile: 0, index: 0 }))
  assert.ok(run.won)
  assert.equal(run.score, 10 + 200 + 200)
})

test('tripeaks places every card and keeps each row apart', () => {
  assert.equal(PLACES.length, 28)
  for (let row = 0; row < 4; row++) {
    const across = PLACES.filter(place => place[1] === row).map(place => place[0])
    assert.ok(across.every((x, i) => !i || x - across[i - 1]! >= 1), `row ${row}`)
  }
})

test('a wild card takes anything and anything goes on it', () => {
  const run = startPeak(random)
  run.waste = [card(5)]
  run.tableau[18] = card(9)
  assert.ok(!playPeak(run, 18))
  assert.ok(useWild(run))
  assert.equal(run.wilds, 0)
  assert.ok(!useWild(run))
  assert.ok(playable(run).includes(18))
  assert.ok(playPeak(run, 18))
})

test('seven in a row earns a wild card', () => {
  const run = startPeak(random)
  run.waste = [card(1)]
  run.wilds = 0
  for (let i = 0; i < 7; i++) {
    run.tableau[18 + i] = { ...card(i % 2 ? 1 : 2), id: 500 + i }
    assert.ok(playPeak(run, 18 + i))
  }
  assert.equal(run.wilds, 1)
  assert.equal(run.streak, 7)
})

test('tripeaks runs three rounds with one running score', () => {
  const run = startPeak(random)
  for (let round = 1; round <= ROUNDS; round++) {
    assert.equal(run.round, round)
    run.tableau = run.tableau.map((_, i) => i === 27 ? card(3) : null)
    run.waste = [card(2)]
    assert.ok(playPeak(run, 27))
    assert.equal(run.done, 'cleared')
    assert.ok(!drawPeak(run))
    assert.equal(nextRound(run, random), round < ROUNDS)
  }
  assert.ok(run.over && run.won)
  assert.ok(run.score > 600)
})

test('a tripeaks round ends when the deck and wilds are gone and nothing fits', () => {
  const run = startPeak(random)
  run.wilds = 0
  run.stock = [card(9)]
  run.tableau = run.tableau.map((_, i) => i === 27 ? card(4) : null)
  assert.ok(drawPeak(run))
  assert.equal(run.done, 'stuck')
  assert.ok(!run.over)
  assert.ok(nextRound(run, random))
  assert.equal(run.wilds, 1)
})

test('golf keeps a scorecard over nine holes', () => {
  const run = startGolf(random)
  for (let hole = 1; hole <= HOLES; hole++) {
    assert.equal(run.hole, hole)
    run.columns = run.columns.map((_, i) => i ? [] : [card(8)])
    run.waste = [card(7)]
    run.stock = [card(2), card(3)]
    assert.ok(playGolf(run, 0))
    assert.ok(run.done)
    assert.equal(nextHole(run, random), hole < HOLES)
  }
  assert.ok(run.over && run.won)
  assert.equal(run.strokes.length, HOLES)
  assert.equal(total(run), -2 * HOLES)
})

test('a golf hole with no moves counts the cards left as strokes', () => {
  const run = startGolf(random)
  run.columns = run.columns.map((_, i) => i < PAR + 1 ? [card(2)] : [])
  run.waste = [card(7)]
  run.stock = [card(9)]
  assert.ok(drawGolf(run))
  assert.deepEqual(run.strokes, [PAR + 1])
  assert.ok(run.done && !run.over)
})

test('blackjack strategy follows the book', () => {
  const advice = (ranks: number[]) => {
    const run = rigged(ranks)
    deal(run)
    return advise(run)
  }
  // Player, dealer up, player, dealer hole.
  assert.equal(advice([10, 10, 6, 8]), 'surrender')
  assert.equal(advice([8, 10, 8, 8]), 'split')
  assert.equal(advice([5, 6, 6, 9]), 'double')
  assert.equal(advice([1, 6, 7, 9]), 'double')
  assert.equal(advice([1, 8, 7, 9]), 'stand')
  assert.equal(advice([10, 7, 2, 9]), 'hit')
  assert.equal(advice([10, 4, 2, 9]), 'stand')
  assert.equal(advice([10, 9, 10, 8]), 'stand')
})

test('half chips round the player’s way, and rebet repeats the last wager', () => {
  const natural = rigged([1, 9, 13, 8])
  setBet(natural, 5)
  deal(natural)
  assert.equal(natural.chips, 100 + 23)

  const folded = rigged([10, 10, 6, 9])
  setBet(folded, 5)
  deal(folded)
  surrender(folded)
  assert.equal(folded.chips, 100 - 7)
  setBet(folded, 0)
  rebet(folded)
  assert.equal(folded.bet, 15)
})
