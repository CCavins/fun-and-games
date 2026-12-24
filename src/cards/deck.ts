import { random as roll } from '../slot.ts'

export const SUITS = ['spades', 'hearts', 'diamonds', 'clubs'] as const
export type Suit = typeof SUITS[number]

export interface Card {
  id: number
  suit: Suit
  /** 1 is an ace, 11 a jack, 12 a queen, 13 a king, and 0 a wild card. */
  rank: number
  up: boolean
}

export const RANKS = ['★', 'A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K']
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
  return card.rank ? `${RANKS[card.rank]}${PIP[card.suit]}` : 'Wild card'
}

/** Suit shapes drawn around 0,0 in a 20 by 20 box. Text symbols turn into emoji on some phones. */
const SHAPES: Record<Suit, string> = {
  spades: 'M0-10C4-5.5 10-2 10 3C10 6 8 7.6 5.6 7.6C3.6 7.6 2 6.600 1 5C1.200 7.500 2.200 9 4 10H-4C-2.200 9-1.200 7.500-1 5C-2 6.600-3.600 7.600-5.600 7.600C-8 7.600-10 6-10 3C-10-2-4-5.500 0-10Z',
  hearts: 'M0 9.500C-4 6-10 2-10-3.200C-10-6.800-7.600-9-5-9C-2.600-9-.8-7.600 0-5.600C.8-7.600 2.600-9 5-9C7.600-9 10-6.800 10-3.200C10 2 4 6 0 9.500Z',
  diamonds: 'M0-10C2-6.500 4.800-3 8 0C4.800 3 2 6.500 0 10C-2 6.500-4.800 3-8 0C-4.800-3-2-6.500 0-10Z',
  clubs: 'M0-10A4.600 4.600 0 0 1 3.400-2.300A4.600 4.600 0 1 1 1.200 5C1.400 7.400 2.400 9 4.200 10H-4.200C-2.400 9-1.400 7.400-1.200 5A4.600 4.600 0 1 1-3.400-2.300A4.600 4.600 0 0 1 0-10Z',
}

export function suitIcon(suit: Suit): string {
  return `<svg class="suit" viewBox="-10 -10 20 20" aria-hidden="true"><path d="${SHAPES[suit]}"/></svg>`
}

// Where the pips sit on a number card: a column (0 to 2) and a row (0 to 6).
const SIDES = [[0, 0], [2, 0], [0, 6], [2, 6]]
const SIX = [...SIDES, [0, 3], [2, 3]]
const EIGHT = [...SIDES, [0, 2], [2, 2], [0, 4], [2, 4]]
const LAYOUT: number[][][] = [
  [], [],
  [[1, 0], [1, 6]],
  [[1, 0], [1, 3], [1, 6]],
  SIDES,
  [...SIDES, [1, 3]],
  SIX,
  [...SIX, [1, 1.5]],
  [...SIX, [1, 1.5], [1, 4.5]],
  [...EIGHT, [1, 3]],
  [...EIGHT, [1, 1], [1, 5]],
]

function face(card: Card): string {
  const { rank, suit } = card
  if (rank > 10) return `<span class="court" style="--c:${SUITS.indexOf(suit)};--r:${rank - 11}"></span>`
  const pip = (x: number, y: number, size: number) => `<path transform="translate(${x} ${y}) scale(${size / 20})" d="${SHAPES[suit]}"/>`
  const pips = rank === 1 ? pip(40, 48, 52) : LAYOUT[rank]!.map(([col, row]) => pip(16 + col! * 24, 9 + row! * 13, rank > 8 ? 19 : 21)).join('')
  return `<svg class="pips" viewBox="0 0 80 96" aria-hidden="true">${pips}</svg>`
}

/** A card button. The rank and suit sit along the top, where a fanned pile still shows them. */
export function cardButton(card: Card, extra = ''): string {
  if (!card.up) return `<button class="card back ${extra}" data-card="${card.id}" aria-label="Face-down card"></button>`
  if (!card.rank) return `<button class="card wild ${extra}" data-card="${card.id}" aria-label="Wild card"><b>★</b><span class="wild-face">WILD</span></button>`
  return `<button class="card ${red(card) ? 'red' : 'black'} ${extra}" data-card="${card.id}" aria-label="${cardName(card)}"><b>${RANKS[card.rank]}</b>${suitIcon(card.suit)}${face(card)}</button>`
}
