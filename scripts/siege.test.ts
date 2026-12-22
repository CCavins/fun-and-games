import assert from 'node:assert/strict'
import test from 'node:test'
import { BOONS, SHIELD_DELAY, bossFor, wavePreview, waveSpawns } from '../src/game/balance.ts'
import { MAPS, padClearance } from '../src/game/map.ts'
import { callWave, chipIce, chooseBoon, costOf, createRun, enemyPos, maxCharges, placeTower, restoreRun, rhinoState, snapshotRun, statsOf, step, type Enemy, type Run } from '../src/game/sim.ts'

function fight(wave: number, map: 'hollow' | 'frost' | 'amber' = 'hollow'): Run {
  const run = createRun(map, 7)
  run.wave = wave
  run.wavesCleared = wave - 1
  run.boons = Array.from({ length: Math.floor((wave - 1) / 5) }, () => 'repairs' as const)
  run.lives = 999
  callWave(run)
  return run
}

function until(run: Run, done: () => boolean, seconds = 120): void {
  for (let i = 0; i < seconds * 60 && !done(); i++) step(run, 1 / 60)
  assert.ok(done(), 'it never happened')
}

const find = (run: Run, kind: Enemy['kind']) => run.enemies.find(e => e.alive && e.kind === kind)!

test('every map has ten clear pads, and routes that share a gate and a keep', () => {
  for (const map of MAPS) {
    assert.equal(map.pads.length, 10)
    for (const pad of map.pads) {
      assert.ok(padClearance(pad, map.road) >= 28, `${map.name} ${pad.id}`)
      for (const other of map.pads) if (other !== pad) assert.ok(Math.hypot(pad.x - other.x, pad.y - other.y) >= 44, `${map.name} pads ${pad.id} and ${other.id}`)
    }
    const [road, air] = [map.road.segs, map.air.segs]
    assert.deepEqual([air[0].ax, air.at(-1)!.bx, air.at(-1)!.by], [road[0].ax, road.at(-1)!.bx, road.at(-1)!.by])
    assert.ok(map.air.total < map.road.total)
  }
})

test('shields soak damage and grow back when left alone', () => {
  const run = fight(14)
  until(run, () => Boolean(find(run, 'shielded')))
  const goblin = find(run, 'shielded')
  assert.ok(goblin.shield! > 0)
  goblin.shield = 1
  goblin.hitAt = run.time
  for (let i = 0; i < 60; i++) step(run, 1 / 60)
  assert.equal(goblin.shield, 1)
  for (let i = 0; i < SHIELD_DELAY * 60 + 60; i++) step(run, 1 / 60)
  assert.ok(goblin.shield! > 1)
})

test('a slime splits in two, and the wave waits for both halves', () => {
  const run = fight(17)
  placeTower(run, 0, 'bolt')
  until(run, () => run.spawnIndex === run.spawnQueue.length)
  const slime = find(run, 'slime') ?? run.enemies[0]
  slime.kind = 'slime'
  run.enemies = [slime]
  slime.hp = 0.1
  slime.burnDps = 50
  slime.burnUntil = run.time + 1
  slime.alive = true
  step(run, 1 / 60)
  assert.equal(slime.alive, false)
  assert.equal(run.enemies.filter(e => e.alive && e.kind === 'slimelet').length, 2)
  assert.equal(run.phase, 'wave')
})

test('bosses take turns, and each uses its own power', () => {
  assert.deepEqual([10, 20, 30, 40].map(wave => bossFor(wave)), ['warlord', 'queen', 'rhino', 'warlord'])

  const horde = fight(10)
  until(horde, () => horde.spawnIndex === horde.spawnQueue.length)
  const before = horde.enemies.length
  until(horde, () => horde.enemies.filter(e => e.kind === 'grunt' && e.gold === 1).length === 3)
  assert.equal(horde.enemies.length, before + 3)

  const ice = fight(20)
  ice.gold = 9999
  for (const pad of ice.map.pads) placeTower(ice, pad.id, 'frost')
  until(ice, () => ice.towers.some(t => (t.frozenUntil ?? 0) > ice.time))
  const tower = ice.towers.find(t => (t.frozenUntil ?? 0) > ice.time)!
  const wait = tower.cooldown
  step(ice, 1 / 60)
  assert.equal(tower.cooldown, wait)
  for (let i = 0; i < 4; i++) chipIce(ice, tower)
  assert.equal(chipIce(ice, tower), false)

  const charge = fight(30)
  until(charge, () => charge.enemies.some(e => rhinoState(e, charge.time) === 'charge'))
  const rhino = find(charge, 'boss')
  rhino.stunUntil = charge.time + 9
  const from = rhino.dist
  step(charge, 1 / 60)
  assert.ok(rhino.dist - from > rhino.speed * 2 / 60)
})

