import assert from 'node:assert/strict'
import test from 'node:test'
import { HEART_STREAK, SKIES, ZAP, crackling, jump, kindAt, multiplier, offset, patience, skyAt, slip, startClimb, target, widthAt, type Climb, type Kind } from '../src/hop/game.ts'
import { loadClimb, saveClimb } from '../src/hop/storage.ts'
import { seeded } from '../src/slot.ts'

test('streaks multiply points and eight perfect landings return one heart', () => {
  let climb: Climb = { ...startClimb(), hearts: 1 }
  for (let i = 0; i < HEART_STREAK; i++) climb = { ...jump({ ...climb, hops: 0 }, 0).next, hops: 0 }
  assert.equal(climb.hearts, 2)
  assert.equal(jump(climb, 0).points, 15 * multiplier(9))
  assert.equal(jump(climb, target(0).width / 2).next.streak, 0)
  assert.equal(jump({ ...climb, hearts: 3, streak: 7 }, 0).next.hearts, 3)
})

test('springy clouds skip one, fading clouds shrink and stop-start clouds rest', () => {
  const first = (kind: string) => Array.from({ length: 60 }, (_, i) => i).find(hops => kindAt(hops) === kind)!
  assert.equal(jump({ ...startClimb(), hops: first('spring') }, 0).next.hops, first('spring') + 2)
  assert.ok(widthAt(first('fade'), 5) < widthAt(first('fade'), 0) * 0.6)
  assert.equal(widthAt(0, 5), widthAt(0, 0))
  const stop = first('stop')
  assert.equal(offset(stop, 0.9), offset(stop, 1.2))
  assert.notEqual(offset(stop, 0.2), offset(stop, 0.5))
})

test('thunderclouds crackle on and off, and landing on a live one costs a heart', () => {
  const storm = Array.from({ length: 60 }, (_, i) => i).find(hops => kindAt(hops) === 'zap')!
  assert.ok(!crackling(storm, 0) && crackling(storm, ZAP.safe + 0.1) && !crackling(storm, ZAP.total + 0.1))
  const hit = jump({ ...startClimb(), hops: storm }, 0, undefined, true)
  assert.ok(hit.zapped)
  assert.deepEqual(hit.next, { hops: storm, score: 0, hearts: 2, streak: 0 })
})

test('each sky is reached in turn, brings something new and gives back a heart', () => {
  assert.deepEqual(SKIES.map(sky => skyAt(sky.from)), [0, 1, 2, 3, 4, 5])
  const seen = new Set<Kind>()
  for (const [i, sky] of SKIES.slice(0, 5).entries()) {
    const kinds = Array.from({ length: SKIES[i + 1].from - sky.from }, (_, k) => kindAt(sky.from + k))
    assert.ok(kinds.some(kind => kind !== 'plain' && !seen.has(kind)), sky.name)
    kinds.forEach(kind => seen.add(kind))
  }
  const climb = { hops: SKIES[1].from - 1, score: 0, hearts: 1, streak: 0 }
  assert.equal(jump(climb, target(climb.hops).width / 2).next.hearts, 2)
  assert.equal(jump({ ...climb, hearts: 3 }, 0).next.hearts, 3)
})

test('the climb keeps getting harder', () => {
  // Seconds a cloud spends within reach on each pass.
  const time = (hops: number) => target(hops).width / target(hops).speed
  for (const hops of [10, 20, 30, 45, 60, 90]) assert.ok(time(hops) < time(hops - 10) * 0.95, String(hops))
  assert.equal(patience(0), Infinity)
  assert.ok(patience(20) > patience(50) && patience(200) >= 4)
  assert.deepEqual(slip({ hops: 20, score: 90, hearts: 3, streak: 4 }), { hops: 20, score: 90, hearts: 2, streak: 0 })
})

test('sharper timing climbs further and every climb ends', () => {
  const play = (seed: number, error: number) => {
    const random = seeded(seed)
    let climb = startClimb()
    let time = 0
    while (climb.hearts && time < 1800) {
      let at = 0.4
      const crosses = () => Math.sign(offset(climb.hops, at)) !== Math.sign(offset(climb.hops, at + 1 / 60)) && !crackling(climb.hops, at)
      while (!crosses() && at < 12) at += 1 / 60
      at = Math.max(0, at + (random() + random() + random() - 1.5) * error)
      if (at > patience(climb.hops)) climb = slip(climb)
      else climb = jump(climb, offset(climb.hops, at), widthAt(climb.hops, at), crackling(climb.hops, at)).next
      time += Math.min(at, patience(climb.hops)) + 0.6
    }
    return { climb, time }
  }
  const runs = (error: number) => Array.from({ length: 41 }, (_, i) => play(i + 1, error)).sort((a, b) => a.climb.score - b.climb.score)
  const casual = runs(0.5)
  const sharp = runs(0.3)
  const ace = runs(0.18)
  const tell = ({ climb, time }: { climb: Climb; time: number }) => `${climb.hops} hops in ${time.toFixed(0)}s for ${climb.score}`
  console.log(`Cloud Hop: casual ${tell(casual[20])}, sharp ${tell(sharp[20])}, ace ${tell(ace[20])}, best ${tell(ace[40])}`)
  assert.ok(sharp[20].climb.hops > casual[20].climb.hops)
  assert.ok(ace[20].climb.hops > sharp[20].climb.hops)
  assert.ok(ace.every(({ climb }) => !climb.hearts))
})

test('each cloud passes through the center, stays on screen and gives time to land', () => {
  for (const hops of [0, 1, 5, 10, 30, 45, 46, 1000]) {
    const { width, speed } = target(hops)
    const edge = (360 - width) / 2 - 5
    assert.ok(width / speed >= (hops > 60 ? 0.17 : 0.34))
    if (!['stop', 'surge'].includes(kindAt(hops))) assert.ok(Math.abs(offset(hops, edge / speed)) < 0.001)
    for (let frame = 0; frame <= 600; frame++) {
      assert.ok(Math.abs(offset(hops, frame / 60)) <= edge)
    }
  }
})

test('edge hits, perfect landings, star bonuses and misses score independently', () => {
  const first = startClimb()
  const edge = target(0).width / 2
  assert.equal(jump(first, -edge).points, 10)
  assert.equal(jump(first, edge + 1).next.hearts, 2)
  assert.equal(jump(first, 0).points, 15)
  const star = { ...first, hops: 4, score: 40 }
  const missed = jump(star, 100)
  assert.deepEqual(missed.next, { ...star, hearts: 2, streak: 0 })
  assert.deepEqual(jump(missed.next, 0).next, { score: 80, hops: 5, hearts: 2, streak: 1 })
})

test('refresh restores progress and losing or starting over keeps the record', () => {
  const storage = new Map<string, string>()
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
    getItem: (key: string) => storage.get(key),
    setItem: (key: string, value: string) => storage.set(key, value),
  } })
  assert.deepEqual(loadClimb(), { best: 0, saved: null })
  let climb = jump(startClimb(), 0).next
  saveClimb(climb)
  assert.deepEqual(loadClimb(), { best: 15, saved: climb })
  localStorage.setItem('fag.hop', JSON.stringify({ best: 15, saved: { hops: 1, score: 15, hearts: 3 } }))
  assert.equal(loadClimb().saved?.streak, 0)
  for (let i = 0; i < 3; i++) {
    climb = jump(climb, 100).next
    saveClimb(climb)
  }
  assert.deepEqual(loadClimb(), { best: 15, saved: null })
  saveClimb(startClimb())
  assert.deepEqual(loadClimb(), { best: 15, saved: null })
})
