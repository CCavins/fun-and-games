import assert from 'node:assert/strict'
import test from 'node:test'
import { FOES, H, W, WEAPONS, bomb, bossOf, startRun, step, type Foe, type FoeKind, type Run, type Weapon } from '../src/nova/game.ts'
import { loadNova, saveNova } from '../src/nova/storage.ts'
import { seeded } from '../src/slot.ts'

const storage = new Map<string, string>()
Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
  getItem: (key: string) => storage.get(key) ?? null,
  setItem: (key: string, value: string) => storage.set(key, value),
} })

const still = { dx: 0, dy: 0 }
const quiet = (extra: Partial<Run> = {}): Run => ({ ...startRun(), safe: 0, spawn: 1e6, ...extra })
const foe = (kind: FoeKind, x: number, y: number, extra: Partial<Foe> = {}): Foe => ({ id: 1, kind, x, y, hp: FOES[kind].hp, max: FOES[kind].hp, base: kind === 'dart' ? y : 0, age: 0, wait: 99, group: 0, ...extra })

test('the ship fires by itself, stays on the field and never jumps across it', () => {
  const run = quiet()
  step(run, { dx: 999, dy: 0 }, 1 / 60)
  assert.ok(run.x > 70 && run.x < 80)
  assert.equal(run.bolts.length, 1)
  for (let i = 0; i < 300; i++) step(run, { dx: 20, dy: 20 }, 1 / 60)
  assert.deepEqual([run.x, run.y], [250, H - 20])
  const strong = quiet({ power: 4, drones: 2 })
  step(strong, still, 1 / 60)
  assert.equal(strong.bolts.length, 7)
})

test('a hit costs a heart and some firepower, and a shield takes it instead', () => {
  const struck = (extra: Partial<Run>) => {
    const run = quiet({ power: 3, drones: 1, ...extra })
    run.shots.push({ x: run.x, y: run.y, vx: 0, vy: 0 })
    step(run, still, 1 / 120)
    return run
  }
  assert.deepEqual([struck({}).lives, struck({}).power, struck({}).drones], [2, 3, 0])
  assert.deepEqual([struck({ drones: 0 }).lives, struck({ drones: 0 }).power], [2, 2])
  const shielded = struck({ shield: true })
  assert.deepEqual([shielded.lives, shielded.power, shielded.shield], [3, 3, false])
  assert.equal(struck({ safe: 1 }).lives, 3)
  assert.equal(struck({ lives: 1 }).over, true)
})

test('wiping out a whole formation leaves a capsule, and capsules upgrade the ship', () => {
  const run = quiet()
  run.groups = { 5: 2 }
  run.foes = [foe('turret', 120, run.y, { hp: 1, group: 5 }), foe('turret', 160, run.y, { id: 2, hp: 1, group: 5 })]
  for (let i = 0; i < 40 && run.foes.length; i++) step(run, still, 1 / 60, seeded(1))
  assert.equal(run.drops.length, 1)
  const ship = quiet({ drops: [{ x: 75, y: H / 2, kind: 'power', age: 0 }] })
  step(ship, still, 1 / 60)
  assert.equal(ship.power, 2)
})

test('a bomb clears the sky and a beaten mothership opens the next stage', () => {
  const run = quiet({ shots: [{ x: 200, y: 50, vx: 0, vy: 0 }] })
  run.foes = [foe('dart', 250, 100), foe('boss', 284, 270, { id: 2, hp: 20 })]
  const events = bomb(run, seeded(2))
  assert.equal(run.shots.length, 0)
  assert.equal(run.bombs, 2, 'one spent, one earned from the boss')
  assert.ok(events.some(event => event.type === 'stage'))
  assert.equal(run.stage, 2)
  assert.equal(bomb(quiet({ bombs: 0 })).length, 0)
  const empty = quiet({})
  assert.equal(bomb(empty).length, 0, 'an empty sky keeps the bomb')
  assert.equal(empty.bombs, quiet({}).bombs)
  const later = quiet({ time: 34 })
  step(later, still, 1 / 60)
  assert.ok(bossOf(later)!.x > W, 'the mothership flies in from off screen')
})

/**
 * Fly toward the nearest target's height while keeping clear of anything that
 * will be close in the next half second. A worse pilot looks less often.
 */
