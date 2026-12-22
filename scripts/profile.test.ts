import assert from 'node:assert/strict'
import test, { beforeEach } from 'node:test'
import { MEDALS, medalFor, nextMedal } from '../src/medals.ts'
import { achievements, currentStreak, dailyGame, dailyGoals, GAME_NAMES, loadProfile, openGame, record } from '../src/profile.ts'
import { enterDaily, leaveDaily, random, readSlot, reseed, writeSlot } from '../src/slot.ts'

const storage = new Map<string, string>()
Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
  getItem: (key: string) => storage.get(key) ?? null,
  setItem: (key: string, value: string) => storage.set(key, value),
  removeItem: (key: string) => storage.delete(key),
} })
beforeEach(() => { storage.clear(); leaveDaily() })

const finish = (id: string, score: number, day: string, extra = {}) =>
  record(id, score, { finished: true, daily: false, previousBest: 0, bests: {}, ...extra }, day)

test('medal targets rise and report the next one', () => {
  for (const [id, targets] of Object.entries(MEDALS)) {
    assert.ok(targets[0] < targets[1] && targets[1] < targets[2], id)
    assert.ok(GAME_NAMES[id as keyof typeof GAME_NAMES], id)
  }
  assert.equal(medalFor('hop', MEDALS.hop[1]), 2)
  assert.equal(nextMedal('hop', 0)?.name, 'Bronze')
  assert.equal(nextMedal('hop', 1e9), null)
})

test('a streak grows on consecutive days, survives until tomorrow and then lapses', () => {
  finish('hop', 10, '2026-12-30')
  finish('hop', 10, '2026-12-31')
  finish('hop', 10, '2026-12-31')
  finish('hop', 10, '2027-01-01')
  const profile = loadProfile('2027-01-02')
  assert.equal(profile.streak.count, 3)
  assert.equal(currentStreak(profile, '2027-01-02'), 3)
  assert.equal(currentStreak(profile, '2027-01-03'), 0)
  finish('hop', 10, '2027-01-05')
  assert.equal(loadProfile('2027-01-05').streak.count, 1)
  assert.equal(loadProfile('2027-01-05').streak.best, 3)
})

test('daily goals are stable all day, reset overnight and pay out once', () => {
  const day = '2026-12-22'
  const goals = dailyGoals(loadProfile(day), day)
  assert.deepEqual(goals, dailyGoals(loadProfile(day), day))
  assert.equal(new Set(goals.map(goal => goal.text)).size, 3)
  const target = goals[1].game!
  const first = finish(target, goals[1].need, day)
  assert.ok(first.some(reward => reward.kind === 'goal'))
  assert.ok(!finish(target, goals[1].need, day).some(reward => reward.kind === 'goal' && reward.text === goals[1].text))
  assert.equal(dailyGoals(loadProfile('2026-12-23'), '2026-12-23')[0].now, 0)
})

test('runs earn medals once, and pausing never counts as finishing', () => {
  const [bronze] = MEDALS.dash
  assert.ok(finish('dash', bronze, '2026-12-22').some(reward => reward.kind === 'medal'))
  assert.ok(!finish('dash', bronze, '2026-12-22', { previousBest: bronze }).some(reward => reward.kind === 'medal'))
  record('dash', bronze, { finished: false, daily: false, previousBest: 0, bests: {} }, '2026-12-22')
  assert.equal(loadProfile('2026-12-22').runs.dash, 2)
  assert.deepEqual(record('dash', 0, { finished: true, daily: false, previousBest: 0, bests: {} }), [])
  assert.ok(achievements(loadProfile(), {}).find(item => item.id === 'first')!.done)
})

test('a damaged or missing profile starts fresh', () => {
  for (const bad of ['{', 'null', '[]', '{"runs":4,"streak":"x","recent":[null],"today":{"day":3}}']) {
    storage.set('fag.profile', bad)
    assert.equal(loadProfile().last, '')
    openGame('pop')
    assert.equal(loadProfile().last, 'pop')
  }
})

test('the daily challenge repeats its luck, resumes it and stays out of normal saves', () => {
  const roll = (n: number) => Array.from({ length: n }, () => random())
  writeSlot('fag.pop', 'mine')
  enterDaily('pop', '2026-12-22')
  assert.equal(readSlot('fag.pop'), null)
  const first = roll(4)
  reseed()
  assert.deepEqual(roll(4), first)
  reseed()
  roll(2)
  writeSlot('fag.pop', JSON.stringify({ saved: { a: 1 } }))
  leaveDaily()
  assert.equal(readSlot('fag.pop'), 'mine')
  enterDaily('pop', '2026-12-22')
  assert.deepEqual(roll(2), first.slice(2))
  leaveDaily()
  enterDaily('pop', '2026-12-23')
  assert.equal(readSlot('fag.pop'), null)
  assert.notDeepEqual(roll(4), first)
})

test('every daily game gets a turn in each cycle', () => {
  const ids = ['a', 'b', 'c', 'd', 'e']
  const start = Math.ceil(Date.UTC(2026, 11, 22) / 86400000 / 5) * 5
  const seen = Array.from({ length: 5 }, (_, i) => {
    const date = new Date((start + i) * 86400000)
    return dailyGame(ids, date.toISOString().slice(0, 10))
  })
  assert.equal(new Set(seen).size, 5)
})
