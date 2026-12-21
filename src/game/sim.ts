import {
  ENEMIES,
  CHARGE_SECONDS,
  MAX_CHARGES,
  MAX_LEVEL,
  MAX_MINES,
  NOVA_COOLDOWN,
  NOVA_SECONDS,
  RUSH_SECONDS,
  SELL_RATIO,
  START_GOLD,
  START_LIVES,
  TOWERS,
  TOWER_UNLOCK,
  enemyGold,
  enemyHp,
  scoreFor,
  speedScale,
  towerStats,
  towerUnlocked,
  upgradeCost,
  waveClearBonus,
  waveSpawns,
  type EnemyKind,
  type Spawn,
  type PowerId,
  type SpecId,
  type TowerKind,
  type TowerStats,
} from './balance.ts'
import { BUILT_PATH, PADS, closestPathDist, pointAt, type Pad } from './map.ts'

export interface Enemy {
  id: number
  kind: EnemyKind
  hp: number
  maxHp: number
  dist: number
  speed: number
  radius: number
  gold: number
  leak: number
  armor: number
  flying: boolean
  slowUntil: number
  slowFactor: number
  novaUntil?: number
  stunUntil: number
  burnUntil: number
  burnDps: number
  hitFlash: number
  born: number
  alive: boolean
}

export interface Tower {
  id: number
  padId: number
  kind: TowerKind
  level: number
  spec: SpecId | null
  priority?: 'first' | 'strong'
  cooldown: number
  spent: number
  angle: number
  recoil: number
}

export interface Projectile {
  id: number
  x: number
  y: number
  targetId: number
  speed: number
  damage: number
  splash: number
  slow: number
  slowTime: number
  armorPierce: number
  shatter: number
  hunter: boolean
  siege: boolean
  burn: number
  burnTime: number
  kind: TowerKind
  ttl: number
}

export interface Mine {
  id: number
  dist: number
  x: number
  y: number
}

export interface Beam {
  x1: number
  y1: number
  x2: number
  y2: number
  life: number
  color: string
}

export interface Burst {
  x: number
  y: number
  life: number
  max: number
  color: string
  size: number
}

export interface FloatText {
  x: number
  y: number
  text: string
  life: number
  color: string
}

export interface Run {
  time: number
  gold: number
  lives: number
  wave: number
  wavesCleared: number
  kills: number
  score: number
  phase: 'prep' | 'wave' | 'over'
  countdown: number
  spawnQueue: Spawn[]
  spawnIndex: number
  waveClock: number
  enemies: Enemy[]
  towers: Tower[]
  projectiles: Projectile[]
  beams: Beam[]
  bursts: Burst[]
  floats: FloatText[]
  nextId: number
  shake: number
  banner: string
  bannerLife: number
  calledEarly: boolean
  shots: number
  burstPool: Burst[]
  charges: number
  chargeClock: number
  overchargeUntil: number
  novaReadyAt: number
  mines: Mine[]
  mineMode: boolean
}

const PATH = BUILT_PATH

export function createRun(): Run {
  return {
    time: 0,
    gold: START_GOLD,
    lives: START_LIVES,
    wave: 1,
    wavesCleared: 0,
    kills: 0,
    score: 0,
    phase: 'prep',
    countdown: 12,
    spawnQueue: [],
    spawnIndex: 0,
    waveClock: 0,
    enemies: [],
    towers: [],
    projectiles: [],
    beams: [],
    bursts: [],
    floats: [],
    nextId: 1,
    shake: 0,
    banner: 'Wave 1',
    bannerLife: 1.6,
    calledEarly: false,
    shots: 0,
    burstPool: [],
    charges: 1,
    chargeClock: 0,
    overchargeUntil: 0,
    novaReadyAt: 0,
    mines: [],
    mineMode: false,
  }
}

export function padById(id: number): Pad | undefined {
  return PADS.find((p) => p.id === id)
}

export function towerOnPad(run: Run, padId: number): Tower | undefined {
  return run.towers.find((t) => t.padId === padId)
}

export function statsOf(tower: Tower): TowerStats {
  return towerStats(tower.kind, tower.level, tower.spec)
}

