export type TowerKind = 'bolt' | 'cannon' | 'frost' | 'arc' | 'longbow'
export type SpecId =
  | 'marksman'
  | 'repeater'
  | 'mortar'
  | 'breaker'
  | 'deep'
  | 'shatter'
  | 'storm'
  | 'overload'
  | 'pierce'
  | 'hunter'
export type EnemyKind = 'grunt' | 'runner' | 'armored' | 'flyer' | 'healer' | 'boss'
export type PowerId = 'mine' | 'overcharge' | 'nova'

export const START_GOLD = 175
export const START_LIVES = 18
export const SELL_RATIO = 0.6
export const MAX_LEVEL = 8
export const MAX_CHARGES = 3
export const CHARGE_SECONDS = 11

export const TOWER_ORDER: TowerKind[] = ['bolt', 'cannon', 'frost', 'arc', 'longbow']

export interface TowerDef {
  kind: TowerKind
  name: string
  role: string
  cost: number
  range: number
  damage: number
  cooldown: number
  projectileSpeed: number
  splash: number
  slow: number
  slowTime: number
  chains: number
  chainRange: number
  color: string
  specs: [SpecId, SpecId]
}

export interface SpecDef {
  id: SpecId
  name: string
  blurb: string
}

export const SPECS: Record<SpecId, SpecDef> = {
  marksman: { id: 'marksman', name: 'Marksman', blurb: 'Longer reach and heavier bolts.' },
  repeater: { id: 'repeater', name: 'Repeater', blurb: 'Faster shots, lighter hits.' },
  mortar: { id: 'mortar', name: 'Mortar', blurb: 'Wider blasts for packed lanes.' },
  breaker: { id: 'breaker', name: 'Breaker', blurb: 'Cracks armor. Tighter splash.' },
  deep: { id: 'deep', name: 'Deep Freeze', blurb: 'Stronger, longer slows.' },
  shatter: { id: 'shatter', name: 'Shatter', blurb: 'Slowed foes take extra damage.' },
  storm: { id: 'storm', name: 'Storm', blurb: 'Arc jumps to more enemies.' },
  overload: { id: 'overload', name: 'Overload', blurb: 'Harder hits that can stun.' },
  pierce: { id: 'pierce', name: 'Pierce', blurb: 'Even longer reach. Ignores armor.' },
  hunter: { id: 'hunter', name: 'Hunter', blurb: 'Heavier shots against bosses and armor.' },
}

export const TOWERS: Record<TowerKind, TowerDef> = {
  bolt: {
    kind: 'bolt',
    name: 'Bolt',
    role: 'Fast single shots',
    cost: 60,
    range: 90,
    damage: 12,
    cooldown: 0.58,
    projectileSpeed: 460,
    splash: 0,
    slow: 0,
    slowTime: 0,
    chains: 0,
    chainRange: 0,
    color: '#f0c27a',
    specs: ['marksman', 'repeater'],
  },
  cannon: {
    kind: 'cannon',
    name: 'Cannon',
    role: 'Splash on packs',
    cost: 105,
    range: 80,
    damage: 20,
    cooldown: 1.12,
    projectileSpeed: 300,
    splash: 38,
    slow: 0,
    slowTime: 0,
    chains: 0,
    chainRange: 0,
    color: '#ef7a4a',
    specs: ['mortar', 'breaker'],
  },
  frost: {
    kind: 'frost',
    name: 'Frost',
    role: 'Slows the lane',
    cost: 85,
    range: 86,
    damage: 5,
    cooldown: 0.86,
    projectileSpeed: 340,
    splash: 0,
    slow: 0.42,
    slowTime: 1.7,
    chains: 0,
    chainRange: 0,
    color: '#7ec8f0',
    specs: ['deep', 'shatter'],
  },
  arc: {
    kind: 'arc',
    name: 'Arc',
    role: 'Chains through crowds',
    cost: 125,
    range: 82,
    damage: 10,
    cooldown: 0.8,
    projectileSpeed: 0,
    splash: 0,
    slow: 0,
    slowTime: 0,
    chains: 3,
    chainRange: 48,
    color: '#c9a0ff',
    specs: ['storm', 'overload'],
  },
  longbow: {
    kind: 'longbow',
    name: 'Longbow',
    role: 'Very long, light shots',
    cost: 95,
    range: 156,
    damage: 7,
    cooldown: 1.28,
    projectileSpeed: 520,
    splash: 0,
    slow: 0,
    slowTime: 0,
    chains: 0,
    chainRange: 0,
    color: '#d7e7a8',
    specs: ['pierce', 'hunter'],
  },
}

