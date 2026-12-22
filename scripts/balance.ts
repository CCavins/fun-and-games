import { enemyHp, towerStats, upgradeCost, waveSpawns, TOWERS } from '../src/game/balance.ts'
import { MAPS, padClearance, pointAt, type GameMap } from '../src/game/map.ts'
import { chipIce, chooseBoon, chooseSpec, callWave, createRun, placeTower, step, upgradeTower, usePower, type Run } from '../src/game/sim.ts'

for (const map of MAPS) {
  for (const pad of map.pads) {
    const gap = padClearance(pad, map.road)
    if (gap < 28) {
      console.error(`${map.name} pad ${pad.id} is too close to the path (${gap.toFixed(1)})`)
      process.exitCode = 1
    }
  }
}

function dps(kind: keyof typeof TOWERS, level: number): number {
  const stats = towerStats(kind, level, null)
  return stats.damage / stats.cooldown
}

console.log('Bolt DPS by level', [1, 2, 3, 4, 8].map((lv) => dps('bolt', lv).toFixed(1)).join(' / '))
console.log('Longbow range', towerStats('longbow', 1, null).range, 'damage', towerStats('longbow', 1, null).damage)
console.log('Upgrade costs bolt', [1, 2, 7, 8, 12, 20].map((lv) => `${lv}->${upgradeCost('bolt', lv)}`).join(' / '))

for (const wave of [1, 5, 10, 15, 20, 30]) {
  const grunt = enemyHp('grunt', wave)
  const count = waveSpawns(wave).length
  const boltNeed = grunt / Math.max(1, dps('bolt', wave < 6 ? 1 : wave < 12 ? 2 : 3))
  console.log(
    `Wave ${wave}: ${count} foes, grunt hp ${grunt}, boss hp ${wave % 10 === 0 ? enemyHp('boss', wave) : '-'}, seconds for one bolt ${boltNeed.toFixed(2)}`,
  )
}

/** Pads that see the most road come first. */
function bestPads(map: GameMap): number[] {
  const cover = map.pads.map(pad => {
    let seen = 0
    for (let d = 0; d < map.road.total; d += 6) {
      const p = pointAt(map.road, d)
      if (Math.hypot(p.x - pad.x, p.y - pad.y) < 90) seen++
    }
    return { id: pad.id, seen }
  })
  return cover.sort((a, b) => b.seen - a.seen).map(pad => pad.id)
}

// A simple player: fill pads in order, then upgrade the weakest tower. Takes any upgrade.
function basic(map: GameMap, seed: number): Run {
  const run = createRun(map.id, seed)
  for (let guard = 0; run.phase !== 'over' && run.wavesCleared < 40 && guard < 60 * 60 * 12; guard++) {
    if (run.offer.length) chooseBoon(run, run.offer[0])
    if (run.towers.length < map.pads.length && run.gold >= TOWERS.bolt.cost) {
      const open = map.pads.find(p => !run.towers.some(t => t.padId === p.id))!
      placeTower(run, open.id, open.id % 3 === 0 ? 'cannon' : open.id % 3 === 1 ? 'frost' : 'bolt')
    } else {
      const tower = [...run.towers].sort((a, b) => a.level - b.level)[0]
      if (tower && tower.level >= 3 && !tower.spec) chooseSpec(run, tower.id, TOWERS[tower.kind].specs[0])
      else if (tower && tower.level < 12) upgradeTower(run, tower.id)
    }
    step(run, 1 / 30)
  }
  return run
}

// A focused player: best pads first, waves called early, Rush on cooldown, damage upgrades preferred.
const lineup = ['bolt', 'cannon', 'bolt', 'bolt', 'cannon', 'frost', 'bolt', 'bolt', 'cannon', 'bolt'] as const
const wants = ['might', 'haste', 'reach', 'bounty', 'mason', 'chill', 'battery']
function focused(map: GameMap, seed: number): Run {
  const run = createRun(map.id, seed)
  const order = bestPads(map)
  for (let frame = 0; frame < 60 * 60 * 60 && run.phase !== 'over'; frame++) {
    if (frame % 30 === 0) {
      if (run.offer.length) chooseBoon(run, run.offer.toSorted((a, b) => (wants.indexOf(a) + 99) % 99 - (wants.indexOf(b) + 99) % 99)[0])
      const count = run.towers.length
      const weakest = run.towers.toSorted((a, b) => a.level - b.level)[0]
      if (count < order.length && (!weakest || weakest.level >= Math.min(8, count * 2))) placeTower(run, order[count], lineup[count])
      else if (weakest.level === 3 && !weakest.spec) chooseSpec(run, weakest.id, TOWERS[weakest.kind].specs[0])
      else upgradeTower(run, weakest.id)
      for (const tower of run.towers) chipIce(run, tower)
      if (run.phase === 'prep') callWave(run)
      usePower(run, 'overcharge')
    }
    step(run, 1 / 60)
  }
  return run
}

const median = (list: number[]) => list.toSorted((a, b) => a - b)[Math.floor(list.length / 2)]
for (const map of MAPS) {
  const seeds = [1, 2, 3, 4, 5]
  const plain = seeds.map(seed => basic(map, seed))
  const strong = seeds.map(seed => focused(map, seed))
  const show = (runs: Run[]) => runs.map(run => `${run.wavesCleared} (${run.score})`).join(', ')
  console.log(`${map.name}: road ${map.road.total.toFixed(0)}, air ${map.air.total.toFixed(0)}\n  basic   ${show(plain)}\n  focused ${show(strong)} in ${Math.round(median(strong.map(run => run.time)) / 60)} min`)
  const low = median(plain.map(run => run.wavesCleared))
  const high = median(strong.map(run => run.wavesCleared))
  if (low < 8) fail(`${map.name}: too steep for a basic build.`)
  if (low > 30) fail(`${map.name}: a basic build should not cruise past wave 30.`)
  if (high < 40) fail(`${map.name}: a focused build should reach Lance.`)
  if (strong.some(run => run.phase !== 'over')) fail(`${map.name}: every run should end.`)
}

function fail(message: string): void {
  console.error(message)
  process.exitCode = 1
}
