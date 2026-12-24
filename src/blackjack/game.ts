import { random as roll } from '../slot.ts'
import { freshDeck, shuffle, type Card } from '../cards/deck.ts'

export const DECKS = 6
export const MIN_BET = 5
export const MAX_HANDS = 4
/** Reshuffle once the shoe is down to its last quarter, like a cut card. */
const CUT = Math.floor(DECKS * 52 * 0.25)

export type Result = '' | 'blackjack' | 'win' | 'push' | 'lose' | 'bust' | 'surrender'
export type Phase = 'bet' | 'insurance' | 'play'

export interface Hand {
  cards: Card[]
  bet: number
  doubled: boolean
  split: boolean
  done: boolean
  result: Result
}

export interface Run {
  shoe: Card[]
  hands: Hand[]
  active: number
  dealer: Card[]
  chips: number
  /** The wager for the next deal. It carries over between rounds. */
  bet: number
  /** The wager of the last deal, for betting the same again. */
  last?: number
  insurance: number
  phase: Phase
  /** Chips won or lost on the last finished round. */
  net: number
  /** Chips held before the current round's bets came off the stack. */
  start: number
  score: number
  over: boolean
}

export function handValue(cards: Card[]): { total: number; soft: boolean } {
  let total = 0
  let aces = 0
  for (const card of cards) {
    if (card.rank === 1) {
      aces++
      total += 11
    } else total += Math.min(10, card.rank)
  }
  while (total > 21 && aces) {
    total -= 10
    aces--
  }
  return { total, soft: aces > 0 && total <= 21 }
}

export const blackjack = (cards: Card[]) => cards.length === 2 && handValue(cards).total === 21
const value = (card: Card) => Math.min(10, card.rank)
const natural = (hand: Hand) => !hand.split && blackjack(hand.cards)

export function newShoe(random: () => number = roll): Card[] {
  const cards = Array.from({ length: DECKS }, (_, d) => freshDeck().map(card => ({ ...card, id: d * 52 + card.id }))).flat()
  return shuffle(cards, random)
}

function draw(run: Run, random: () => number, up = true): Card {
  if (!run.shoe.length) run.shoe = newShoe(random)
  const card = run.shoe.pop()!
  card.up = up
  return card
}

const newHand = (cards: Card[], bet: number, split = false): Hand => ({ cards, bet, doubled: false, split, done: false, result: '' })

export function startRun(random: () => number = roll, chips = 100): Run {
  return {
    shoe: newShoe(random), hands: [], active: 0, dealer: [], chips, bet: 10, insurance: 0,
    phase: 'bet', net: 0, start: chips, score: chips, over: false,
  }
}

/** Put the last deal's wager back up. */
export function rebet(run: Run): void {
  if (run.phase === 'bet' && run.last) run.bet = Math.min(run.chips, run.last)
}

/** Add chips to the wager, or clear it with zero. */
export function setBet(run: Run, amount: number): void {
  if (run.phase !== 'bet') return
  run.bet = amount <= 0 ? 0 : Math.min(run.chips, run.bet + amount)
}

export function deal(run: Run, random: () => number = roll): boolean {
  if (run.phase !== 'bet' || run.over || run.bet < MIN_BET || run.bet > run.chips) return false
  if (run.shoe.length < CUT) run.shoe = newShoe(random)
  run.start = run.chips
  run.last = run.bet
  run.chips -= run.bet
  run.insurance = 0
  run.net = 0
  const first = draw(run, random)
  const up = draw(run, random)
  const second = draw(run, random)
  const hole = draw(run, random, false)
  run.hands = [newHand([first, second], run.bet)]
  run.dealer = [up, hole]
  run.active = 0
  if (up.rank === 1) run.phase = 'insurance'
  else peek(run, random)
  return true
}

export const insuranceCost = (run: Run) => Math.floor(run.hands[0]!.bet / 2)

export function insure(run: Run, take: boolean, random: () => number = roll): boolean {
  if (run.phase !== 'insurance') return false
  if (take) {
    const cost = insuranceCost(run)
    if (cost < 1 || cost > run.chips) return false
    run.insurance = cost
    run.chips -= cost
  }
  peek(run, random)
  return true
}

/** The dealer checks the hole card when showing an ace or a ten. */
function peek(run: Run, random: () => number): void {
  if (blackjack(run.dealer) || natural(run.hands[0]!)) {
    run.hands[0]!.done = true
    finish(run, random)
    return
  }
  run.phase = 'play'
}

export const current = (run: Run): Hand | undefined => run.phase === 'play' ? run.hands[run.active] : undefined

/** Chips a double would add. Short stacks may double for less. */
export function doubleCost(run: Run): number {
  const hand = current(run)
  if (!hand || hand.cards.length !== 2 || (hand.split && hand.cards[0]!.rank === 1)) return 0
  return Math.min(hand.bet, run.chips)
}

export const canDouble = (run: Run) => doubleCost(run) > 0

export function canSplit(run: Run): boolean {
  const hand = current(run)
  if (!hand || hand.cards.length !== 2 || run.hands.length >= MAX_HANDS || run.chips < hand.bet) return false
  if (hand.split && hand.cards[0]!.rank === 1) return false
  return value(hand.cards[0]!) === value(hand.cards[1]!)
}

