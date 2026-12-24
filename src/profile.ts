import { MEDALS, medalFor, type GameId } from './medals.ts'
import { dayKey, hash } from './slot.ts'

const KEY = 'fag.profile'

export interface Recent { id: string; score: number; day: string }
export interface Profile {
  /** Finished runs per game. */
  runs: Record<string, number>
  /** Games ever opened, used for the "New" tag. */
  opened: string[]
  last: string
  streak: { day: string; count: number; best: number }
  /** What happened today. Daily goals are worked out from this alone. */
  today: { day: string; finished: string[]; top: Record<string, number>; daily: number; cleared: boolean }
  dailies: number
  goalDays: number
  recent: Recent[]
  /** Achievements already announced. */
  earned: string[]
}

export interface Goal { text: string; now: number; need: number; done: boolean; game?: string }
export interface Achievement { id: string; name: string; text: string; done: boolean }
export interface Reward { kind: 'medal' | 'goal' | 'achievement'; text: string; tier?: number }

const blankDay = (day: string): Profile['today'] => ({ day, finished: [], top: {}, daily: 0, cleared: false })
const count = (value: unknown) => Number.isSafeInteger(value) && (value as number) > 0 ? value as number : 0
const text = (value: unknown) => typeof value === 'string' ? value : ''
const texts = (value: unknown) => Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : []
const counts = (value: unknown) => Object.fromEntries(Object.entries(value && typeof value === 'object' ? value : {}).filter(([, n]) => count(n)))

export function loadProfile(day = dayKey()): Profile {
  let data: any = {}
  try {
    data = JSON.parse(localStorage.getItem(KEY) ?? '{}') ?? {}
  } catch { /* A damaged profile starts over; game saves are separate. */ }
  const today = data.today?.day === day
    ? { day, finished: texts(data.today.finished), top: counts(data.today.top), daily: count(data.today.daily), cleared: data.today.cleared === true }
    : blankDay(day)
  return {
    runs: counts(data.runs),
    opened: texts(data.opened),
    last: text(data.last),
    streak: { day: text(data.streak?.day), count: count(data.streak?.count), best: count(data.streak?.best) },
    today,
    dailies: count(data.dailies),
    goalDays: count(data.goalDays),
    recent: (Array.isArray(data.recent) ? data.recent : []).filter((item: any) => text(item?.id) && count(item?.score) && text(item?.day)).slice(0, 12),
    earned: texts(data.earned),
  }
}

function save(profile: Profile): void {
  localStorage.setItem(KEY, JSON.stringify(profile))
}

function yesterday(day: string): string {
  const [y, m, d] = day.split('-').map(Number)
  return dayKey(new Date(y, m - 1, d - 1))
}

/** The streak still standing today: it lapses after a full day without play. */
export function currentStreak(profile: Profile, day = dayKey()): number {
  return profile.streak.day === day || profile.streak.day === yesterday(day) ? profile.streak.count : 0
}

export function openGame(id: string, daily = false): void {
  const profile = loadProfile()
  if (!profile.opened.includes(id)) profile.opened.push(id)
  // The daily challenge has its own card, so it never replaces the last game.
  if (!daily) profile.last = id
  save(profile)
}

/** Three goals that change daily and are the same all day. */
export function dailyGoals(profile: Profile, day = dayKey()): Goal[] {
  const ids = Object.keys(MEDALS) as GameId[]
  const seed = hash(`goals:${day}`)
  const first = ids[seed % ids.length]
  const second = ids[(seed % ids.length + 1 + (seed >>> 8) % (ids.length - 1)) % ids.length]
  const names = GAME_NAMES
  const variety = 2 + (seed >>> 5) % 2
  const played = new Set(profile.today.finished).size
  const goal = (text: string, now: number, need: number, game?: string): Goal => ({ text, now: Math.min(now, need), need, done: now >= need, game })
  return [
    goal(`Finish runs in ${variety} different games`, played, variety),
    goal(`Score ${MEDALS[first][0].toLocaleString()} in ${names[first]}`, profile.today.top[first] ?? 0, MEDALS[first][0], first),
    (seed >>> 11) % 2
      ? goal('Play today’s challenge', profile.today.daily, 1, 'daily')
      : goal(`Score ${MEDALS[second][0].toLocaleString()} in ${names[second]}`, profile.today.top[second] ?? 0, MEDALS[second][0], second),
  ]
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
    item('streak3', 'On a roll', 'Play 3 days in a row', profile.streak.best >= 3),
    item('streak7', 'Full week', 'Play 7 days in a row', profile.streak.best >= 7),
    item('goals', 'Clean sweep', 'Finish all three daily goals', profile.goalDays >= 1),
    item('daily5', 'Challenger', 'Finish 5 daily challenges', profile.dailies >= 5),
    item('gold', 'Golden', 'Earn a gold medal', tiers.some(tier => tier === 3)),
    item('bronze', 'All-rounder', 'Earn a medal in every game', tiers.every(tier => tier >= 1)),
    item('allgold', 'Legend', 'Earn gold in every game', tiers.every(tier => tier === 3)),
  ]
}

/**
 * Record progress and return what the player just earned.
 * `finished` is false when a run is only paused, so long runs still count
 * toward score goals and the streak.
 */
export function record(
  id: string,
  score: number,
  options: { finished: boolean; daily: boolean; previousBest: number; bests: Record<string, number> },
  day = dayKey(),
): Reward[] {
  if (score <= 0) return []
  const profile = loadProfile(day)
  const before = dailyGoals(profile, day)
  const { finished, daily, previousBest, bests } = options
  if (profile.streak.day !== day) {
    const streak = currentStreak(profile, day) + 1
    profile.streak = { day, count: streak, best: Math.max(profile.streak.best, streak) }
  }
  profile.today.top[id] = Math.max(profile.today.top[id] ?? 0, score)
  if (finished) {
    profile.runs[id] = (profile.runs[id] ?? 0) + 1
    profile.today.finished.push(id)
    if (daily) {
      if (!profile.today.daily) profile.dailies++
      profile.today.daily++
    } else if (score > previousBest) profile.recent = [{ id, score, day }, ...profile.recent].slice(0, 12)
  }
  const rewards: Reward[] = []
  if (finished && !daily) {
    const tier = medalFor(id, score)
    if (tier > medalFor(id, previousBest)) rewards.push({ kind: 'medal', text: `${['Bronze', 'Silver', 'Gold'][tier - 1]} medal`, tier })
  }
  const goals = dailyGoals(profile, day)
  goals.forEach((goal, i) => { if (goal.done && !before[i].done) rewards.push({ kind: 'goal', text: goal.text }) })
  if (!profile.today.cleared && goals.every(goal => goal.done)) {
    profile.today.cleared = true
    profile.goalDays++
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
  sweep: 'Burrow Sweep',
  solitaire: 'Solitaire',
  peaks: 'TriPeaks',
  golf: 'Card Golf',
  blackjack: 'Blackjack',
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
