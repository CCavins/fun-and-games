import { random as roll } from '../slot.ts'
import { freshDeck, shuffle, type Card } from '../cards/deck.ts'

export const START = 100
export const MAX_BET = 5

/** Jacks or Better, the full-pay table: credits paid for each credit bet. */
export const HANDS = [
  { name: 'Royal flush', pays: 250 },
  { name: 'Straight flush', pays: 50 },
  { name: 'Four of a kind', pays: 25 },
  { name: 'Full house', pays: 9 },
  { name: 'Flush', pays: 6 },
  { name: 'Straight', pays: 4 },
  { name: 'Three of a kind', pays: 3 },
  { name: 'Two pair', pays: 2 },
  { name: 'Jacks or better', pays: 1 },
] as const

/** A royal flush pays a bonus at five credits. */
export const payout = (hand: number, bet: number) => hand < 0 ? 0 : hand === 0 && bet === MAX_BET ? 4000 : HANDS[hand]!.pays * bet

export interface Run {
  deck: Card[]
  hand: Card[]
  held: boolean[]
  phase: 'bet' | 'hold'
  credits: number
  bet: number
  /** What the last draw paid, and which hand it was (-1 for none). */
  win: number
  made: number
  /** The most credits held, which is the score. */
  score: number
  hands: number
  over: boolean
}

export function startRun(): Run {
  return { deck: [], hand: [], held: [false, false, false, false, false], phase: 'bet', credits: START, bet: MAX_BET, win: 0, made: -1, score: START, hands: 0, over: false }
}

const counts = new Int8Array(15)

/** Which line of the pay table five cards make, or -1. Kept quick, since Hint runs it a million times. */
export function evaluate(a: Card, b: Card, c: Card, d: Card, e: Card): number {
  counts.fill(0)
  counts[a.rank]++
  counts[b.rank]++
  counts[c.rank]++
  counts[d.rank]++
  counts[e.rank]++
  let pairs = 0
  let three = false
  let high = false
  let low = 14
  let top = 0
  for (let rank = 1; rank <= 13; rank++) {
    const n = counts[rank]!
    if (!n) continue
    if (rank < low) low = rank
    top = rank
    if (n === 4) return 2
    if (n === 3) three = true
    else if (n === 2) {
      pairs++
      if (rank === 1 || rank >= 11) high = true
    }
  }
  if (three) return pairs ? 3 : 6
  if (pairs === 2) return 7
  if (pairs) return high ? 8 : -1
  const flush = a.suit === b.suit && a.suit === c.suit && a.suit === d.suit && a.suit === e.suit
  // With five different ranks, an ace also sits above the king.
  const broadway = counts[1] && counts[10] && counts[11] && counts[12] && counts[13]
  const straight = broadway || top - low === 4
  if (flush && broadway) return 0
  if (flush) return straight ? 1 : 4
  return straight ? 5 : -1
}

export function deal(run: Run, random: () => number = roll): boolean {
  if (run.over || run.phase !== 'bet' || run.bet < 1 || run.bet > run.credits) return false
  run.deck = shuffle(freshDeck(), random)
  run.hand = run.deck.splice(0, 5).map(card => ({ ...card, up: true }))
  run.held = [false, false, false, false, false]
  run.credits -= run.bet
  run.phase = 'hold'
  run.win = 0
  run.made = evaluate(...run.hand as [Card, Card, Card, Card, Card])
  return true
}

export function draw(run: Run): boolean {
  if (run.phase !== 'hold') return false
  run.hand = run.hand.map((card, i) => run.held[i] ? card : { ...run.deck.shift()!, up: true })
  run.made = evaluate(...run.hand as [Card, Card, Card, Card, Card])
  run.win = payout(run.made, run.bet)
  run.credits += run.win
  run.score = Math.max(run.score, run.credits)
  run.hands++
  run.phase = 'bet'
  if (run.credits < 1) run.over = true
  else run.bet = Math.min(run.bet, run.credits)
  return true
}

/** Holding nothing is worth about this much per credit, whatever was thrown away. */
const NEW_HAND = 0.36

/** The average return of holding the cards in `mask`, per credit bet at five credits. */
export function value(hand: Card[], mask: number): number {
  if (!mask) return NEW_HAND
  const gone = new Set(hand.map(card => card.id))
  const left: Card[] = freshDeck().filter(card => !gone.has(card.id))
  const kept = hand.filter((_, i) => mask & (1 << i))
  const need = 5 - kept.length
  const cards = [...kept, ...Array<Card>(need)] as Card[]
  let total = 0
  let ways = 0
  const fill = (at: number, from: number) => {
    if (at === 5) {
      total += payout(evaluate(cards[0]!, cards[1]!, cards[2]!, cards[3]!, cards[4]!), MAX_BET)
      ways++
      return
    }
    for (let i = from; i <= left.length - (5 - at); i++) {
      cards[at] = left[i]!
      fill(at + 1, i + 1)
    }
  }
  fill(kept.length, 0)
  return total / ways / MAX_BET
}

/** The hold with the best average return, worked out from every possible draw. */
export function bestHold(hand: Card[]): boolean[] {
  let best = 0
  let most = -1
  for (let mask = 0; mask < 32; mask++) {
    const worth = value(hand, mask)
    if (worth > most) {
      most = worth
      best = mask
    }
  }
  return hand.map((_, i) => Boolean(best & (1 << i)))
}
