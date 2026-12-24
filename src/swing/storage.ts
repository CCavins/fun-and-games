import { readSlot, writeSlot } from '../slot.ts'

const KEY = 'fag.swing'

export interface Record { best: number; distance: number }

const count = (value: unknown) => Number.isSafeInteger(value) && (value as number) > 0 ? value as number : 0

export function loadSwinging(): Record {
  try {
    const data = JSON.parse(readSlot(KEY) ?? '{}') as Partial<Record>
    return { best: count(data.best), distance: count(data.distance) }
  } catch {
    return { best: 0, distance: 0 }
  }
}

export function saveSwinging(score: number, distance: number): Record {
  const before = loadSwinging()
  const record = { best: Math.max(before.best, score), distance: Math.max(before.distance, distance) }
  writeSlot(KEY, JSON.stringify(record))
  return record
}

export function clearSwinging(): void {
  writeSlot(KEY, JSON.stringify(loadSwinging()))
}
