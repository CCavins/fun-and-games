import { random as roll } from '../slot.ts'

export const PADS = 6
export const LIVES = 3
/** Every song is sung in four verses, each a little longer than the last. */
export const VERSES = 4
/** This many taps in time puts the band in the groove. */
export const GROOVE = 8

export type Twist = 'plain' | 'duet' | 'swap' | 'backward' | 'dark'
const TWISTS: readonly Twist[] = ['duet', 'swap', 'backward', 'dark']

export interface Note {
  /** One singer, or two at once in a duet. */
  pads: number[]
  /** How long until the next note. */
  beats: number
}

export interface Run {
  song: number
  verse: number
  phrase: Note[]
  /** Notes echoed so far. */
  step: number
  /** The half of a duet that's already been tapped. */
  held: number[]
  /** Which singer stands in each place. */
  seats: number[]
  lives: number
  score: number
  /** Taps in time in a row. */
  groove: number
  /** One free listen per song. */
  replay: boolean
  over: boolean
}

export type Event = 'ignore' | 'half' | 'note' | 'verse' | 'song' | 'miss'

export const singersAt = (song: number) => song < 3 ? 4 : song < 5 ? 5 : PADS
export const twistOf = (song: number): Twist => song < 2 ? 'plain' : TWISTS[(song - 2) % TWISTS.length]
/** From the tenth song on, duets join every twist. */
export const hasDuets = (song: number) => twistOf(song) === 'duet' || song >= 10
/** Seconds per beat. */
export const beatOf = (song: number) => Math.max(0.34, 0.6 - song * 0.026)
export const lengthOf = (song: number, verse: number) => Math.min(6, 2 + Math.floor((song - 1) / 2)) + verse + (song >= 5 ? Math.max(0, verse - 1) : 0)

/** A tune that mostly moves by small steps, so it can be hummed. */
function compose(run: Run, count: number, random: () => number): void {
  const singers = singersAt(run.song)
  while (run.phrase.length < count) {
    const last = run.phrase.at(-1)?.pads[0]
    const before = run.phrase.at(-2)?.pads[0]
    let pad = Math.floor(random() * singers)
    if (last !== undefined && random() < 0.65) pad = Math.max(0, Math.min(singers - 1, last + (random() < 0.5 ? -1 : 1) * (random() < 0.7 ? 1 : 2)))
    // Nobody sings three notes in a row.
    if (pad === last && pad === before) pad = (pad + 1) % singers
    const pads = [pad]
    if (hasDuets(run.song) && random() < 0.34) pads.push((pad + 1 + Math.floor(random() * (singers - 1))) % singers)
    run.phrase.push({ pads, beats: run.song > 1 && random() < Math.min(0.4, run.song * 0.08) ? 0.5 : 1 })
  }
  // The duet song always has at least one duet to show.
  if (twistOf(run.song) === 'duet' && !run.phrase.some(note => note.pads.length > 1)) {
    const note = run.phrase[run.phrase.length - 1]
    note.pads.push((note.pads[0] + 1 + Math.floor(random() * (singers - 1))) % singers)
  }
}

function openSong(run: Run, random: () => number): void {
  run.verse = 0
  run.phrase = []
  run.seats = Array.from({ length: singersAt(run.song) }, (_, i) => i)
  run.replay = true
  compose(run, lengthOf(run.song, 0), random)
}

export function startRun(random: () => number = roll): Run {
  const run: Run = { song: 1, verse: 0, phrase: [], step: 0, held: [], seats: [], lives: LIVES, score: 0, groove: 0, replay: true, over: false }
  openSong(run, random)
  return run
}

/** The note the player has to echo next. */
export const expected = (run: Run): Note => run.phrase[twistOf(run.song) === 'backward' ? run.phrase.length - 1 - run.step : run.step]

/** Beats between the last echoed note and the next one. */
export function gapBefore(run: Run): number {
  if (!run.step) return 0
  return twistOf(run.song) === 'backward' ? run.phrase[run.phrase.length - 1 - run.step].beats : run.phrase[run.step - 1].beats
}

/** Singers change places before the player's turn. */
export function swapSeats(run: Run, random: () => number = roll): void {
  const from = [...run.seats]
  for (let i = run.seats.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [run.seats[i], run.seats[j]] = [run.seats[j], run.seats[i]]
  }
  if (run.seats.every((singer, i) => singer === from[i])) run.seats.push(run.seats.shift()!)
}

export const versePoints = (run: Run) => Math.round(run.phrase.length * 15 * (twistOf(run.song) === 'plain' ? 1 : 1.4))
export const SONG_BONUS = 100

/** Tap a singer. Wrong notes cost a life. Good timing only ever adds points. */
export function tap(run: Run, pad: number, inTime: boolean): { event: Event; gained: number } {
  if (run.over || !Number.isInteger(pad) || pad < 0 || pad >= singersAt(run.song) || run.held.includes(pad)) return { event: 'ignore', gained: 0 }
  const note = expected(run)
  if (!note.pads.includes(pad)) {
    run.lives--
    run.step = 0
    run.held = []
    run.groove = 0
    run.over = run.lives <= 0
    return { event: 'miss', gained: 0 }
  }
  let gained = 0
  if (!run.held.length && run.step) {
    run.groove = inTime ? run.groove + 1 : 0
    if (inTime) gained += run.groove >= GROOVE ? 10 : 5
  }
  run.held.push(pad)
  if (run.held.length < note.pads.length) {
    run.score += gained
    return { event: 'half', gained }
  }
  run.held = []
  run.step++
  let event: Event = 'note'
  if (run.step >= run.phrase.length) {
    gained += versePoints(run)
    event = run.verse + 1 >= VERSES ? 'song' : 'verse'
    if (event === 'song') gained += SONG_BONUS
  }
  run.score += gained
  return { event, gained }
}

/** Move on after a verse or a song. Finishing a song gives back a life. */
export function advance(run: Run, random: () => number = roll): void {
  run.step = 0
  run.held = []
  if (run.verse + 1 < VERSES) {
    run.verse++
    compose(run, lengthOf(run.song, run.verse), random)
    return
  }
  run.song++
  run.lives = Math.min(LIVES, run.lives + 1)
  openSong(run, random)
}