test('every fifth wave offers three upgrades and waits for a pick', () => {
  const run = createRun('hollow', 3)
  run.wavesCleared = 5
  run.wave = 6
  step(run, 1 / 60)
  assert.equal(new Set(run.offer).size, 3)
  const clock = run.countdown
  for (let i = 0; i < 600; i++) step(run, 1 / 60)
  assert.equal(run.countdown, clock)
  assert.equal(callWave(run), false)
  assert.equal(chooseBoon(run, (Object.keys(BOONS) as (keyof typeof BOONS)[]).find(id => !run.offer.includes(id))!), false)
  assert.ok(chooseBoon(run, run.offer[1]))
  step(run, 1 / 60)
  assert.deepEqual([run.offer.length, run.boons.length], [0, 1])
  assert.ok(callWave(run))
})

test('upgrades change damage, range, speed, prices, charges and lives', () => {
  const run = createRun('hollow', 1)
  placeTower(run, 0, 'bolt')
  const tower = run.towers[0]
  const [plain, cost, lives] = [statsOf(run, tower), costOf(run, tower), run.lives]
  for (const id of ['might', 'reach', 'haste', 'mason', 'reserve', 'repairs'] as const) {
    run.offer = [id]
    assert.ok(chooseBoon(run, id))
  }
  const now = statsOf(run, tower)
  assert.ok(now.damage > plain.damage && now.range > plain.range && now.cooldown < plain.cooldown)
  assert.ok(costOf(run, tower) < cost)
  assert.equal(maxCharges(run), 4)
  assert.equal(run.lives, lives + 5)
})

test('the preview matches the wave', () => {
  for (const wave of [1, 9, 20, 26]) {
    assert.equal(wavePreview(wave).reduce((sum, { count }) => sum + count, 0), waveSpawns(wave).length)
  }
})

test('saves keep the map, upgrades and offer', () => {
  const run = createRun('amber', 5)
  run.wavesCleared = 10
  run.wave = 11
  run.boons = ['might']
  step(run, 1 / 60)
  const back = restoreRun(JSON.parse(JSON.stringify(snapshotRun(run))))!
  assert.equal(back.map.id, 'amber')
  assert.deepEqual([back.boons, back.offer, back.seed], [run.boons, run.offer, run.seed])
})

test('runs saved before maps and upgrades still load', () => {
  const run = fight(12)
  until(run, () => run.enemies.some(e => e.alive && e.kind === 'flyer' && e.dist > 40))
  const { map, seed, boons, offer, ...old } = JSON.parse(JSON.stringify(snapshotRun(run)))
  assert.ok(map && seed && boons && offer)
  const bat = old.enemies.find((e: Enemy) => e.kind === 'flyer')
  bat.dist = run.map.road.total / 2
  const back = restoreRun(old)!
  assert.equal(back.map.id, 'hollow')
  const same = back.enemies.find(e => e.id === bat.id)!
  assert.ok(Math.abs(same.dist - back.map.air.total / 2) < 0.01)
  assert.ok(Number.isFinite(enemyPos(back, same).x))
  // It is owed two upgrades, handed out one at a time between waves.
  back.phase = 'prep'
  back.countdown = 5
  back.enemies = []
  for (let i = 0; i < 2; i++) {
    step(back, 1 / 60)
    assert.ok(chooseBoon(back, back.offer[0]))
  }
  step(back, 1 / 60)
  assert.equal(back.offer.length, 0)
})