export interface TowerStats {
  range: number
  damage: number
  cooldown: number
  projectileSpeed: number
  splash: number
  slow: number
  slowTime: number
  chains: number
  chainRange: number
  armorPierce: number
  stunChance: number
  shatter: number
}

export function towerStats(kind: TowerKind, level: number, spec: SpecId | null): TowerStats {
  const def = TOWERS[kind]
  const lv = Math.max(1, level)
  const stats: TowerStats = {
    range: def.range + (lv - 1) * 6,
    damage: def.damage * Math.pow(1.36, lv - 1),
    cooldown: def.cooldown * Math.pow(0.93, lv - 1),
    projectileSpeed: def.projectileSpeed,
    splash: def.splash + (lv - 1) * 3,
    slow: def.slow,
    slowTime: def.slowTime,
    chains: def.chains,
    chainRange: def.chainRange,
    armorPierce: 0,
    stunChance: 0,
    shatter: 0,
  }

  if (spec === 'marksman') {
    stats.range += 22
    stats.damage *= 1.28
    stats.cooldown *= 1.12
  } else if (spec === 'repeater') {
    stats.cooldown *= 0.68
    stats.damage *= 0.82
  } else if (spec === 'mortar') {
    stats.splash += 16
    stats.damage *= 1.08
  } else if (spec === 'breaker') {
    stats.splash = Math.max(22, stats.splash - 8)
    stats.damage *= 1.18
    stats.armorPierce = 0.55
  } else if (spec === 'deep') {
    stats.slow = Math.min(0.72, stats.slow + 0.2)
    stats.slowTime += 0.8
  } else if (spec === 'shatter') {
    stats.shatter = 0.28
    stats.damage *= 1.15
  } else if (spec === 'storm') {
    stats.chains += 2
    stats.chainRange += 8
  } else if (spec === 'overload') {
    stats.damage *= 1.45
    stats.chains = Math.max(1, stats.chains - 1)
    stats.stunChance = 0.22
  } else if (spec === 'pierce') {
    stats.range += 28
    stats.damage *= 1.12
    stats.armorPierce = 0.7
  } else if (spec === 'hunter') {
    stats.damage *= 1.55
    stats.cooldown *= 1.08
  }

  if (lv >= 4 && spec) {
    const extra = lv - 3
    stats.damage *= 1 + extra * 0.14
    stats.range += extra * 3
    stats.cooldown *= Math.pow(0.97, extra)
  }

  return stats
}

export function upgradeCost(kind: TowerKind, level: number): number {
  if (level < 1 || level >= MAX_LEVEL) return 0
  const base = TOWERS[kind].cost
  if (level === 1) return Math.round(base * 0.75)
  if (level === 2) return Math.round(base * 1.2)
  return Math.round(base * (1.35 + (level - 2) * 0.48))
}

export interface EnemyDef {
  kind: EnemyKind
  name: string
  hp: number
  speed: number
  gold: number
  leak: number
  radius: number
  armor: number
  flying: boolean
}

export const ENEMIES: Record<EnemyKind, EnemyDef> = {
  grunt: { kind: 'grunt', name: 'Grunt', hp: 30, speed: 45, gold: 6, leak: 1, radius: 11, armor: 0, flying: false },
  runner: { kind: 'runner', name: 'Runner', hp: 18, speed: 80, gold: 7, leak: 1, radius: 9, armor: 0, flying: false },
  armored: { kind: 'armored', name: 'Armored', hp: 82, speed: 38, gold: 12, leak: 2, radius: 13, armor: 0.42, flying: false },
  flyer: { kind: 'flyer', name: 'Flyer', hp: 34, speed: 62, gold: 9, leak: 1, radius: 10, armor: 0, flying: true },
  healer: { kind: 'healer', name: 'Healer', hp: 48, speed: 42, gold: 13, leak: 1, radius: 11, armor: 0.1, flying: false },
  boss: { kind: 'boss', name: 'Boss', hp: 540, speed: 28, gold: 64, leak: 6, radius: 20, armor: 0.22, flying: false },
}

