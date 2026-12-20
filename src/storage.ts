const BEST_KEY = 'fag.siege.best'
const WAVE_KEY = 'fag.siege.bestWave'
const MUTE_KEY = 'fag.mute'
const SEEN_KEY = 'fag.siege.seenHelp'
const RUN_KEY = 'fag.siege.run'

export interface BestRun {
  score: number
  wave: number
}

export function loadBest(): BestRun {
  const score = Number(localStorage.getItem(BEST_KEY) || 0)
  const wave = Number(localStorage.getItem(WAVE_KEY) || 0)
  return {
    score: Number.isFinite(score) ? score : 0,
    wave: Number.isFinite(wave) ? wave : 0,
  }
}

export function saveBest(score: number, wave: number): BestRun {
  const prev = loadBest()
  const next = {
    score: Math.max(prev.score, score),
    wave: Math.max(prev.wave, wave),
  }
  localStorage.setItem(BEST_KEY, String(next.score))
  localStorage.setItem(WAVE_KEY, String(next.wave))
  return next
}

export function loadMuted(): boolean {
  return localStorage.getItem(MUTE_KEY) === '1'
}

export function saveMuted(muted: boolean): void {
  localStorage.setItem(MUTE_KEY, muted ? '1' : '0')
}

export function loadSeenHelp(): boolean {
  return localStorage.getItem(SEEN_KEY) === '1'
}

export function saveSeenHelp(): void {
  localStorage.setItem(SEEN_KEY, '1')
}

export function saveRun(data: unknown): void {
  localStorage.setItem(RUN_KEY, JSON.stringify(data))
}

export function loadRun<T>(): T | null {
  const raw = localStorage.getItem(RUN_KEY)
  if (!raw) return null
  try {
    return JSON.parse(raw) as T
  } catch {
    return null
  }
}

export function clearRun(): void {
  localStorage.removeItem(RUN_KEY)
}

export function hasSavedRun(): boolean {
  return localStorage.getItem(RUN_KEY) !== null
}