export function placeTower(run: Run, padId: number, kind: TowerKind): boolean {
  if (run.phase === 'over') return false
  if (towerOnPad(run, padId)) return false
  if (!padById(padId)) return false
  const cost = TOWERS[kind].cost
  if (!towerUnlocked(kind, run.wavesCleared)) return false
  if (run.gold < cost) return false
  run.gold -= cost
  run.towers.push({
    id: run.nextId++,
    padId,
    kind,
    level: 1,
    spec: null,
    cooldown: 0.15,
    spent: cost,
    angle: -Math.PI / 2,
    recoil: 0,
  })
  return true
}

export function upgradeTower(run: Run, towerId: number): boolean {
  const tower = run.towers.find((t) => t.id === towerId)
  if (!tower || run.phase === 'over') return false
  if (tower.level >= MAX_LEVEL) return false
  if (tower.level === 3 && !tower.spec) return false
  const cost = upgradeCost(tower.kind, tower.level)
  if (run.gold < cost) return false
  run.gold -= cost
  tower.spent += cost
  tower.level += 1
  return true
}

export function chooseSpec(run: Run, towerId: number, spec: SpecId): boolean {
  const tower = run.towers.find((t) => t.id === towerId)
  if (!tower || run.phase === 'over') return false
  if (tower.level < 3 || tower.spec) return false
  const allowed = TOWERS[tower.kind].specs
  if (spec !== allowed[0] && spec !== allowed[1]) return false
  tower.spec = spec
  return true
}

export function sellTower(run: Run, towerId: number): boolean {
  const index = run.towers.findIndex((t) => t.id === towerId)
  if (index < 0 || run.phase === 'over') return false
  const tower = run.towers[index]
  run.gold += Math.round(tower.spent * SELL_RATIO)
  run.towers.splice(index, 1)
  return true
}

export function canUsePower(run: Run, power: PowerId): boolean {
  if (run.phase === 'over' || run.charges < 1) return false
  if (power === 'mine') return run.mines.length < MAX_MINES
  if (!run.enemies.some(e => e.alive)) return false
  if (power === 'overcharge') return run.towers.length > 0 && run.time >= run.overchargeUntil
  return run.time >= run.novaReadyAt
}

export function usePower(run: Run, power: PowerId): boolean {
  if (!canUsePower(run, power)) return false
  if (power === 'mine') {
    run.mineMode = !run.mineMode
    return true
  }
  run.charges -= 1
  run.mineMode = false
  if (power === 'overcharge') {
    run.overchargeUntil = run.time + RUSH_SECONDS
    run.banner = 'Rush: towers fire faster'
    run.bannerLife = 1.2
  } else {
    for (const enemy of run.enemies) {
      if (!enemy.alive) continue
      enemy.novaUntil = run.time + NOVA_SECONDS
    }
    run.novaReadyAt = run.time + NOVA_COOLDOWN
    run.banner = 'Nova: all enemies slowed'
    run.bannerLife = 1.2
  }
  return true
}

export function placeMine(run: Run, x: number, y: number): boolean {
  if (!run.mineMode || run.charges < 1 || run.phase === 'over') return false
  const hit = closestPathDist(x, y)
  if (hit.gap > 34) return false
  if (run.mines.length >= MAX_MINES) return false
  const p = pointAt(PATH, hit.dist)
  run.mines.push({ id: run.nextId++, dist: hit.dist, x: p.x, y: p.y })
  run.charges -= 1
  run.mineMode = false
  return true
}

export function callWave(run: Run): boolean {
  if (run.phase !== 'prep' || run.countdown <= 0) return false
  const bonus = Math.ceil(run.countdown * 5)
  run.gold += bonus
  run.calledEarly = true
  beginWave(run)
  return true
}

function beginWave(run: Run): void {
  run.phase = 'wave'
  run.spawnQueue = waveSpawns(run.wave)
  run.spawnIndex = 0
  run.waveClock = 0
  run.countdown = 0
  run.banner = run.wave % 10 === 0 ? `Boss wave ${run.wave}` : `Wave ${run.wave}`
  run.bannerLife = 1.5
}

function refreshScore(run: Run): void {
  run.score = scoreFor(run.wavesCleared, run.kills, run.phase === 'over' ? run.lives : 0)
}

