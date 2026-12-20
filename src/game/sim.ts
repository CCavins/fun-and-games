import {
  ENEMIES,
  MAX_LEVEL,
  SELL_RATIO,
  START_GOLD,
  START_LIVES,
  TOWERS,
  enemyGold,
  enemyHp,
  scoreFor,
  speedScale,
  towerStats,
  upgradeCost,
  waveClearBonus,
  waveSpawns,
  type EnemyKind,
  type Spawn,
  type SpecId,
  type TowerKind,
  type TowerStats,
} from './balance.ts'
import { BUILT_PATH, PADS, pointAt, type Pad } from './map.ts'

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
  stunUntil: number
  hitFlash: number
  alive: boolean
}

export interface Tower {
  id: number
  padId: number
  kind: TowerKind
  level: number
  spec: SpecId | null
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
  kind: TowerKind
  ttl: number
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
    countdown: 6,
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

export function upgradeTower(run: Run, towerId: number, spec: SpecId | null): boolean {
  const tower = run.towers.find((t) => t.id === towerId)
  if (!tower || run.phase === 'over') return false
  if (tower.level >= MAX_LEVEL) return false
  if (tower.level === 2) {
    const allowed = TOWERS[tower.kind].specs
    if (!spec || (spec !== allowed[0] && spec !== allowed[1])) return false
  }
  const cost = upgradeCost(tower.kind, tower.level)
  if (run.gold < cost) return false
  run.gold -= cost
  tower.spent += cost
  tower.level += 1
  if (tower.level === 3 && spec) tower.spec = spec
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
    run.countdown = 4.2
    run.calledEarly = false
    run.enemies = []
    run.projectiles = []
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
    hitFlash: 0,
    alive: true,
  })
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
    let factor = 1
    if (run.time < enemy.stunUntil) factor = 0
    else if (run.time < enemy.slowUntil) factor = enemy.slowFactor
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
    tower.cooldown -= dt
    tower.recoil = Math.max(0, tower.recoil - dt * 6)
    const pad = padById(tower.padId)
    if (!pad) continue
    const stats = statsOf(tower)
    const target = pickTarget(run, pad.x, pad.y, stats.range)
    if (target) {
      const p = enemyPos(target)
      tower.angle = Math.atan2(p.y - pad.y, p.x - pad.x)
    }
    if (tower.cooldown > 0 || !target) continue
    tower.cooldown = stats.cooldown
    tower.recoil = 1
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
        kind: tower.kind,
        ttl: 1.6,
      })
    }
  }
}

function pickTarget(run: Run, x: number, y: number, range: number): Enemy | null {
  let best: Enemy | null = null
  for (const enemy of run.enemies) {
    if (!enemy.alive) continue
    const p = enemyPos(enemy)
    if (Math.hypot(p.x - x, p.y - y) > range) continue
    if (!best || enemy.dist > best.dist) best = enemy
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
    }
    pushBurst(run, origin.x, origin.y, '#ef7a4a', shot.splash)
  } else {
    applyDamage(run, target, shot.damage, shot.armorPierce, shot.shatter, false)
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
): void {
  if (!enemy.alive) return
  let damage = raw
  const armor = Math.max(0, enemy.armor - armorPierce)
  damage *= 1 - armor
  if (shatter > 0 && run.time < enemy.slowUntil) damage *= 1 + shatter
  else if (isShattered(run, enemy)) damage *= 1.28
  enemy.hp -= damage
  enemy.hitFlash = 0.08
  if (run.floats.length < 28) {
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

function isShattered(run: Run, enemy: Enemy): boolean {
  if (run.time >= enemy.slowUntil) return false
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
  if (run.bursts.length > 40) run.bursts.shift()
  run.bursts.push({ x, y, life: 0.35, max: 0.35, color, size })
}

function decayFx(run: Run, dt: number): void {
  for (const beam of run.beams) beam.life -= dt
  for (const burst of run.bursts) burst.life -= dt
  for (const text of run.floats) {
    text.life -= dt
    text.y -= 18 * dt
  }
  run.beams = run.beams.filter((b) => b.life > 0)
  run.bursts = run.bursts.filter((b) => b.life > 0)
  run.floats = run.floats.filter((f) => f.life > 0)
  if (run.enemies.length > 60) run.enemies = run.enemies.filter((e) => e.alive)
}

export function livingEnemies(run: Run): number {
  let n = 0
  for (const enemy of run.enemies) if (enemy.alive) n += 1
  return n
}