export function canSurrender(run: Run): boolean {
  const hand = current(run)
  return !!hand && run.hands.length === 1 && hand.cards.length === 2 && !hand.split
}

/** Move to the next unfinished hand, or let the dealer play when all are done. */
function advance(run: Run, random: () => number): void {
  while (run.active < run.hands.length) {
    const hand = run.hands[run.active]!
    if (hand.cards.length === 1) {
      hand.cards.push(draw(run, random))
      if (hand.cards[0]!.rank === 1 || handValue(hand.cards).total === 21) hand.done = true
    }
    if (!hand.done) return
    run.active++
  }
  finish(run, random)
}

export function hit(run: Run, random: () => number = roll): boolean {
  const hand = current(run)
  if (!hand) return false
  hand.cards.push(draw(run, random))
  if (handValue(hand.cards).total >= 21) hand.done = true
  advance(run, random)
  return true
}

export function stand(run: Run, random: () => number = roll): boolean {
  const hand = current(run)
  if (!hand) return false
  hand.done = true
  advance(run, random)
  return true
}

export function double(run: Run, random: () => number = roll): boolean {
  if (!canDouble(run)) return false
  const hand = current(run)!
  const cost = doubleCost(run)
  run.chips -= cost
  hand.bet += cost
  hand.doubled = true
  hand.cards.push(draw(run, random))
  hand.done = true
  advance(run, random)
  return true
}

export function split(run: Run, random: () => number = roll): boolean {
  if (!canSplit(run)) return false
  const hand = current(run)!
  run.chips -= hand.bet
  const moved = hand.cards.pop()!
  hand.split = true
  run.hands.splice(run.active + 1, 0, newHand([moved], hand.bet, true))
  advance(run, random)
  return true
}

export function surrender(run: Run, random: () => number = roll): boolean {
  if (!canSurrender(run)) return false
  const hand = current(run)!
  hand.result = 'surrender'
  hand.done = true
  advance(run, random)
  return true
}

function finish(run: Run, random: () => number): void {
  run.dealer.forEach(card => { card.up = true })
  const dealerNatural = blackjack(run.dealer)
  const live = run.hands.some(hand => !hand.result && handValue(hand.cards).total <= 21 && !natural(hand))
  // Dealer stands on all 17s.
  if (live && !dealerNatural) while (handValue(run.dealer).total < 17) run.dealer.push(draw(run, random))
  const dealer = handValue(run.dealer).total
  if (run.insurance && dealerNatural) run.chips += run.insurance * 3
  for (const hand of run.hands) {
    const total = handValue(hand.cards).total
    if (hand.result === 'surrender') run.chips += Math.ceil(hand.bet / 2)
    else if (natural(hand)) {
      hand.result = dealerNatural ? 'push' : 'blackjack'
      run.chips += dealerNatural ? hand.bet : hand.bet + Math.ceil(hand.bet * 1.5)
    } else if (total > 21) hand.result = 'bust'
    else if (dealerNatural) hand.result = 'lose'
    else if (dealer > 21 || total > dealer) {
      hand.result = 'win'
      run.chips += hand.bet * 2
    } else if (total === dealer) {
      hand.result = 'push'
      run.chips += hand.bet
    } else hand.result = 'lose'
    hand.done = true
  }
  run.phase = 'bet'
  run.net = run.chips - run.start
  run.score = run.chips
  run.bet = Math.min(run.bet, run.chips)
  if (run.chips < MIN_BET) run.over = true
}

export type Advice = 'hit' | 'stand' | 'double' | 'split' | 'surrender'

/** Basic strategy for this table: six decks, dealer stands on soft 17, double after split, late surrender. */
export function advise(run: Run): Advice | null {
  const hand = current(run)
  if (!hand) return null
  const up = run.dealer[0]!.rank === 1 ? 11 : value(run.dealer[0]!)
  const { total, soft } = handValue(hand.cards)
  const between = (low: number, high: number) => up >= low && up <= high
  const pair = canSplit(run) ? value(hand.cards[0]!) : 0
  if (canSurrender(run) && !soft && pair !== 8 && (total === 16 && up >= 9 || total === 15 && up === 10)) return 'surrender'
  if (pair === 1 || pair === 8) return 'split'
  if (pair === 2 || pair === 3 || pair === 7) { if (between(2, 7)) return 'split' }
  if (pair === 4 && between(5, 6)) return 'split'
  if (pair === 6 && between(2, 6)) return 'split'
  if (pair === 9 && (between(2, 6) || between(8, 9))) return 'split'
  const double = (otherwise: Advice): Advice => canDouble(run) ? 'double' : otherwise
  if (soft) {
    if (total >= 19) return 'stand'
    if (total === 18) return between(3, 6) ? double('stand') : up <= 8 ? 'stand' : 'hit'
    const from = total >= 17 ? 3 : total >= 15 ? 4 : 5
    return between(from, 6) ? double('hit') : 'hit'
  }
  if (total >= 17) return 'stand'
  if (total >= 13) return between(2, 6) ? 'stand' : 'hit'
  if (total === 12) return between(4, 6) ? 'stand' : 'hit'
  if (total === 11) return between(2, 10) ? double('hit') : 'hit'
  if (total === 10) return between(2, 9) ? double('hit') : 'hit'
  if (total === 9) return between(3, 6) ? double('hit') : 'hit'
  return 'hit'
}
