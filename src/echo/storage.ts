import { LIVES, VERSES, singersAt, type Note, type Run } from './game.ts'
import { readSlot, writeSlot } from '../slot.ts'

const KEY = 'fag.echo'
const count = (value: unknown) => Number.isSafeInteger(value) && (value as number) > 0 ? value as number : 0

/** Runs saved by the first version of the game had no songs, so they don't carry over. Best scores do. */
function valid(run: Run | null | undefined): run is Run {
  if (!run || run.over !== false) return false
  if (![run.song, run.verse, run.step, run.lives, run.score, run.groove].every(value => Number.isSafeInteger(value) && value >= 0)) return false
  if (run.song < 1 || run.verse >= VERSES || run.lives < 1 || run.lives > LIVES) return false
  const singers = singersAt(run.song)
  const singer = (pad: number) => Number.isInteger(pad) && pad >= 0 && pad < singers
  if (!Array.isArray(run.phrase) || !run.phrase.length || !run.phrase.every((note: Note) => note && Array.isArray(note.pads) && [1, 2].includes(note.pads.length) && note.pads.every(singer) && [0.5, 1].includes(note.beats))) return false
  return Array.isArray(run.seats) && run.seats.length === singers && new Set(run.seats).size === singers && run.seats.every(singer)
}

export function loadEcho(): { best: number; song: number; saved: Run | null } {
  try {
    const data = JSON.parse(readSlot(KEY) ?? '{}') as { best?: number; song?: number; saved?: Run | null }
    return { best: count(data.best), song: count(data.song), saved: valid(data.saved) ? { ...data.saved, step: 0, held: [], replay: data.saved.replay !== false } : null }
  } catch {
    return { best: 0, song: 0, saved: null }
  }
}

export function saveEcho(run: Run | null): { best: number; song: number } {
  const previous = loadEcho()
  const best = Math.max(previous.best, run?.score ?? 0)
  const song = Math.max(previous.song, run && run.score ? run.song : 0)
  const fresh = !run || run.over || (!run.score && run.lives === LIVES)
  writeSlot(KEY, JSON.stringify({ best, song, saved: fresh ? null : { ...run, step: 0, held: [] } }))
  return { best, song }
}

export function clearEcho(): void {
  saveEcho(null)
}
