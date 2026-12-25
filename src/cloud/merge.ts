/** How two devices' saves combine. Pure, so it can be tested without a network. */

type Json = string | number | boolean | null | Json[] | { [key: string]: Json }

const MAX_FIELDS = new Set(['best', 'score', 'wins', 'bestWave', 'points'])

/** Keys worth backing up: every `fag.*` save except device settings and daily state. */
export function isSyncKey(key: string): boolean {
  if (!key.startsWith('fag.') || key.startsWith('fag.cloud.')) return false
  if (key === 'fag.daily' || key.includes('.daily')) return false
  return !['fag.theme', 'fag.music', 'fag.mute', 'fag.filter', 'fag.jigsaw.level', 'fag.jigsaw.theme'].includes(key)
}

const parse = (text: string | null): Json | undefined => {
  if (text === null) return undefined
  try {
    return JSON.parse(text) as Json
  } catch {
    return undefined
  }
}

const isObject = (value: Json | undefined): value is { [key: string]: Json } =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

const isStrings = (value: Json | undefined): value is string[] =>
  Array.isArray(value) && value.every(item => typeof item === 'string')

function mergeRecent(a: Json, b: Json): Json {
  const seen = new Set<string>()
  const all: { id: string; score: number; day: string }[] = []
  for (const item of [...(Array.isArray(a) ? a : []), ...(Array.isArray(b) ? b : [])]) {
    if (!isObject(item) || typeof item.id !== 'string') continue
    const entry = { id: item.id, score: Number(item.score) || 0, day: String(item.day ?? '') }
    const key = `${entry.id}|${entry.score}|${entry.day}`
    if (seen.has(key)) continue
    seen.add(key)
    all.push(entry)
  }
  return all.sort((x, y) => y.day.localeCompare(x.day) || y.score - x.score).slice(0, 12) as unknown as Json
}

function mergeValue(path: string[], a: Json, b: Json, aNewer: boolean): Json {
  if (JSON.stringify(a) === JSON.stringify(b)) return a
  const newer = aNewer ? a : b
  if (typeof a === 'number' && typeof b === 'number') {
    const last = path[path.length - 1]!
    return MAX_FIELDS.has(last) || path[0] === 'runs' ? Math.max(a, b) : newer
  }
  if (Array.isArray(a) && Array.isArray(b)) return newer
  if (isObject(a) && isObject(b)) {
    const out: { [key: string]: Json } = {}
    for (const key of new Set([...Object.keys(a), ...Object.keys(b)])) {
      const inA = key in a
      const inB = key in b
      if (path.length === 0 && key === 'saved') {
        // An unfinished run belongs to whichever device played it last.
        out[key] = (aNewer ? (inA ? a : b) : (inB ? b : a))[key]!
      } else if (path.length === 0 && key === 'runs' && isObject(a[key]) && isObject(b[key])) {
        const runs: { [k: string]: Json } = {}
        for (const game of new Set([...Object.keys(a[key]!), ...Object.keys(b[key]!)])) {
          runs[game] = Math.max(Number(a[key]![game]) || 0, Number(b[key]![game]) || 0)
        }
        out[key] = runs
      } else if (path.length === 0 && key === 'recent') {
        out[key] = mergeRecent(a[key]!, b[key]!)
      } else if (path.length === 0 && (key === 'opened' || key === 'earned') && isStrings(a[key]) && isStrings(b[key])) {
        out[key] = [...new Set([...a[key]!, ...b[key]!])]
      } else if (path.length === 0 && key === 'played' && isStrings(a[key]) && isStrings(b[key])) {
        out[key] = [...new Set([...a[key]!, ...b[key]!])].slice(0, 8)
      } else if (inA && inB) {
        out[key] = mergeValue([...path, key], a[key]!, b[key]!, aNewer)
      } else {
        out[key] = inA ? a[key]! : b[key]!
      }
    }
    return out
  }
  return newer
}

function betterResult(a: Json, b: Json): Json {
  if (!isObject(a) || !isObject(b)) return b
  if (Number(a.points) !== Number(b.points)) return Number(a.points) > Number(b.points) ? a : b
  if (Number(a.moves) !== Number(b.moves)) return Number(a.moves) < Number(b.moves) ? a : b
  return a
}

/**
 * Combine a local save with the backed-up one. Best scores keep the highest,
 * collections keep everything, and an unfinished run follows the newest device.
 */
export function mergeSave(key: string, local: string | null, remote: string | null, localAt = 0, remoteAt = 0): string | null {
  if (local === null) return remote
  if (remote === null || local === remote) return local
  const a = parse(local)
  const b = parse(remote)
  if (a === undefined || b === undefined) return remoteAt >= localAt ? remote : local
  if (key === 'fag.jigsaw.album' && isStrings(a) && isStrings(b)) return JSON.stringify([...new Set([...a, ...b])])
  if (key === 'fag.jigsaw.results' && isObject(a) && isObject(b)) {
    const out: { [k: string]: Json } = {}
    for (const id of new Set([...Object.keys(a), ...Object.keys(b)])) {
      out[id] = id in a && id in b ? betterResult(a[id]!, b[id]!) : (id in a ? a[id]! : b[id]!)
    }
    return JSON.stringify(out)
  }
  return JSON.stringify(mergeValue([], a, b, localAt > remoteAt))
}
