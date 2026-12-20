import { enemyHp, towerStats, upgradeCost, waveSpawns, TOWERS } from '../src/game/balance.ts'
import { PADS, BUILT_PATH, padClearance } from '../src/game/map.ts'
import { chooseSpec, createRun, placeTower, step, upgradeTower } from '../src/game/sim.ts'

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
