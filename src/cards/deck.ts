import { random as roll } from '../slot.ts'

export const SUITS = ['spades', 'hearts', 'diamonds', 'clubs'] as const
export type Suit = typeof SUITS[number]

export interface Card {
  id: number
  suit: Suit
  /** 1 is an ace, 11 a jack, 12 a queen, 13 a king. */
  rank: number
  up: boolean
}

export const RANKS = ['', 'A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K']
export const PIP: Record<Suit, string> = { spades: '♠', hearts: '♥', diamonds: '♦', clubs: '♣' }
export const red = (card: Card) => card.suit === 'hearts' || card.suit === 'diamonds'

export function freshDeck(): Card[] {
  return SUITS.flatMap((suit, s) => Array.from({ length: 13 }, (_, i) => ({ id: s * 13 + i, suit, rank: i + 1, up: false })))
}

export function shuffle<T>(items: T[], random: () => number = roll): T[] {
  const out = [...items]
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1))
    ;[out[i], out[j]] = [out[j]!, out[i]!]
  }
  return out
}

export function cardName(card: Card): string {
  return `${RANKS[card.rank]}${PIP[card.suit]}`
}

/** A face-up card button. Face-down cards use the generated back. */
export function cardButton(card: Card, extra = ''): string {
  if (!card.up) return `<button class="card back ${extra}" data-card="${card.id}" aria-label="Face-down card"></button>`
  return `<button class="card ${red(card) ? 'red' : 'black'} ${extra}" data-card="${card.id}" aria-label="${cardName(card)}"><b>${RANKS[card.rank]}</b><em>${PIP[card.suit]}</em><i>${PIP[card.suit]}</i></button>`
}
