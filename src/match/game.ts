import { random as roll } from '../slot.ts'

/** Matching a peek pair shows the board. A wild pair lights another pair. A missed swap lantern moves. */
export type Trait = 'peek' | 'wild' | 'swap'

export interface Card {
  face: number
  trait?: Trait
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

// Boards grow for five rounds. After that only the spare moves shrink.
export function layout(round: number): { cols: number; rows: number; budget: number } {
  const [cols, rows] = [[3, 4], [4, 4], [4, 5], [4, 5], [4, 6]][Math.min(round, 5) - 1]
  return { cols, rows, budget: Math.round(cols * rows / 2 * Math.max(1.3, 2.15 - round * 0.08)) }
}

export function traitsAt(round: number): Trait[] {
  if (round < 2) return []
  if (round === 2) return ['peek']
  if (round === 3) return ['peek', 'wild']
  return round % 2 ? ['wild', 'swap', 'swap'] : ['peek', 'wild', 'swap']
}

/** Seconds the whole board stays lit before a round. */
export const previewTime = (round: number) => Math.max(1.4, 3.2 - round * 0.2)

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
  const traits = traitsAt(round)
  const faces = shuffle(Array.from({ length: pairs }, (_, face) => [face, face]).flat(), random)
  return {
    // Faces are already shuffled across the board, so the first few can carry the traits.
    cards: faces.map(face => ({ face, matched: false, ...(traits[face] && { trait: traits[face] }) })),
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

export function flip(run: Run, index: number, random: () => number = roll): { run: Run; event: 'ignore' | 'flip' | 'match' | 'miss' | 'clear'; trait?: Trait; bonus?: number[] } {
  if (run.over || cleared(run) || run.open.length >= 2) return { run, event: 'ignore' }
  const card = run.cards[index]
  if (!card || card.matched || run.open.includes(index)) return { run, event: 'ignore' }
  const open = [...run.open, index]
  if (open.length === 1) return { run: { ...run, open }, event: 'flip' }

  const moves = run.moves + 1
  const [a, b] = open
  if (run.cards[a].face === run.cards[b].face) {
    const { trait } = run.cards[a]
    const cards = run.cards.map((item, spot) => spot === a || spot === b ? { ...item, matched: true } : item)
    let bonus: number[] | undefined
    const dark = cards.filter(item => !item.matched)
    if (trait === 'wild' && dark.length) {
      const { face } = dark[Math.min(dark.length - 1, Math.floor(random() * dark.length))]
      bonus = cards.flatMap((item, spot) => item.face === face ? [spot] : [])
      for (const spot of bonus) cards[spot] = { ...cards[spot], matched: true }
    }
    const combo = run.combo + 1
    const done = cards.every(item => item.matched)
    const gained = 100 + Math.min(8, combo - 1) * 20 + (bonus ? 50 : 0) + (done ? 50 + Math.max(0, run.budget - moves) * 8 : 0)
    return {
      run: { ...run, cards, open: [], moves, combo, score: run.score + gained },
      event: done ? 'clear' : 'match',
      ...(trait && { trait }), ...(bonus && { bonus }),
    }
  }

  return {
    run: { ...run, open, moves, combo: 0, over: moves >= run.budget },
    event: 'miss',
    ...(run.cards[a].trait === 'swap' || run.cards[b].trait === 'swap' ? { trait: 'swap' as const } : {}),
  }
}

/** Turn a missed pair back over. A swap lantern trades places as it goes dark. */
export function hide(run: Run, random: () => number = roll): Run {
  if (run.open.length < 2) return run
  const from = run.open.find(at => run.cards[at]?.trait === 'swap' && !run.cards[at].matched)
  if (from === undefined) return { ...run, open: [] }
  const dark = run.cards.flatMap((card, at) => card.matched || at === from ? [] : [at])
  const to = dark[Math.min(dark.length - 1, Math.floor(random() * dark.length))]
  const cards = run.cards.slice()
  if (to !== undefined) [cards[from], cards[to]] = [cards[to], cards[from]]
  return { ...run, cards, open: [] }
}

export function advance(run: Run, random: () => number = roll): Run {
  if (!cleared(run) || run.over) return run
  return deal(run.round + 1, run.score, random)
}