export function step(run: Run, dt: number): void {
  if (run.phase === 'over') {
    decayFx(run, dt)
    return
  }

  run.time += dt
  run.shake = Math.max(0, run.shake - dt * 8)
  run.bannerLife = Math.max(0, run.bannerLife - dt)
  run.chargeClock += dt
  if (run.chargeClock >= CHARGE_SECONDS && run.charges < MAX_CHARGES) {
    run.chargeClock = 0
    run.charges += 1
  } else if (run.charges >= MAX_CHARGES) {
    run.chargeClock = 0
  }

  if (run.phase === 'prep') {
    run.countdown -= dt
    if (run.countdown <= 0) beginWave(run)
  }

  if (run.phase === 'wave') {
    run.waveClock += dt
    while (run.spawnIndex < run.spawnQueue.length && run.spawnQueue[run.spawnIndex].at <= run.waveClock) {
      spawnEnemy(run, run.spawnQueue[run.spawnIndex].kind)
      run.spawnIndex += 1
    }
  }

  moveEnemies(run, dt)
  triggerMines(run)
  healEnemies(run, dt)
  fireTowers(run, dt)
  moveProjectiles(run, dt)
  decayFx(run, dt)

  if (run.lives <= 0) {
    run.lives = 0
    run.phase = 'over'
    run.banner = 'The keep fell'
    run.bannerLife = 2
    refreshScore(run)
    return
  }

  const spawningDone = run.phase === 'wave' && run.spawnIndex >= run.spawnQueue.length
  const fieldClear = run.enemies.every((e) => !e.alive)
  if (spawningDone && fieldClear) {
    run.wavesCleared = run.wave
    run.gold += waveClearBonus(run.wave)
    run.wave += 1
    run.phase = 'prep'
    run.countdown = 10
    run.calledEarly = false
    run.enemies = []
    run.projectiles = []
    const unlocked = (Object.keys(TOWERS) as TowerKind[]).find((kind) => TOWER_UNLOCK[kind] === run.wavesCleared)
    if (unlocked) {
      run.banner = `${TOWERS[unlocked].name} unlocked`
      run.bannerLife = 1.8
    }
    refreshScore(run)
  } else {
    refreshScore(run)
  }
}

function spawnEnemy(run: Run, kind: EnemyKind): void {
  const def = ENEMIES[kind]
  const hp = enemyHp(kind, run.wave)
  run.enemies.push({
    id: run.nextId++,
    kind,
    hp,
    maxHp: hp,
    dist: 0,
    speed: def.speed * speedScale(run.wave),
    radius: def.radius,
    gold: enemyGold(kind, run.wave),
    leak: def.leak,
    armor: def.armor,
    flying: def.flying,
    slowUntil: 0,
    slowFactor: 1,
    stunUntil: 0,
    burnUntil: 0,
    burnDps: 0,
    hitFlash: 0,
    born: run.time,
    alive: true,
  })
  if (kind === 'boss') {
    run.banner = 'Boss incoming'
    run.bannerLife = 1.8
    run.shake = Math.min(1, run.shake + 0.35)
  }
}

function enemyPos(enemy: Enemy): { x: number; y: number } {
  const p = pointAt(PATH, enemy.dist)
  if (enemy.flying) return { x: p.x, y: p.y - 8 }
  return p
}

function moveEnemies(run: Run, dt: number): void {
  for (const enemy of run.enemies) {
    if (!enemy.alive) continue
    enemy.hitFlash = Math.max(0, enemy.hitFlash - dt)
    if (run.time >= enemy.slowUntil) enemy.slowFactor = 1
    let factor = enemy.slowFactor
    if (run.time < enemy.stunUntil) factor = 0
    else if (run.time < (enemy.novaUntil ?? 0)) factor = Math.min(factor, 0.4)
    if (run.time < (enemy.burnUntil ?? 0)) {
      applyDamage(run, enemy, (enemy.burnDps ?? 0) * dt, 0, 0, true, true)
      if (!enemy.alive) continue
    }
    enemy.dist += enemy.speed * factor * dt
    if (enemy.dist >= PATH.total) {
      enemy.alive = false
      run.lives -= enemy.leak
      run.shake = Math.min(1, run.shake + 0.45)
      const end = pointAt(PATH, PATH.total)
      pushBurst(run, end.x, end.y, '#ff6b5a', 16)
    }
  }
}

