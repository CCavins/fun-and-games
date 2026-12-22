import { random as roll } from '../slot.ts'

export const COLS = 5
export const ROWS = 6
export const SIZE = COLS * ROWS
export const LIVES = 3
/** Length of the longest words in the list. */
const LONGEST = 15

export interface Tile { id: number; letter: string; kind: 'plain' | 'gold' | 'thorn'; /** Words left before a thorn bites. */ timer: number }

export interface Run {
  tiles: Tile[]
  nextId: number
  score: number
  level: number
  /** Letters cleared toward the next level. */
  climbed: number
  words: number
  /** Words left to fill the vine. Running out costs a life. */
  left: number
  longest: string
  lives: number
  shuffles: number
  /** Words of five or more in a row, for the multiplier. */
  streak: number
  over: boolean
}

export type Event =
  | { type: 'clear'; cells: number[]; extra: number[] }
  | { type: 'bite'; cell: number }
  | { type: 'level'; level: number; spare: number }
  | { type: 'thorn'; cell: number }
  | { type: 'heart' | 'empty' | 'shuffled' | 'over' }

/** How often each letter turns up, out of 100 or so. Rare letters are a little kinder than in English. */
const BAG = 'eeeeeeeeeeeaaaaaaaaiiiiiiiooooooouuurrrrrrsssssssnnnnnnttttttlllllddddcccgggpppmmmhhhbbyyffkkwvzxjq'
const VOWELS = 'aeiou'
const RARE: Record<string, number> = { b: 5, f: 5, h: 5, k: 10, v: 15, w: 10, y: 5, j: 30, q: 30, x: 30, z: 30 }
const LENGTHS = [0, 0, 0, 30, 60, 120, 220, 360, 550, 800]

// ---- The word list ----------------------------------------------------------

/** Unpack the list. Each word is stored as the letters it shares with the last one, then the rest. */
export function unpack(text: string): string[] {
  const words: string[] = []
  let last = ''
  for (const [, shared, rest] of text.matchAll(/(\d)([a-z]*)/g)) words.push(last = last.slice(0, Number(shared)) + rest)
  return words
}

export function hasWord(list: readonly string[], word: string): boolean {
  const at = firstFrom(list, word)
  return list[at] === word
}

/** Index of the first word that isn't before `text`. */
function firstFrom(list: readonly string[], text: string, low = 0, high = list.length): number {
  while (low < high) {
    const mid = (low + high) >> 1
    if (list[mid] < text) low = mid + 1
    else high = mid
  }
  return low
}

// ---- The board --------------------------------------------------------------

/** What a tile spells. Q always brings its U. */
export const spell = (tile: Tile) => tile.letter === 'q' ? 'qu' : tile.letter
export const wordOf = (run: Run, path: readonly number[]) => path.map(cell => spell(run.tiles[cell])).join('')

export function touching(a: number, b: number): boolean {
  return a !== b && Math.abs(a % COLS - b % COLS) <= 1 && Math.abs(Math.floor(a / COLS) - Math.floor(b / COLS)) <= 1
}

const AROUND: number[][] = Array.from({ length: SIZE }, (_, a) => Array.from({ length: SIZE }, (_, b) => b).filter(b => touching(a, b)))

function newLetter(tiles: readonly Tile[], random: () => number): string {
  const vowels = tiles.filter(tile => VOWELS.includes(tile.letter)).length
  const share = tiles.length ? vowels / tiles.length : 0.4
  // Keep between a third and a half of the board as vowels, so there is always something to spell.
  for (let i = 0; i < 12; i++) {
    const letter = BAG[Math.floor(random() * BAG.length)]
    const vowel = VOWELS.includes(letter)
    if (tiles.length > 5 && ((share < 0.34 && !vowel) || (share > 0.47 && vowel))) continue
    if (RARE[letter] >= 30 && tiles.some(tile => RARE[tile.letter] >= 30)) continue
    return letter
  }
  return share < 0.4 ? 'e' : 'r'
}

function newTile(run: Run, others: readonly Tile[], random: () => number): Tile {
  return { id: run.nextId++, letter: newLetter(others, random), kind: random() < 0.07 ? 'gold' : 'plain', timer: 0 }
}