export function hpScale(wave: number): number {
  const w = Math.max(1, wave)
  const curve = Math.pow(1.136, w - 1)
  const bossStep = 1 + Math.floor((w - 1) / 10) * 0.07
  return curve * bossStep
}

export function speedScale(wave: number): number {
  return 1 + Math.min(0.5, (Math.max(1, wave) - 1) * 0.013)
}

export function goldScale(wave: number): number {
  return 1 + (Math.max(1, wave) - 1) * 0.024
}

export function enemyHp(kind: EnemyKind, wave: number): number {
  const base = ENEMIES[kind].hp
  if (kind === 'boss') return Math.round(base * Math.pow(1.162, wave - 1))
  return Math.round(base * hpScale(wave))
}

export function enemyGold(kind: EnemyKind, wave: number): number {
  return Math.max(1, Math.round(ENEMIES[kind].gold * goldScale(wave)))
}

export interface Spawn {
  kind: EnemyKind
  at: number
}

function pushGroup(out: Spawn[], kind: EnemyKind, count: number, gap: number, start: number): number {
  let t = start
  for (let i = 0; i < count; i++) {
    out.push({ kind, at: t })
    t += gap
  }
  return t
}

export function waveSpawns(wave: number): Spawn[] {
  const w = Math.max(1, wave)
  const out: Spawn[] = []
  const gap = Math.max(0.3, 0.64 - w * 0.009)

  if (w % 10 === 0) {
    let t = 0.3
    t = pushGroup(out, 'grunt', 4 + Math.floor(w / 5), gap, t)
    if (w >= 20) t = pushGroup(out, 'runner', 3 + Math.floor(w / 10), 0.4, t)
    if (w >= 20) t = pushGroup(out, 'armored', 2 + Math.floor(w / 15), 0.65, t)
    if (w >= 30) t = pushGroup(out, 'flyer', 3, 0.45, t)
    const bosses = w >= 40 && w % 20 === 0 ? 2 : 1
    pushGroup(out, 'boss', bosses, 1.6, t + 0.4)
    return out
  }

  const mixed: EnemyKind[] = []
  const grunts = 6 + Math.floor(w * 1.12)
  for (let i = 0; i < grunts; i++) mixed.push('grunt')
  if (w >= 3) {
    const runners = 2 + Math.floor(w * 0.5)
    for (let i = 0; i < runners; i++) mixed.push('runner')
  }
  if (w >= 6) {
    const armored = 1 + Math.floor((w - 5) * 0.32)
    for (let i = 0; i < armored; i++) mixed.push('armored')
  }
  if (w >= 8) {
    const flyers = 2 + Math.floor((w - 7) * 0.38)
    for (let i = 0; i < flyers; i++) mixed.push('flyer')
  }
  if (w >= 12) {
    const healers = 1 + Math.floor((w - 11) / 5)
    for (let i = 0; i < healers; i++) mixed.push('healer')
  }

  // Deterministic interleave so the same wave always plays the same way.
  mixed.sort((a, b) => hashKind(a, w) - hashKind(b, w))
  let t = 0.35
  for (const kind of mixed) {
    out.push({ kind, at: t })
    t += kind === 'armored' || kind === 'healer' ? gap + 0.18 : gap
  }
  return out
}

function hashKind(kind: EnemyKind, wave: number): number {
  const n = kind.length * 17 + wave * 13 + kind.charCodeAt(0)
  return (n * 9301 + 49297) % 233280
}

export function waveClearBonus(wave: number): number {
  return 12 + wave * 2
}

export function scoreFor(wavesCleared: number, kills: number, lives: number): number {
  return wavesCleared * 250 + kills * 12 + Math.max(0, lives) * 40
}
