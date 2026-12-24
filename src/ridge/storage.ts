import { readSlot, writeSlot } from '../slot.ts'
import { meters, sectionCount, type Run } from './game.ts'

const KEY = 'fag.ridge'
const count = (value: number) => Number.isSafeInteger(value) && value > 0 ? value : 0

function valid(run: Run): boolean {
  return run && run.over === false && typeof run.grounded === 'boolean' && typeof run.ramped === 'boolean'
    && Number.isSafeInteger(run.seed) && Number.isFinite(run.x) && run.x >= 0 && run.x < 1e7
    && run.section === sectionCount(run.x)
    && [run.y, run.vy, run.angle, run.spun, run.speed, run.boost, run.safe, run.fuel].every(Number.isFinite)
    && run.speed > 0 && run.speed <= 400 && run.fuel > 0 && run.fuel <= 100
    && count(run.lives) > 0 && run.lives <= 3
    && [run.score, run.flips, run.streak, run.smashed].every(n => count(n) === n)
    && Array.isArray(run.props) && run.props.length <= 50
    && run.props.every(prop => prop && Number.isFinite(prop.x) && Number.isFinite(prop.height)
      && ['car', 'crate', 'fuel', 'star', 'ramp', 'kicker'].includes(prop.kind))
}

export function loadRidge(): { best: number; distance: number; saved: Run | null } {
  try {
    const data = JSON.parse(readSlot(KEY) ?? '{}')
    return { best: count(data.best), distance: count(data.distance), saved: valid(data.saved) ? data.saved : null }
  } catch {
    return { best: 0, distance: 0, saved: null }
  }
}

export function saveRidge(run: Run | null) {
  const before = loadRidge()
  const best = Math.max(before.best, run?.score ?? 0)
  const distance = Math.max(before.distance, run ? meters(run) : 0)
  const saved = run && run.score && valid(run) ? run : null
  writeSlot(KEY, JSON.stringify({ best, distance, saved }))
  return best
}

export function clearRidge() {
  saveRidge(null)
}
