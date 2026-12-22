import { random as roll } from '../slot.ts'

export interface Card {
  face: number
  matched: boolean
}

export interface Run {
  cards: Card[]
  cols: number
  rows: number
  round: number
  score: number
  moves: number
  budget: number
  open: number[]
  combo: number
  over: boolean
}

export function layout(round: number): { cols: number; rows: number; budget: number } {
  if (round <= 1) return { cols: 4, rows: 4, budget: 36 }
  if (round === 2) return { cols: 4, rows: 5, budget: 50 }
  return { cols: 4, rows: 6, budget: 64 }
}

export function remaining(run: Run): number {
  return Math.max(0, run.budget - run.moves)
}

export function cleared(run: Run): boolean {
  return run.cards.length > 0 && run.cards.every(card => card.matched)
}

function shuffle(faces: number[], random: () => number): number[] {
  const deck = faces.slice()
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.min(i, Math.floor(random() * (i + 1)))
    const swap = deck[i]
    deck[i] = deck[j]
    deck[j] = swap
  }
  return deck
}

export function deal(round: number, score: number, random: () => number = roll): Run {
  const { cols, rows, budget } = layout(round)
  const pairs = (cols * rows) / 2
  const faces = shuffle(Array.from({ length: pairs }, (_, face) => [face, face]).flat(), random)
  return {
    cards: faces.map(face => ({ face, matched: false })),
    cols,
    rows,
    round,
    score,
    moves: 0,
    budget,
    open: [],
    combo: 0,
    over: false,
  }
}

export function startRun(random: () => number = roll): Run {
  return deal(1, 0, random)
}

export function flip(run: Run, index: number): { run: Run; event: 'ignore' | 'flip' | 'match' | 'miss' | 'clear' } {
  if (run.over || cleared(run) || run.open.length >= 2) return { run, event: 'ignore' }
  const card = run.cards[index]
  if (!card || card.matched || run.open.includes(index)) return { run, event: 'ignore' }
  const open = [...run.open, index]
  if (open.length === 1) return { run: { ...run, open }, event: 'flip' }

  const moves = run.moves + 1
  const [a, b] = open
  if (run.cards[a].face === run.cards[b].face) {
    const cards = run.cards.map((item, spot) => spot === a || spot === b ? { ...item, matched: true } : item)
    const combo = run.combo + 1
    const done = cards.every(item => item.matched)
    const gained = 100 + (combo - 1) * 20 + (done ? 50 + Math.max(0, run.budget - moves) * 8 : 0)
    return {
      run: { ...run, cards, open: [], moves, combo, score: run.score + gained },
      event: done ? 'clear' : 'match',
    }
  }

  return {
    run: { ...run, open, moves, combo: 0, over: moves >= run.budget },
    event: 'miss',
  }
}

export function hide(run: Run): Run {
  if (run.open.length < 2) return run
  const [a, b] = run.open
  if (run.cards[a]?.matched || run.cards[a]?.face === run.cards[b]?.face) return { ...run, open: [] }
  return { ...run, open: [] }
}

export function advance(run: Run, random: () => number = roll): Run {
  if (!cleared(run) || run.over) return run
  return deal(run.round + 1, run.score, random)
}