function triggerMines(run: Run): void {
  if (run.mines.length === 0) return
  const kept: Mine[] = []
  for (const mine of run.mines) {
    let hit = false
    for (const enemy of run.enemies) {
      if (!enemy.alive || enemy.flying) continue
      if (Math.abs(enemy.dist - mine.dist) > 16) continue
      hit = true
      break
    }
    if (!hit) {
      kept.push(mine)
      continue
    }
    const damage = Math.max(34 + run.wave * 5, enemyHp('grunt', run.wave))
    for (const enemy of run.enemies) {
      if (!enemy.alive || enemy.flying) continue
      if (Math.abs(enemy.dist - mine.dist) > 42) continue
      applyDamage(run, enemy, damage, 0.2, 0, true)
    }
    pushBurst(run, mine.x, mine.y, '#f0c27a', 28)
    run.shake = Math.min(1, run.shake + 0.2)
  }
  run.mines = kept
}

function healEnemies(run: Run, dt: number): void {
  const healers = run.enemies.filter((e) => e.alive && e.kind === 'healer')
  if (healers.length === 0) return
  const rate = 7 + run.wave * 0.15
  for (const healer of healers) {
    const origin = enemyPos(healer)
    for (const other of run.enemies) {
      if (!other.alive || other.id === healer.id) continue
      const p = enemyPos(other)
      if (Math.hypot(p.x - origin.x, p.y - origin.y) <= 46) {
        other.hp = Math.min(other.maxHp, other.hp + rate * dt)
      }
    }
  }
}

function fireTowers(run: Run, dt: number): void {
  for (const tower of run.towers) {
    tower.cooldown -= dt * (run.time < run.overchargeUntil ? 1.4 : 1)
    tower.recoil = Math.max(0, tower.recoil - dt * 6)
    const pad = padById(tower.padId)
    if (!pad) continue
    const stats = statsOf(tower)
    const target = pickTarget(run, pad.x, pad.y, stats.range, tower.priority)
    if (target) {
      const p = enemyPos(target)
      tower.angle = Math.atan2(p.y - pad.y, p.x - pad.x)
    }
    if (tower.cooldown > 0 || !target) continue
    tower.cooldown = stats.cooldown
    tower.recoil = 1
    run.shots += 1
    if (tower.kind === 'arc') {
      fireArc(run, tower, pad, stats, target)
    } else {
      run.projectiles.push({
        id: run.nextId++,
        x: pad.x,
        y: pad.y,
        targetId: target.id,
        speed: stats.projectileSpeed,
        damage: stats.damage,
        splash: stats.splash,
        slow: stats.slow,
        slowTime: stats.slowTime,
        armorPierce: stats.armorPierce,
        shatter: stats.shatter,
        hunter: tower.spec === 'hunter',
        siege: tower.spec === 'siege',
        burn: tower.kind === 'flame' ? stats.damage * (tower.spec === 'blaze' ? 0.7 : 0.4) : 0,
        burnTime: tower.spec === 'blaze' ? 3.6 : 2.4,
        kind: tower.kind,
        ttl: 1.6,
      })
    }
  }
}

function pickTarget(run: Run, x: number, y: number, range: number, priority: Tower['priority']): Enemy | null {
  let best: Enemy | null = null
  for (const enemy of run.enemies) {
    if (!enemy.alive) continue
    const p = enemyPos(enemy)
    if (Math.hypot(p.x - x, p.y - y) > range) continue
    if (!best || (priority === 'strong' && enemy.hp !== best.hp
      ? enemy.hp > best.hp
      : enemy.dist > best.dist)) best = enemy
  }
  return best
}

function fireArc(run: Run, tower: Tower, pad: Pad, stats: TowerStats, first: Enemy): void {
  const hit = new Set<number>()
  let current: Enemy | null = first
  let fromX = pad.x
  let fromY = pad.y
  let jumps = 0
  const maxJumps = stats.chains + 1
  while (current && jumps < maxJumps) {
    const p = enemyPos(current)
    run.beams.push({
      x1: fromX,
      y1: fromY,
      x2: p.x,
      y2: p.y,
      life: 0.14,
      color: TOWERS[tower.kind].color,
    })
    applyDamage(run, current, stats.damage * Math.pow(0.86, jumps), 0, stats.shatter, false)
    if (stats.stunChance > 0 && Math.random() < stats.stunChance) {
      current.stunUntil = run.time + 0.4
    }
    hit.add(current.id)
    fromX = p.x
    fromY = p.y
    jumps += 1
    current = nextChain(run, current, stats.chainRange, hit)
  }
}

