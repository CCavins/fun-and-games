import { enemyHp, towerStats, upgradeCost, waveSpawns, TOWERS } from '../src/game/balance.ts'
import { PADS, BUILT_PATH, padClearance } from '../src/game/map.ts'
import { callWave, chooseSpec, createRun, placeTower, step, upgradeTower, usePower } from '../src/game/sim.ts'

for (const pad of PADS) {
  const gap = padClearance(pad)
  if (gap < 28) {
    console.error(`Pad ${pad.id} is too close to the path (${gap.toFixed(1)})`)
    process.exitCode = 1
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

// A simple player: fill pads with bolts, then upgrade the weakest tower when gold allows.
const run = createRun()
let guard = 0
while (run.phase !== 'over' && run.wavesCleared < 22 && guard < 60 * 60 * 12) {
  if (run.towers.length < PADS.length && run.gold >= TOWERS.bolt.cost) {
    const open = PADS.find((p) => !run.towers.some((t) => t.padId === p.id))
    if (open) placeTower(run, open.id, open.id % 3 === 0 ? 'cannon' : open.id % 3 === 1 ? 'frost' : 'bolt')
  } else {
    const tower = [...run.towers].sort((a, b) => a.level - b.level)[0]
    if (tower && tower.level >= 3 && !tower.spec) chooseSpec(run, tower.id, TOWERS[tower.kind].specs[0])
    else if (tower && tower.level < 12) upgradeTower(run, tower.id)
  }
  step(run, 1 / 30)
  guard += 1
}

console.log(
  `Scripted run reached wave ${run.wave}, cleared ${run.wavesCleared}, lives ${run.lives}, score ${run.score}, path ${BUILT_PATH.total.toFixed(0)}`,
)
if (run.wavesCleared < 8) {
  console.error('Early difficulty is too steep for a basic build.')
  process.exitCode = 1
}
if (run.wavesCleared >= 22 && run.lives >= 16) {
  console.error('Mid game is too soft: a basic build barely lost lives by wave 22.')
  process.exitCode = 1
}

// Build up the central pads before expanding. Only use earned gold and charges.
const defense = createRun()
const order = [2, 3, 4, 1, 6, 5, 7, 0, 8, 9]
const lineup = ['bolt', 'cannon', 'bolt', 'bolt', 'cannon', 'frost', 'bolt', 'bolt', 'cannon', 'bolt'] as const
for (let frame = 0; frame < 60 * 60 * 45 && defense.phase !== 'over'; frame++) {
  if (frame % 30 === 0) {
    const count = defense.towers.length
    const weakest = defense.towers.toSorted((a, b) => a.level - b.level)[0]
    if (count < order.length && (!weakest || weakest.level >= Math.min(8, count * 2))) {
      placeTower(defense, order[count], lineup[count])
    } else if (weakest.level === 3 && !weakest.spec) {
      chooseSpec(defense, weakest.id, TOWERS[weakest.kind].specs[0])
    } else {
      upgradeTower(defense, weakest.id)
    }
    if (defense.phase === 'prep') callWave(defense)
    usePower(defense, 'overcharge')
  }
  step(defense, 1 / 60)
}
console.log(`Mixed defense reached wave ${defense.wave}, highest level ${Math.max(...defense.towers.map(t => t.level))}`)
if (defense.wavesCleared < 40 || defense.phase !== 'over') {
  console.error('A focused build should reach Lance but eventually fall.')
  process.exitCode = 1
}