function fly(seed: number, every: number, slip: number, weapon: Weapon = 'blaster') {
  const random = seeded(seed)
  const chance = seeded(seed * 77)
  const run = startRun(weapon)
  let move = still
  let time = 0
  for (let frame = 0; !run.over && time < 900; frame++, time += 1 / 60) {
    if (frame % every === 0 && chance() >= slip) {
      const boss = bossOf(run)
      const drop = run.drops.find(item => item.x > 30 && item.x < 260)
      const target = drop ?? boss ?? [...run.foes].filter(item => item.x > run.x + 30 && item.x < W).sort((a, b) => a.x - b.x)[0]
      let best = still
      let score = -Infinity
      for (const dx of [-5, 0, 5]) for (const dy of [-6, -3, 0, 3, 6]) {
        const x = Math.max(18, Math.min(250, run.x + dx * 9))
        const y = Math.max(20, Math.min(H - 20, run.y + dy * 9))
        let value = -Math.abs(y - (target?.y ?? H / 2)) * 0.3 - Math.abs(x - (drop?.x ?? 60)) * 0.1 - (y < 50 || y > H - 50 ? 20 : 0)
        for (const after of [0.08, 0.2, 0.35, 0.5]) {
          for (const shot of run.shots) if (Math.hypot(shot.x + shot.vx * after - x, shot.y + shot.vy * after - y) < 26) value -= 200 / (after + 0.2)
          for (const item of run.foes) {
            const vx = item.kind === 'charger' ? -220 : item.kind === 'boss' || item.kind === 'gunship' ? 0 : -110
            if (Math.hypot(item.x + vx * after - x, item.y - y) < FOES[item.kind].size + 24) value -= 200 / (after + 0.2)
          }
        }
        if (value > score) [best, score] = [{ dx, dy }, value]
      }
      move = best
    }
    step(run, move, 1 / 60, random)
    if (run.shots.filter(shot => Math.hypot(shot.x - run.x, shot.y - run.y) < 70).length > 3) bomb(run, random)
  }
  return { time, score: run.score, stage: run.stage }
}

test('careful flying goes farther than careless flying, and every run ends', () => {
  const seeds = Array.from({ length: 12 }, (_, i) => i + 1)
  const sharp = seeds.map(seed => fly(seed, 4, 0)).sort((a, b) => a.score - b.score)
  const dull = seeds.map(seed => fly(seed, 20, 0.5)).sort((a, b) => a.score - b.score)
  console.log(`Nova Wing: careless ${dull[6]!.time.toFixed(0)}s ${dull[6]!.score} stage ${dull[6]!.stage}, careful ${sharp[6]!.time.toFixed(0)}s ${sharp[6]!.score} stage ${sharp[6]!.stage}, longest ${Math.max(...sharp.map(r => r.time)).toFixed(0)}s`)
  assert.ok(sharp[6]!.score > dull[6]!.score * 1.5)
  assert.ok(sharp.every(run => run.time < 900), 'the pace climbs until the run ends')
  assert.ok(dull[6]!.time > 20)
})

test('refresh restores a flight, and damaged saves are dropped', () => {
  const early = startRun()
  step(early, still, 1 / 60)
  early.shots.push({ x: 300, y: 50, vx: 0, vy: 0 })
  bomb(early)
  saveNova(early)
  assert.equal(loadNova().saved?.bombs, 1)
  const run = quiet({ score: 120 })
  run.foes = [foe('turret', 300, 100)]
  saveNova(run)
  assert.equal(loadNova().saved?.foes[0]!.kind, 'turret')
  storage.set('fag.nova', JSON.stringify({ saved: { ...run, drops: [{ x: 14, y: 24, age: 1, kind: 'unknown' }] } }))
  assert.equal(loadNova().saved, null)
  storage.set('fag.nova', JSON.stringify({ best: 7, saved: { ...run, foes: [{ kind: 'cow' }] } }))
  assert.equal(loadNova().saved, null)
  storage.set('fag.nova', '{')
  assert.equal(loadNova().best, 0)
  saveNova({ ...run, over: true, lives: 0, score: 640 })
  assert.deepEqual([loadNova().best, loadNova().saved], [640, null])
})

test('every weapon can carry a careful pilot past the first bosses', () => {
  for (const weapon of WEAPONS) {
    const runs = Array.from({ length: 12 }, (_, i) => fly(i + 1, 4, 0, weapon)).sort((a, b) => a.stage - b.stage)
    console.log(`Nova Wing with ${weapon}: stages ${runs.map(run => run.stage).join(',')}`)
    assert.ok(runs[6]!.stage >= 3, `${weapon} is too weak`)
  }
})

test('each stage brings a different boss with its own fire', () => {
  const patterns = [1, 2, 3, 4].map(stage => {
    const run = quiet({ stage, safe: 1e6 })
    run.foes = [foe('boss', 284, H / 2, { wait: 0.5 })]
    for (let i = 0; i < 240; i++) step(run, still, 1 / 60, seeded(stage))
    assert.ok(run.shots.length > 0, `boss ${stage} never fires`)
    return `${run.shots.length}:${Math.round(run.foes[0]!.y)}`
  })
  assert.equal(new Set(patterns).size, 4)
})

test('a laser burns through a line and a capsule changes weapon', () => {
  const run = quiet({ weapon: 'laser', cool: 0 })
  run.foes = [foe('dart', 120, run.y, { hp: 1 }), foe('dart', 160, run.y, { id: 2, hp: 1 })]
  for (let i = 0; i < 30; i++) step(run, still, 1 / 60, seeded(3))
  assert.equal(run.foes.length, 0)
  const ship = quiet({ drops: [{ x: 75, y: H / 2, kind: 'seeker', age: 0 }] })
  step(ship, still, 1 / 60)
  assert.equal(ship.weapon, 'seeker')
})