/** Every word on the board from one list, up to a limit, each with the path that spells it. */
export function findWords(run: Run, list: readonly string[], limit = Infinity): Map<string, number[]> {
  const found = new Map<string, number[]>()
  const walk = (path: number[], word: string, low: number, high: number) => {
    if (found.size >= limit) return
    if (word.length >= 3 && list[low] === word && !found.has(word)) found.set(word, [...path])
    if (word.length >= LONGEST) return
    for (const next of AROUND[path[path.length - 1]]) {
      if (path.includes(next)) continue
      const longer = word + spell(run.tiles[next])
      const from = firstFrom(list, longer, low, high)
      if (from >= high || !list[from].startsWith(longer)) continue
      path.push(next)
      walk(path, longer, from, firstFrom(list, longer + '{', from, high))
      path.pop()
    }
  }
  for (let cell = 0; cell < SIZE; cell++) {
    const start = spell(run.tiles[cell])
    walk([cell], start, firstFrom(list, start), firstFrom(list, start + '{'))
  }
  return found
}

function deal(run: Run, list: readonly string[], random: () => number): void {
  for (let attempt = 0; attempt < 20; attempt++) {
    const tiles: Tile[] = []
    while (tiles.length < SIZE) tiles.push(newTile(run, tiles, random))
    run.tiles = tiles
    if (findWords(run, list, 25).size >= 25) return
  }
}

export function startRun(list: readonly string[], random: () => number = roll): Run {
  const run: Run = { tiles: [], nextId: 1, score: 0, level: 1, climbed: 0, words: 0, left: WORDS, longest: '', lives: LIVES, shuffles: 3, streak: 0, over: false }
  deal(run, list, random)
  return run
}

/** Words allowed per level. The vine gets longer each time but this doesn't, so short words stop being enough. */
export const WORDS = 10
/** Points for each word left over when a level is filled. */
export const SPARE = 40

export function lettersNeeded(level: number): number {
  return 20 + level * 7
}

export function multiplier(streak: number): number {
  return Math.min(3, 1 + Math.floor(streak / 2) * 0.5)
}

/** Points for a traced path, before it is played. */
export function worth(run: Run, path: readonly number[]): number {
  const word = wordOf(run, path)
  const gold = path.filter(cell => run.tiles[cell].kind === 'gold').length
  const rare = path.reduce((sum, cell) => sum + (RARE[run.tiles[cell].letter] ?? 0), 0)
  return Math.round((LENGTHS[Math.min(9, word.length)] + rare) * 2 ** Math.min(3, gold) * multiplier(word.length >= 5 ? run.streak + 1 : 0))
}

/** Extra tiles a long word takes with it: five letters clear around the last one, six or more clear its row. */
export function blast(run: Run, path: readonly number[]): number[] {
  const length = wordOf(run, path).length
  if (length < 5) return []
  const last = path[path.length - 1]
  const row = Math.floor(last / COLS)
  const cells = length === 5
    ? [last - COLS, last + COLS, last % COLS ? last - 1 : -1, last % COLS < COLS - 1 ? last + 1 : -1]
    : Array.from({ length: length >= 7 ? COLS * 2 : COLS }, (_, i) => (row + (i >= COLS ? (row ? -1 : 1) : 0)) * COLS + i % COLS)
  return cells.filter(cell => cell >= 0 && cell < SIZE && !path.includes(cell))
}

function thornChance(level: number): number {
  return Math.min(1.7, level * 0.11)
}

export function thornTimer(level: number): number {
  return Math.max(3, 7 - Math.floor(level / 3))
}

