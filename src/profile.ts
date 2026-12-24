import { MEDALS, medalFor, type GameId } from './medals.ts'
import { dayKey, hash } from './slot.ts'

const KEY = 'fag.profile'

export interface Recent { id: string; score: number; day: string }
export interface Profile {
  /** Finished runs per game. */
  runs: Record<string, number>
  /** Games ever opened, used for the "New" tag. */
  opened: string[]
  /** Games played, most recent first. */
  played: string[]
  recent: Recent[]
  /** Achievements already announced. */
  earned: string[]
}

export interface Achievement { id: string; name: string; text: string; done: boolean }
export interface Reward { kind: 'medal' | 'achievement'; text: string; tier?: number }

const count = (value: unknown) => Number.isSafeInteger(value) && (value as number) > 0 ? value as number : 0
const text = (value: unknown) => typeof value === 'string' ? value : ''
const texts = (value: unknown) => Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : []
const counts = (value: unknown) => Object.fromEntries(Object.entries(value && typeof value === 'object' ? value : {}).filter(([, n]) => count(n)))

export function loadProfile(): Profile {
  let data: any = {}
  try {
    data = JSON.parse(localStorage.getItem(KEY) ?? '{}') ?? {}
  } catch { /* A damaged profile starts over; game saves are separate. */ }
  const played = texts(data.played)
  return {
    runs: counts(data.runs),
    opened: texts(data.opened),
    // Older profiles only remembered the last game.
    played: played.length || !text(data.last) ? played : [text(data.last)],
    recent: (Array.isArray(data.recent) ? data.recent : []).filter((item: any) => text(item?.id) && count(item?.score) && text(item?.day)).slice(0, 12),
    earned: texts(data.earned),
  }
}

function save(profile: Profile): void {
  localStorage.setItem(KEY, JSON.stringify(profile))
}

export function openGame(id: string, daily = false): void {
  const profile = loadProfile()
  if (!profile.opened.includes(id)) profile.opened.push(id)
  // The daily challenge keeps its own save, so it is not something to resume.
  if (!daily) profile.played = [id, ...profile.played.filter(other => other !== id)].slice(0, 8)
  save(profile)
}

export function achievements(profile: Profile, bests: Record<string, number>): Achievement[] {
  const total = Object.values(profile.runs).reduce((sum, n) => sum + n, 0)
  const tiers = Object.keys(MEDALS).map(id => medalFor(id, bests[id] ?? 0))
  const variety = Object.keys(profile.runs).length
  const item = (id: string, name: string, text: string, done: boolean) => ({ id, name, text, done })
  return [
    item('first', 'First steps', 'Finish your first run', total >= 1),
    item('regular', 'Regular', 'Finish 25 runs', total >= 25),
    item('devoted', 'Devoted', 'Finish 100 runs', total >= 100),
    item('sampler', 'Sampler', 'Finish a run in 5 games', variety >= 5),
    item('explorer', 'Explorer', 'Finish a run in every game', variety >= tiers.length),
    item('gold', 'Golden', 'Earn a gold medal', tiers.some(tier => tier === 3)),
    item('bronze', 'All-rounder', 'Earn a medal in every game', tiers.every(tier => tier >= 1)),
    item('allgold', 'Legend', 'Earn gold in every game', tiers.every(tier => tier === 3)),
  ]
}

/** Record progress and return what the player just earned. `finished` is false when a run is only paused. */
export function record(
  id: string,
  score: number,
  options: { finished: boolean; daily: boolean; previousBest: number; bests: Record<string, number> },
  day = dayKey(),
): Reward[] {
  if (score <= 0) return []
  const profile = loadProfile()
  const { finished, daily, previousBest, bests } = options
  if (finished) {
    profile.runs[id] = (profile.runs[id] ?? 0) + 1
    if (!daily && score > previousBest) profile.recent = [{ id, score, day }, ...profile.recent].slice(0, 12)
  }
  const rewards: Reward[] = []
  if (finished && !daily) {
    const tier = medalFor(id, score)
    if (tier > medalFor(id, previousBest)) rewards.push({ kind: 'medal', text: `${['Bronze', 'Silver', 'Gold'][tier - 1]} medal`, tier })
  }
  for (const item of achievements(profile, { ...bests, [id]: Math.max(bests[id] ?? 0, daily ? 0 : score) })) {
    if (!item.done || profile.earned.includes(item.id)) continue
    profile.earned.push(item.id)
    if (finished) rewards.push({ kind: 'achievement', text: item.name })
  }
  save(profile)
  return rewards
}

export const GAME_NAMES: Record<GameId, string> = {
  rampart: 'Rampart Rush', swarm: 'Firefly Swarm', comet: 'Comet Golf', words: 'Word Vine', hop: 'Cloud Hop', merge: 'Berry Merge', bounce: 'Brick Bounce', stack: 'Moon Stack', match: 'Lantern Match',
  snake: 'Garden Snake', pop: 'Pond Pop', echo: 'Echo Chime', catch: 'Star Catch', slide: 'Tile Slide',
  dash: 'Lane Dash', siege: 'Siege Run', trail: 'Fox Trail', nova: 'Nova Wing', ridge: 'Rumble Ridge',
  pantry: 'Pantry Panic',
  gems: 'Gem Drop',
  jigsaw: 'Picture Snap',
  sweep: 'Burrow Sweep',
  solitaire: 'Solitaire',
  peaks: 'TriPeaks',
  golf: 'Card Golf',
  blackjack: 'Blackjack',
  spider: 'Spider',
  freecell: 'FreeCell',
  poker: 'Video Poker',
  pinball: 'Pinball',
  fling: 'Penguin Fling',
  swing: 'Vine Swing',
}

/** The day's featured game, never the same two days running. */
export function dailyGame(ids: readonly string[], day = dayKey()): string {
  const [y, m, d] = day.split('-').map(Number)
  const number = Math.floor(Date.UTC(y, m - 1, d) / 86400000)
  // Shuffle once per full cycle so every game gets its turn.
  const cycle = Math.floor(number / ids.length)
  const order = [...ids].sort((a, b) => hash(`${cycle}:${a}`) - hash(`${cycle}:${b}`))
  return order[number % ids.length]
}