function nextChain(run: Run, from: Enemy, range: number, hit: Set<number>): Enemy | null {
  const origin = enemyPos(from)
  let best: Enemy | null = null
  let bestD = range
  for (const enemy of run.enemies) {
    if (!enemy.alive || hit.has(enemy.id)) continue
    const p = enemyPos(enemy)
    const d = Math.hypot(p.x - origin.x, p.y - origin.y)
    if (d <= bestD) {
      best = enemy
      bestD = d
    }
  }
  return best
}

function moveProjectiles(run: Run, dt: number): void {
  for (const shot of run.projectiles) {
    shot.ttl -= dt
    const target = run.enemies.find((e) => e.id === shot.targetId && e.alive)
    if (!target || shot.ttl <= 0) {
      shot.ttl = 0
      continue
    }
    const p = enemyPos(target)
    const dx = p.x - shot.x
    const dy = p.y - shot.y
    const dist = Math.hypot(dx, dy)
    const stepLen = shot.speed * dt
    if (dist <= stepLen + target.radius) {
      shot.x = p.x
      shot.y = p.y
      impact(run, shot, target)
      shot.ttl = 0
    } else {
      shot.x += (dx / dist) * stepLen
      shot.y += (dy / dist) * stepLen
    }
  }
  run.projectiles = run.projectiles.filter((s) => s.ttl > 0)
}

function impact(run: Run, shot: Projectile, target: Enemy): void {
  if (shot.splash > 0) {
    const origin = enemyPos(target)
    for (const enemy of run.enemies) {
      if (!enemy.alive) continue
      const p = enemyPos(enemy)
      if (Math.hypot(p.x - origin.x, p.y - origin.y) > shot.splash + enemy.radius) continue
      let dmg = enemy.id === target.id ? shot.damage : shot.damage * 0.72
      if (enemy.kind === 'armored') dmg *= 0.62
      if (enemy.flying) dmg *= 0.5
      applyDamage(run, enemy, dmg, shot.armorPierce, shot.shatter, true)
      if (shot.burn > 0 && enemy.alive) {
        enemy.burnDps = Math.max(enemy.burnUntil > run.time ? enemy.burnDps : 0, shot.burn)
        enemy.burnUntil = Math.max(enemy.burnUntil ?? 0, run.time + shot.burnTime)
      }
    }
    pushBurst(run, origin.x, origin.y, shot.kind === 'flame' ? '#ff8a4c' : '#ef7a4a', shot.splash)
  } else {
    let damage = shot.damage
    if (shot.hunter && (target.kind === 'boss' || target.kind === 'armored')) damage *= 1.45
    if (shot.siege && target.kind === 'boss') damage *= 1.5
    applyDamage(run, target, damage, shot.armorPierce, shot.shatter, false)
    if (shot.slow > 0 && target.alive) {
      target.slowFactor = Math.min(target.slowFactor, 1 - shot.slow)
      target.slowUntil = Math.max(target.slowUntil, run.time + shot.slowTime)
    }
  }
}

function applyDamage(
  run: Run,
  enemy: Enemy,
  raw: number,
  armorPierce: number,
  shatter: number,
  splash: boolean,
  quiet = false,
): void {
  if (!enemy.alive) return
  let damage = raw
  const armor = Math.max(0, enemy.armor - armorPierce)
  damage *= 1 - armor
  if (shatter > 0 && isSlowed(enemy, run.time)) damage *= 1 + shatter
  else if (isShattered(run, enemy)) damage *= 1.28
  enemy.hp -= damage
  if (!quiet) {
    enemy.hitFlash = 0.08
    if (enemy.kind === 'boss') run.shake = Math.min(1, run.shake + 0.08)
  }
  if (!quiet && run.floats.length < 28) {
    const p = enemyPos(enemy)
    run.floats.push({
      x: p.x,
      y: p.y - enemy.radius,
      text: String(Math.max(1, Math.round(damage))),
      life: 0.55,
      color: splash ? '#ffd0b0' : '#fff6e8',
    })
  }
  if (enemy.hp <= 0) {
    enemy.alive = false
    enemy.hp = 0
    run.kills += 1
    run.gold += enemy.gold
    const p = enemyPos(enemy)
    pushBurst(run, p.x, p.y, enemy.kind === 'boss' ? '#ffd27a' : '#f3e6d4', enemy.radius + 6)
  }
}

export function isSlowed(enemy: Enemy, time: number): boolean {
  return time < enemy.slowUntil || time < (enemy.novaUntil ?? 0)
}

