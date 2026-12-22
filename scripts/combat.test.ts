import assert from 'node:assert/strict'
import test from 'node:test'
import { MAX_LEVEL, MAX_MINES, TOWER_ORDER, towerStats, upgradeCost, waveSpawns } from '../src/game/balance.ts'
import { callWave, createRun, placeMine, placeTower, restoreRun, snapshotRun, step, usePower } from '../src/game/sim.ts'

function encounter() {
  const run = createRun()
  placeTower(run, 0, 'frost')
  callWave(run)
  for (let i = 0; i < 65; i++) step(run, 1 / 60)
  return run
}

test('upgrades preserve tower roles and get progressively more expensive', () => {
  for (const kind of TOWER_ORDER) {
    for (let level = 2; level <= MAX_LEVEL; level++) {
      const stats = towerStats(kind, level, null)
      assert.equal(stats.splash > 0, kind === 'cannon' || kind === 'flame')
      if (level < MAX_LEVEL) assert.ok(upgradeCost(kind, level) > upgradeCost(kind, level - 1))
    }
  }
})

test('strong priority targets the healthier enemy; in-flight frost survives refresh', () => {
  const run = encounter()
  const tower = run.towers[0]
  tower.level = 3
  tower.spec = 'deep'
  tower.priority = 'strong'
  tower.cooldown = 0
  step(run, 1 / 60)
  assert.equal(run.projectiles[0].targetId, run.enemies[1].id)
  const resumed = restoreRun(structuredClone(snapshotRun(run)))!
  for (let i = 0; i < 14; i++) step(resumed, 1 / 60)
  assert.equal(resumed.enemies[1].slowFactor, 0.38)
  const old = snapshotRun(run)
  delete old.projectiles
  assert.deepEqual(restoreRun(old)?.projectiles, [])
})

test('no charge wasted on empty waves or overlapping activations', () => {
  const prep = createRun()
  assert.equal(usePower(prep, 'nova'), false)
  assert.equal(usePower(prep, 'overcharge'), false)
  assert.equal(prep.charges, 1)
  const run = encounter()
  run.charges = 3
  assert.ok(usePower(run, 'overcharge'))
  assert.ok(usePower(run, 'nova'))
  assert.equal(usePower(run, 'nova'), false)
  run.time += 7
  assert.equal(usePower(run, 'overcharge'), false)
  assert.equal(run.charges, 1)
  step(run, 1 / 60)
  assert.equal(run.enemies[0].slowFactor, 1)
})

test('mines only cost a charge on placement and respect the cap', () => {
  const run = createRun()
  for (let i = 0; i < MAX_MINES; i++) {
    run.charges = 1
    assert.ok(usePower(run, 'mine'))
    assert.equal(placeMine(run, 0, 0), false)
    assert.ok(placeMine(run, 72, 60 + i * 16))
    assert.equal(run.charges, 0)
  }
  run.charges = 1
  assert.equal(usePower(run, 'mine'), false)
})

test('later waves mix enemy types instead of sending them in blocks', () => {
  for (const wave of [8, 14, 23]) {
    const kinds = waveSpawns(wave).map(spawn => spawn.kind)
    const switches = kinds.filter((kind, i) => i && kind !== kinds[i - 1]).length
    assert.ok(switches >= new Set(kinds).size * 2, `wave ${wave} switched ${switches} times`)
  }
})