/** Play a traced word. Returns null when it isn't one. */
export function play(run: Run, path: readonly number[], list: readonly string[], random: () => number = roll): { events: Event[]; gained: number; word: string } | null {
  if (run.over || path.length < 2 || new Set(path).size !== path.length || path.some((cell, i) => i > 0 && !touching(cell, path[i - 1]))) return null
  const word = wordOf(run, path)
  if (word.length < 3 || !hasWord(list, word)) return null
  const events: Event[] = []
  const extra = blast(run, path)
  const gained = worth(run, path) + extra.length * 10
  run.score += gained
  run.words++
  run.left--
  run.streak = word.length >= 5 ? run.streak + 1 : 0
  if (word.length > run.longest.length) run.longest = word
  events.push({ type: 'clear', cells: [...path], extra })
  if (word.length >= 7 && run.lives < LIVES) {
    run.lives++
    events.push({ type: 'heart' })
  }

  // Thorns left on the board grow with every word.
  const gone = new Set([...path, ...extra])
  run.tiles.forEach((tile, cell) => {
    if (tile.kind !== 'thorn' || gone.has(cell) || --tile.timer > 0) return
    run.lives--
    events.push({ type: 'bite', cell })
    gone.add(cell)
  })
  fall(run, gone, random)
  run.climbed += path.length + extra.length
  const filled = run.climbed >= lettersNeeded(run.level)
  if (!filled && run.left <= 0) {
    // Out of words: lose a life, keep the vine and try again.
    run.lives--
    run.left = WORDS
    events.push({ type: 'empty' })
  }
  if (run.lives <= 0) {
    run.lives = 0
    run.over = true
    events.push({ type: 'over' })
    return { events, gained, word }
  }

  if (filled) {
    const spare = run.left * SPARE
    run.score += spare
    run.climbed = 0
    run.level++
    run.left = WORDS
    run.shuffles = Math.min(5, run.shuffles + 1)
    events.push({ type: 'level', level: run.level, spare })
  }
  let odds = thornChance(run.level)
  while (odds > 0) {
    const cell = random() < odds ? growThorn(run, random) : -1
    if (cell >= 0) events.push({ type: 'thorn', cell })
    odds--
  }
  if (findWords(run, list, 3).size < 3) {
    mix(run, list, random)
    events.push({ type: 'shuffled' })
  }
  return { events, gained, word }
}

function growThorn(run: Run, random: () => number): number {
  const plain = run.tiles.filter(tile => tile.kind === 'plain' && !(RARE[tile.letter] >= 15))
  const tile = plain[Math.floor(random() * plain.length)]
  if (!tile) return -1
  tile.kind = 'thorn'
  tile.timer = thornTimer(run.level)
  return run.tiles.indexOf(tile)
}

/** Drop tiles into the gaps and grow new ones at the top. */
function fall(run: Run, gone: ReadonlySet<number>, random: () => number): void {
  const next: (Tile | null)[] = Array(SIZE).fill(null)
  for (let col = 0; col < COLS; col++) {
    let to = ROWS - 1
    for (let row = ROWS - 1; row >= 0; row--) {
      const cell = row * COLS + col
      if (!gone.has(cell)) next[to-- * COLS + col] = run.tiles[cell]
    }
  }
  for (let cell = 0; cell < SIZE; cell++) next[cell] ??= newTile(run, next.filter(tile => tile !== null), random)
  run.tiles = next as Tile[]
}

function mix(run: Run, list: readonly string[], random: () => number): void {
  for (let attempt = 0; attempt < 12; attempt++) {
    for (let i = SIZE - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [run.tiles[i], run.tiles[j]] = [run.tiles[j], run.tiles[i]]
    }
    if (findWords(run, list, 12).size >= 12) return
  }
  const thorns = run.tiles
  deal(run, list, random)
  // A fresh deal never wipes thorns for free.
  run.tiles.forEach((tile, i) => { if (thorns[i].kind === 'thorn') Object.assign(tile, { kind: 'thorn', timer: thorns[i].timer }) })
}

export function shuffle(run: Run, list: readonly string[], random: () => number = roll): boolean {
  if (run.over || run.shuffles < 1) return false
  run.shuffles--
  mix(run, list, random)
  return true
}

/** A path that spells what the player typed, using the most helpful tiles. */
export function trace(run: Run, typed: string): number[] | null {
  let best: number[] | null = null
  let value = -1
  const walk = (path: number[], left: string) => {
    if (!left) {
      const score = path.reduce((sum, cell) => sum + (run.tiles[cell].kind === 'thorn' ? 10 - run.tiles[cell].timer : run.tiles[cell].kind === 'gold' ? 4 : 0), 0)
      if (score > value) [best, value] = [[...path], score]
      return
    }
    for (const next of path.length ? AROUND[path[path.length - 1]] : run.tiles.keys()) {
      const letters = spell(run.tiles[next])
      if (path.includes(next) || !(left.startsWith(letters) || letters.startsWith(left))) continue
      walk([...path, next], left.slice(letters.length))
    }
  }
  if (typed) walk([], typed)
  return best
}