function isShattered(run: Run, enemy: Enemy): boolean {
  if (!isSlowed(enemy, run.time)) return false
  const p = enemyPos(enemy)
  for (const tower of run.towers) {
    if (tower.spec !== 'shatter') continue
    const pad = padById(tower.padId)
    if (!pad) continue
    const stats = statsOf(tower)
    if (Math.hypot(p.x - pad.x, p.y - pad.y) <= stats.range) return true
  }
  return false
}

function pushBurst(run: Run, x: number, y: number, color: string, size: number): void {
  const burst = run.burstPool.pop() ?? { x, y, life: 0.35, max: 0.35, color, size }
  burst.x = x
  burst.y = y
  burst.life = 0.35
  burst.max = 0.35
  burst.color = color
  burst.size = size
  if (run.bursts.length >= 40) {
    const old = run.bursts.shift()
    if (old) run.burstPool.push(old)
  }
  run.bursts.push(burst)
}

function decayFx(run: Run, dt: number): void {
  for (const beam of run.beams) beam.life -= dt
  for (const burst of run.bursts) burst.life -= dt
  for (const text of run.floats) {
    text.life -= dt
    text.y -= 18 * dt
  }
  run.beams = run.beams.filter((b) => b.life > 0)
  const liveBursts: Burst[] = []
  for (const burst of run.bursts) {
    if (burst.life > 0) liveBursts.push(burst)
    else run.burstPool.push(burst)
  }
  run.bursts = liveBursts
  run.floats = run.floats.filter((f) => f.life > 0)
  if (run.enemies.length > 60) run.enemies = run.enemies.filter((e) => e.alive)
}

export function livingEnemies(run: Run): number {
  let n = 0
  for (const enemy of run.enemies) if (enemy.alive) n += 1
  return n
}

export interface SavedRun {
  v: 2
  time: number
  gold: number
  lives: number
  wave: number
  wavesCleared: number
  kills: number
  score: number
  phase: Run['phase']
  countdown: number
  spawnQueue: Run['spawnQueue']
  spawnIndex: number
  waveClock: number
  enemies: Enemy[]
  towers: Tower[]
  mines: Mine[]
  projectiles?: Projectile[]
  nextId: number
  charges: number
  chargeClock: number
  overchargeUntil: number
  novaReadyAt?: number
  calledEarly: boolean
}

export function snapshotRun(run: Run): SavedRun {
  return {
    v: 2,
    time: run.time,
    gold: run.gold,
    lives: run.lives,
    wave: run.wave,
    wavesCleared: run.wavesCleared,
    kills: run.kills,
    score: run.score,
    phase: run.phase,
    countdown: run.countdown,
    spawnQueue: run.spawnQueue,
    spawnIndex: run.spawnIndex,
    waveClock: run.waveClock,
    enemies: run.enemies.filter((e) => e.alive),
    projectiles: run.projectiles,
    towers: run.towers,
    mines: run.mines,
    nextId: run.nextId,
    charges: run.charges,
    chargeClock: run.chargeClock,
    overchargeUntil: run.overchargeUntil,
    novaReadyAt: run.novaReadyAt,
    calledEarly: run.calledEarly,
  }
}

export function restoreRun(saved: SavedRun): Run | null {
  if (!saved || saved.v !== 2 || saved.phase === 'over') return null
  const run = createRun()
  run.time = saved.time
  run.gold = saved.gold
  run.lives = saved.lives
  run.wave = saved.wave
  run.wavesCleared = saved.wavesCleared
  run.kills = saved.kills
  run.score = saved.score
  run.phase = saved.phase
  run.countdown = saved.countdown
  run.spawnQueue = saved.spawnQueue ?? []
  run.spawnIndex = saved.spawnIndex
  run.waveClock = saved.waveClock
  run.enemies = saved.enemies ?? []
  run.projectiles = saved.projectiles ?? []
  run.towers = saved.towers ?? []
  run.mines = saved.mines ?? []
  run.nextId = saved.nextId
  run.charges = saved.charges
  run.chargeClock = saved.chargeClock
  run.overchargeUntil = saved.overchargeUntil
  run.novaReadyAt = saved.novaReadyAt ?? 0
  run.calledEarly = saved.calledEarly
  run.banner = 'Run restored'
  run.bannerLife = 1.6
  return run
}
