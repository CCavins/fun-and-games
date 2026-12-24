import { random as roll } from '../slot.ts'
import { freshDeck, shuffle, type Card } from '../cards/deck.ts'

export interface Run {
  shoe: Card[]
  player: Card[]
  dealer: Card[]
  chips: number
  bet: number
  score: number
  over: boolean
  done: boolean
  result: '' | 'win' | 'lose' | 'push' | 'blackjack'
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

function draw(run: Run, random: () => number): Card {
  if (run.shoe.length < 15) run.shoe = shuffle(freshDeck(), random)
  const card = run.shoe.pop()!
  card.up = true
  return card
}

export function startRun(random: () => number = roll, chips = 100): Run {
  const run: Run = { shoe: shuffle(freshDeck(), random), player: [], dealer: [], chips, bet: 10, score: chips, over: false, done: false, result: '' }
  deal(run, random)
  return run
}

export function deal(run: Run, random: () => number = roll): void {
  if (run.chips < run.bet) {
    run.over = true
    return
  }
  run.chips -= run.bet
  run.player = [draw(run, random), draw(run, random)]
  run.dealer = [draw(run, random), draw(run, random)]
  run.dealer[1]!.up = false
  run.done = false
  run.result = ''
  if (blackjack(run.player) || blackjack(run.dealer)) settle(run)
  else run.score = run.chips
}

function settle(run: Run): void {
  run.dealer.forEach(card => { card.up = true })
  const player = handValue(run.player).total
  const dealer = handValue(run.dealer).total
  if (blackjack(run.player) && !blackjack(run.dealer)) {
    run.result = 'blackjack'
    run.chips += Math.floor(run.bet * 2.5)
  } else if (player > 21 || (dealer <= 21 && dealer > player) || blackjack(run.dealer) && !blackjack(run.player)) {
    run.result = 'lose'
  } else if (dealer > 21 || player > dealer) {
    run.result = 'win'
    run.chips += run.bet * 2
  } else {
    run.result = 'push'
    run.chips += run.bet
  }
  run.done = true
  run.score = run.chips
  if (run.chips < run.bet) run.over = true
}

export function hit(run: Run, random: () => number = roll): void {
  if (run.done || run.over) return
  run.player.push(draw(run, random))
  if (handValue(run.player).total >= 21) stand(run, random)
}

export function stand(run: Run, random: () => number = roll): void {
  if (run.done || run.over) return
  run.dealer.forEach(card => { card.up = true })
  while (handValue(run.dealer).total < 17) run.dealer.push(draw(run, random))
  settle(run)
}

export function double(run: Run, random: () => number = roll): boolean {
  if (run.done || run.over || run.player.length !== 2 || run.chips < run.bet) return false
  run.chips -= run.bet
  run.bet *= 2
  run.player.push(draw(run, random))
  stand(run, random)
  run.bet /= 2
  return true
}
