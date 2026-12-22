import { START_LIVES, TOWERS, type EnemyKind, type TowerKind } from './balance.ts'
import { BOARD_H, BOARD_W, PATH_WIDTH, distToSegment, pointAt, type GameMap, type MapId } from './map.ts'
import { enemyPos, isSlowed, padById, rhinoState, statsOf, type Enemy, type Run } from './sim.ts'
import { CHEST, FOOT, TURRETS, muzzleOf, pivotOf } from './turrets.ts'
import { drawFrame, type Atlas } from '../sprites.ts'

/** Which atlas frame shows each tower in the shop. */
export const TOWER_ART: Record<TowerKind, string> = { bolt: 'A0', cannon: 'A1', frost: 'A2', arc: 'A3', longbow: 'B0', flame: 'B1', lance: 'B2' }
const BOSS_ART = { warlord: 'boss', queen: 'D0', rhino: 'D1' } as const

/** Sprite and height on the board. Names without a number have walking poses. */
const LOOKS: Record<Exclude<EnemyKind, 'boss'>, [string, number]> = {
  grunt: ['raider', 29], runner: ['climber', 27], armored: ['brute', 37], flyer: ['flyer', 25], healer: ['C0', 31],
  shielded: ['warder0', 30], slime: ['C2', 27], slimelet: ['C3', 14],
}
const WALK = [0, 1, 0, 2]

export function enemyArt(kind: EnemyKind, boss: Enemy['boss'] = 'warlord'): string {
  const name = kind === 'boss' ? BOSS_ART[boss] : LOOKS[kind][0]
  return /\d$/.test(name) ? name : `${name}0`
}

interface Theme { ground: [string, string]; speck: [string, string]; edge: string; road: string; stone: string; tree: string; odd: string }
const THEMES: Record<MapId, Theme> = {
  hollow: { ground: ['#6db262', '#3f8a5a'], speck: ['#a3d98055', '#2c6b4a55'], edge: '#3b6d42', road: '#cf9f6c', stone: '#e5bd87', tree: 'T0', odd: 'T1' },
  frost: { ground: ['#dcecf6', '#a9c9e2'], speck: ['#ffffffaa', '#86abc955'], edge: '#7d9cb9', road: '#a8a3b8', stone: '#c6c2d2', tree: 'T2', odd: 'T0' },
  amber: { ground: ['#e3b75c', '#bf7f45'], speck: ['#ffe09a66', '#93562f55'], edge: '#8d5630', road: '#d9b88f', stone: '#f0d7b0', tree: 'T1', odd: 'T3' },
}

export interface View {
  scale: number
  ox: number
  oy: number
  dpr: number
}

export function fitView(cssW: number, cssH: number, dpr: number): View {
  const scale = Math.min(cssW / BOARD_W, cssH / BOARD_H)
  return {
    scale,
    ox: (cssW - BOARD_W * scale) / 2,
    oy: (cssH - BOARD_H * scale) / 2,
    dpr,
  }
}

export function screenToBoard(view: View, x: number, y: number): { x: number; y: number } {
  return {
    x: (x - view.ox) / view.scale,
    y: (y - view.oy) / view.scale,
  }
}

export function drawBoard(
  ctx: CanvasRenderingContext2D,
  atlas: Atlas,
  run: Run,
  view: View,
  selectedPad: number | null,
  reducedMotion: boolean,
): void {
  const { dpr, scale, ox, oy } = view
  const time = reducedMotion ? 0 : run.time
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height)

  const shake = reducedMotion ? 0 : run.shake
  const sx = shake ? (Math.random() - 0.5) * shake * 7 : 0
  const sy = shake ? (Math.random() - 0.5) * shake * 7 : 0

  ctx.save()
  ctx.translate(ox + sx, oy + sy)
  ctx.scale(scale, scale)

  ctx.drawImage(terrainOf(run.map, atlas), 0, 0, BOARD_W, BOARD_H)
  if (run.mineMode) {
    ctx.save()
    ctx.setLineDash([5, 5])
    ctx.lineDashOffset = -time * 20
    trace(ctx, run.map)
    ctx.strokeStyle = '#fff3a8'
    ctx.lineWidth = 3
    ctx.stroke()
    ctx.restore()
  }
  const next = run.phase === 'prep' ? nextFlyers(run) : false
  if (next) drawAirRoute(ctx, run, time)
  drawPads(ctx, run, selectedPad)
  drawSpawn(ctx, run, time)
  if (selectedPad !== null) drawRange(ctx, run, selectedPad)
  for (const mine of run.mines) drawFrame(ctx, atlas, 'B3', mine.x, mine.y + 9, { scale: 0.24 })

  // Nearer things cover farther ones.
  const things: { y: number; draw: () => void }[] = [{ y: 538, draw: () => drawKeep(ctx, atlas, run) }]
  for (const tower of run.towers) things.push({ y: padById(run, tower.padId)!.y + 14, draw: () => drawTower(ctx, atlas, run, tower, selectedPad === tower.padId, time) })
  for (const enemy of run.enemies) {
    if (enemy.alive) things.push({ y: enemyPos(run, enemy).y + (enemy.flying ? 60 : 0), draw: () => drawEnemy(ctx, atlas, run, enemy, time) })
  }
  things.sort((a, b) => a.y - b.y)
  for (const thing of things) thing.draw()

  for (const shot of run.projectiles) drawShot(ctx, run, shot)
  for (const beam of run.beams) drawBeam(ctx, beam)
  for (const burst of run.bursts) drawBurst(ctx, burst)
  for (const text of run.floats) drawFloat(ctx, text)
  ctx.restore()
}

function nextFlyers(run: Run): boolean {
  return run.wave === 8 || run.wave === 9 || (run.wave > 9 && run.countdown > 6 && run.wave % 10 !== 0)
}

function drawAirRoute(ctx: CanvasRenderingContext2D, run: Run, time: number): void {
  ctx.save()
  ctx.setLineDash([2, 9])
  ctx.lineDashOffset = -time * 14
  ctx.lineCap = 'round'
  ctx.lineWidth = 3
  ctx.strokeStyle = '#6b3fa0aa'
  ctx.beginPath()
  for (const seg of run.map.air.segs) {
    ctx.moveTo(seg.ax, seg.ay)
    ctx.lineTo(seg.bx, seg.by)
  }
  ctx.stroke()
  ctx.restore()
}

function drawRange(ctx: CanvasRenderingContext2D, run: Run, padId: number): void {
  const tower = run.towers.find(t => t.padId === padId)
  const pad = padById(run, padId)
  if (!tower || !pad) return
  ctx.beginPath()
  ctx.arc(pad.x, pad.y, statsOf(run, tower).range, 0, Math.PI * 2)
  ctx.fillStyle = '#fff6d822'
  ctx.fill()
  ctx.strokeStyle = '#fff6d8cc'
  ctx.lineWidth = 1.5
  ctx.stroke()
}

// Paint the ground, trees and road once per map, not on every frame.
const terrains = new Map<MapId, HTMLCanvasElement>()
export function terrainOf(map: GameMap, atlas: Atlas): HTMLCanvasElement {
  const made = terrains.get(map.id)
  if (made) return made
  const theme = THEMES[map.id]
  const tile = document.createElement('canvas')
  tile.width = BOARD_W * 2
  tile.height = BOARD_H * 2
  const ctx = tile.getContext('2d')!
  ctx.scale(2, 2)
  const g = ctx.createLinearGradient(0, 0, 0, BOARD_H)
  g.addColorStop(0, theme.ground[0])
  g.addColorStop(1, theme.ground[1])
  ctx.fillStyle = g
  roundRect(ctx, 0, 0, BOARD_W, BOARD_H, 18)
  ctx.fill()
  ctx.clip()
  for (let i = 0; i < 300; i++) {
    const x = (i * 71 + i * i * 13) % 361
    const y = (i * 47 + i * i * 7) % 563
    ctx.fillStyle = theme.speck[i % 3 ? 0 : 1]
    ctx.beginPath()
    ctx.ellipse(x, y, 2 + i % 4, 1.2 + i % 2, 0, 0, Math.PI * 2)
    ctx.fill()
  }

  trace(ctx, map)
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  ctx.strokeStyle = theme.edge
  ctx.lineWidth = PATH_WIDTH + 8
  ctx.stroke()
  ctx.strokeStyle = theme.road
  ctx.lineWidth = PATH_WIDTH
  ctx.stroke()
  // Cobbles: scattered stones keep the crossing tidy, where dashes would clash.
  ctx.fillStyle = theme.stone
  for (let d = 4, i = 0; d < map.road.total; d += 5, i++) {
    const p = pointAt(map.road, d)
    const side = ((i * 0.618034) % 1) * 21 - 10.5
    ctx.beginPath()
    ctx.ellipse(p.x - Math.sin(p.angle) * side, p.y + Math.cos(p.angle) * side, 2.6 + i % 2, 1.8 + i % 3 * 0.4, p.angle + i, 0, Math.PI * 2)
    ctx.fill()
  }

  const spots: [number, number, number][] = []
  for (let i = 0; i < 900 && spots.length < 46; i++) {
    const x = (i * 137.5) % 372 - 6
    const y = 20 + (i * 89.7 + (i * i) % 31) % 545
    const clear = map.road.segs.every(seg => distToSegment(x, y - 6, seg) > 34 && distToSegment(x, y - 26, seg) > 18)
    if (!clear || map.pads.some(pad => Math.hypot(pad.x - x, pad.y - y + 10) < 36)) continue
    if (spots.some(([a, b]) => Math.hypot(a - x, (b - y) * 1.4) < 25)) continue
    spots.push([x, y, i])
  }
  spots.sort((a, b) => a[1] - b[1])
  for (const [x, y, i] of spots) {
    ctx.fillStyle = '#10243033'
    ctx.beginPath()
    ctx.ellipse(x, y, 11, 4, 0, 0, Math.PI * 2)
    ctx.fill()
    const rock = i % 7 === 0
    drawFrame(ctx, atlas, rock ? 'T3' : i % 5 === 0 ? theme.odd : theme.tree, x, y + 1, { scale: (rock ? 0.27 : 0.38) + (i % 4) * 0.03, flip: i % 2 === 0 })
  }
  terrains.set(map.id, tile)
  return tile
}

function trace(ctx: CanvasRenderingContext2D, map: GameMap): void {
  ctx.beginPath()
  ctx.moveTo(map.points[0].x, map.points[0].y)
  for (const point of map.points.slice(1)) ctx.lineTo(point.x, point.y)
}

function drawPads(ctx: CanvasRenderingContext2D, run: Run, selectedPad: number | null): void {
  for (const pad of run.map.pads) {
    const occupied = run.towers.some((t) => t.padId === pad.id)
    const selected = selectedPad === pad.id
    ctx.beginPath()
    ctx.ellipse(pad.x, pad.y + 6, 18, 13, 0, 0, Math.PI * 2)
    ctx.fillStyle = selected ? '#ffd76a' : '#24344acc'
    ctx.fill()
    ctx.lineWidth = selected ? 3 : 2
    ctx.strokeStyle = selected ? '#fff' : '#f4ead2'
    ctx.stroke()
    if (!occupied) {
      ctx.fillStyle = selected ? '#4a3200' : '#fff6e0'
      ctx.fillRect(pad.x - 1.5, pad.y, 3, 12)
      ctx.fillRect(pad.x - 6, pad.y + 4.5, 12, 3)
    }
  }
}

function drawKeep(ctx: CanvasRenderingContext2D, atlas: Atlas, run: Run): void {
  const { bx: x } = run.map.road.segs.at(-1)!
  const y = 547
  drawFrame(ctx, atlas, 'castle0', x, y, { scale: 0.38 })
  const ratio = Math.min(1, Math.max(0, run.lives / START_LIVES))
  ctx.fillStyle = '#101a28cc'
  roundRect(ctx, x - 28, y + 2, 56, 7, 3.5)
  ctx.fill()
  ctx.fillStyle = ratio > 0.35 ? '#5fe08d' : '#ff6b5a'
  roundRect(ctx, x - 27, y + 3, 54 * ratio, 5, 2.5)
  ctx.fill()
}

function drawSpawn(ctx: CanvasRenderingContext2D, run: Run, time: number): void {
  const { ax: x } = run.map.road.segs[0]
  const glow = ctx.createRadialGradient(x, 4, 2, x, 4, 30 + Math.sin(time * 3) * 3)
  glow.addColorStop(0, '#ff4f3dcc')
  glow.addColorStop(1, '#ff4f3d00')
  ctx.fillStyle = glow
  ctx.fillRect(x - 36, 0, 72, 40)
}

function drawTower(ctx: CanvasRenderingContext2D, atlas: Atlas, run: Run, tower: Run['towers'][number], selected: boolean, time: number): void {
  const pad = padById(run, tower.padId)
  if (!pad) return
  const foot = pad.y + FOOT
  ctx.fillStyle = '#10243044'
  ctx.beginPath()
  ctx.ellipse(pad.x, foot - 1, 19, 6, 0, 0, Math.PI * 2)
  ctx.fill()
  drawFrame(ctx, atlas, `base-${tower.kind}`, pad.x, foot, { scale: 1 / 3 })
  drawWeapon(ctx, atlas, run, tower, pad, time)
  if (run.time < run.overchargeUntil) {
    ctx.strokeStyle = '#ffd23f'
    ctx.lineWidth = 2
    ctx.beginPath()
    ctx.ellipse(pad.x, pad.y + 6, 20, 14, 0, 0, Math.PI * 2)
    ctx.stroke()
  }
  if ((tower.frozenUntil ?? 0) > run.time) {
    ctx.fillStyle = '#bdeeffb8'
    ctx.strokeStyle = '#fff'
    ctx.lineWidth = 2
    ctx.beginPath()
    for (const [i, [x, y]] of [[-17, 16], [-21, -6], [-9, -30], [5, -34], [19, -14], [18, 14]].entries()) ctx[i ? 'lineTo' : 'moveTo'](pad.x + x, pad.y + y)
    ctx.closePath()
    ctx.fill()
    ctx.stroke()
    label(ctx, 'Tap!', pad.x, pad.y - 6, '#0d3a5c', 13)
  }
  ctx.fillStyle = tower.spec ? '#6a3fd0' : '#17263a'
  roundRect(ctx, pad.x - 10, foot - 3, 20, 13, 6)
  ctx.fill()
  if (selected) {
    ctx.strokeStyle = '#ffe28a'
    ctx.lineWidth = 1.5
    ctx.stroke()
  }
  label(ctx, String(tower.level), pad.x, foot + 7.5, '#fff', 11)
}

// How far each weapon has turned, so it swings around instead of snapping.
const turning = new WeakMap<Run['towers'][number], { angle: number; at: number }>()

function drawWeapon(ctx: CanvasRenderingContext2D, atlas: Atlas, run: Run, tower: Run['towers'][number], pad: { x: number; y: number }, time: number): void {
  const { kind, recoil } = tower
  const upgraded = tower.spec !== null
  const pivot = pivotOf(kind, pad)
  const gun = `gun-${kind}${upgraded ? 2 : 1}`
  const still = time === 0
  const frozen = (tower.frozenUntil ?? 0) > run.time
  const beat = still || frozen ? 0 : Math.sin(time * 3 + tower.padId * 1.7)

  if (!TURRETS[kind].turns) {
    const color = kind === 'frost' ? '#a5e9ff' : '#c98bff'
    const glow = 15 + beat * 1.5 + recoil * 9
    const light = ctx.createRadialGradient(pivot.x, pivot.y, 1, pivot.x, pivot.y, glow)
    light.addColorStop(0, `${color}${recoil > 0.3 ? 'ee' : '88'}`)
    light.addColorStop(1, `${color}00`)
    ctx.fillStyle = light
    ctx.fillRect(pivot.x - glow, pivot.y - glow, glow * 2, glow * 2)
    // Crystals hover; the coil stays bolted down.
    const lift = kind === 'frost' ? 1.5 + beat * 1.5 : 0
    drawFrame(ctx, atlas, gun, pad.x, pivot.y + 14 - lift, { scale: 1 / 3, sx: 1 + recoil * 0.12, sy: 1 + recoil * 0.16 })
    if (kind === 'arc' && !still && !frozen && (recoil > 0.2 || Math.sin(time * 9 + tower.padId) > 0.86)) {
      ctx.strokeStyle = '#f1dcff'
      ctx.lineWidth = 1.3
      for (let i = 0; i < 3; i++) {
        const a = Math.floor(time * 18) * 2.4 + i * 2.1
        ctx.beginPath()
        ctx.moveTo(pivot.x + Math.cos(a) * 4, pivot.y + Math.sin(a) * 4)
        ctx.lineTo(pivot.x + Math.cos(a + 0.5) * 8, pivot.y + Math.sin(a + 0.5) * 8)
        ctx.lineTo(pivot.x + Math.cos(a) * 13, pivot.y + Math.sin(a) * 13)
        ctx.stroke()
      }
    }
    return
  }

  const seen = turning.get(tower)
  let angle = tower.angle
  if (seen && !still) {
    const gap = Math.atan2(Math.sin(tower.angle - seen.angle), Math.cos(tower.angle - seen.angle))
    // Catch up at once on a shot, so it always leaves from the barrel.
    angle = recoil > 0.85 ? tower.angle : seen.angle + gap * (1 - Math.exp(-14 * Math.max(0, run.time - seen.at)))
  }
  turning.set(tower, { angle, at: run.time })

  drawFrame(ctx, atlas, upgraded ? 'mount2' : 'mount1', pad.x, pivot.y + 11, { scale: 1 / 3 })
  const kick = (kind === 'cannon' ? 6 : kind === 'lance' ? 7 : 3) * recoil
  const flip = Math.cos(angle) < 0
  // The artwork points right. Facing left mirrors it, so it never hangs upside down.
  drawFrame(ctx, atlas, gun, pivot.x - Math.cos(angle) * kick, pivot.y - Math.sin(angle) * kick, {
    scale: 1 / 3, flip, tilt: flip ? Math.PI - angle : angle, sx: 1 - recoil * 0.08,
  })

  const tip = muzzleOf(kind, upgraded, angle, pad)
  if (kind === 'flame' && !frozen && recoil < 0.2) {
    ctx.fillStyle = '#ffb02e'
    ctx.beginPath()
    ctx.arc(tip.x - Math.cos(angle) * 5, tip.y - Math.sin(angle) * 5, 2.4 + beat * 0.7, 0, Math.PI * 2)
    ctx.fill()
  }
  if (recoil < 0.15) return
  ctx.save()
  ctx.translate(tip.x, tip.y)
  ctx.rotate(angle)
  if (kind === 'cannon' || kind === 'flame') {
    const long = (kind === 'flame' ? 20 : 13) * recoil
    ctx.globalAlpha = Math.min(1, recoil * 1.4)
    for (const [color, part] of [['#ff6a1f', 1], ['#ffc83d', 0.68], ['#fff6d0', 0.36]] as const) {
      ctx.fillStyle = color
      ctx.beginPath()
      ctx.moveTo(-2, 0)
      ctx.quadraticCurveTo(long * 0.4 * part, -9 * part * recoil, long * part, 0)
      ctx.quadraticCurveTo(long * 0.4 * part, 9 * part * recoil, -2, 0)
      ctx.fill()
    }
    if (kind === 'cannon') {
      ctx.fillStyle = '#e8e4dccc'
      ctx.globalAlpha = recoil * 0.8
      for (const side of [-1, 1]) {
        ctx.beginPath()
        ctx.arc(5 + (1 - recoil) * 9, side * (3 + (1 - recoil) * 5), 3 + (1 - recoil) * 4, 0, Math.PI * 2)
        ctx.fill()
      }
    }
  } else {
    ctx.globalAlpha = recoil
    ctx.strokeStyle = kind === 'lance' ? '#bfefff' : '#fff8dc'
    ctx.lineWidth = kind === 'lance' ? 2.4 : 1.4
    ctx.lineCap = 'round'
    for (const side of [-0.6, 0, 0.6]) {
      ctx.beginPath()
      ctx.moveTo(2 * Math.cos(side), 4 * Math.sin(side))
      ctx.lineTo((6 + 5 * recoil) * Math.cos(side), (8 + 5 * recoil) * Math.sin(side))
      ctx.stroke()
    }
  }
  ctx.restore()
}

function label(ctx: CanvasRenderingContext2D, value: string, x: number, y: number, color: string, size: number): void {
  ctx.fillStyle = color
  ctx.font = `800 ${size}px "Outfit Variable", sans-serif`
  ctx.textAlign = 'center'
  ctx.fillText(value, x, y)
}

// Remember which way each enemy last faced, for stretches that run straight down.
const facing = new WeakMap<Enemy, boolean>()

function drawEnemy(ctx: CanvasRenderingContext2D, atlas: Atlas, run: Run, enemy: Enemy, time: number): void {
  const p = enemyPos(run, enemy)
  const route = enemy.flying ? run.map.air : run.map.road
  const turn = Math.cos(pointAt(route, enemy.dist).angle)
  if (Math.abs(turn) > 0.1) facing.set(enemy, turn < 0)
  const flip = facing.get(enemy) ?? false
  const boss = enemy.kind === 'boss'
  const [name, tall] = boss ? [BOSS_ART[enemy.boss ?? 'warlord'], 58] as const : LOOKS[enemy.kind as Exclude<EnemyKind, 'boss'>]
  const walks = !/\d$/.test(name)
  const pace = boss ? 9 : 7
  const frame = walks ? `${name}${enemy.flying ? WALK[Math.floor(time * 9 + enemy.id) % 4] : WALK[Math.floor(enemy.dist / pace) % 4]}` : name
  const base = atlas.frames[walks ? `${name}0` : name]
  const slowed = isSlowed(enemy, run.time)
  const hit = enemy.hitFlash > 0 ? 0.1 : 0
  const step = Math.sin(enemy.dist / 4 + enemy.id)
  const slime = enemy.kind === 'slime' || enemy.kind === 'slimelet'
  const rhino = rhinoState(enemy, run.time)
  const grow = boss ? 0.5 + 0.5 * Math.min(1, (run.time - enemy.born) / 0.45) : 1
  const foot = p.y + (enemy.flying ? 0 : tall * 0.3)

  ctx.fillStyle = slowed ? '#4fc8ff99' : '#0f1c2a44'
  ctx.beginPath()
  ctx.ellipse(p.x, enemy.flying ? p.y + 30 : foot, tall * 0.36, tall * 0.13, 0, 0, Math.PI * 2)
  ctx.fill()
  if (rhino) {
    ctx.strokeStyle = '#ff3b2f'
    ctx.lineWidth = 3
    ctx.beginPath()
    ctx.ellipse(p.x, foot, tall * 0.5, tall * 0.2, 0, 0, Math.PI * 2)
    ctx.stroke()
  }
  drawFrame(ctx, atlas, frame, p.x + (rhino === 'windup' ? Math.sin(time * 50) * 1.6 : 0), foot - (walks || slime ? 0 : Math.abs(step) * 1.5), {
    scale: tall / base[3] * grow,
    flip,
    tilt: rhino === 'charge' ? 0.22 : walks ? 0 : step * 0.06,
    sx: 1 + hit + (slime ? step * 0.08 : 0),
    sy: 1 - hit - (slime ? step * 0.08 : 0),
  })
  const middle = enemy.flying ? p.y : foot - tall * 0.45
  if (enemy.shield) {
    ctx.globalAlpha = 0.35 + 0.65 * enemy.shield / enemy.maxShield!
    ctx.fillStyle = '#5fc8ff40'
    ctx.strokeStyle = '#d6f4ff'
    ctx.lineWidth = 2
    ctx.beginPath()
    ctx.arc(p.x, middle, tall * 0.62, 0, Math.PI * 2)
    ctx.fill()
    ctx.stroke()
    ctx.globalAlpha = 1
  }
  if (enemy.burnUntil > run.time) {
    for (const side of [-1, 0, 1]) {
      const h = 7 + Math.sin(time * 18 + side * 2) * 2
      ctx.fillStyle = side ? '#ff7a2e' : '#ffd23f'
      ctx.beginPath()
      ctx.moveTo(p.x + side * 6 - 3, middle + 4)
      ctx.quadraticCurveTo(p.x + side * 6 - 2, middle - h * 0.3, p.x + side * 6, middle - h)
      ctx.quadraticCurveTo(p.x + side * 6 + 3, middle, p.x + side * 6 + 3, middle + 4)
      ctx.fill()
    }
  }

  const w = boss ? 40 : enemy.kind === 'slimelet' ? 14 : 22
  const top = (enemy.flying ? p.y - tall * 0.5 : foot - tall) - 7
  const ratio = Math.max(0, enemy.hp / enemy.maxHp)
  if (ratio >= 1 && !boss) return
  ctx.fillStyle = '#101a28cc'
  ctx.fillRect(p.x - w / 2 - 1, top - 1, w + 2, 5)
  ctx.fillStyle = ratio > 0.4 ? '#6fe39a' : '#ff7a66'
  ctx.fillRect(p.x - w / 2, top, w * ratio, 3)
}

function drawShot(ctx: CanvasRenderingContext2D, run: Run, shot: Run['projectiles'][number]): void {
  const target = run.enemies.find(e => e.id === shot.targetId)
  const p = target ? enemyPos(run, target) : shot
  ctx.save()
  ctx.translate(shot.x, shot.y - CHEST)
  ctx.rotate(Math.atan2(p.y - shot.y, p.x - shot.x))
  ctx.strokeStyle = '#1b2438'
  ctx.lineWidth = 1.5
  ctx.fillStyle = TOWERS[shot.kind].color
  ctx.beginPath()
  if (shot.kind === 'cannon') {
    ctx.fillStyle = '#2b3040'
    ctx.arc(0, 0, 5, 0, Math.PI * 2)
  } else if (shot.kind === 'flame') {
    ctx.fillStyle = '#ff8a2e'
    ctx.moveTo(-14, 0)
    ctx.quadraticCurveTo(0, -7, 5, 0)
    ctx.quadraticCurveTo(0, 7, -14, 0)
  } else if (shot.kind === 'frost') {
    ctx.moveTo(8, 0)
    ctx.lineTo(0, -4)
    ctx.lineTo(-7, 0)
    ctx.lineTo(0, 4)
    ctx.closePath()
  } else {
    const long = shot.kind === 'lance' ? 14 : 9
    ctx.moveTo(long * 0.7, 0)
    ctx.lineTo(long * 0.1, -3.5)
    ctx.lineTo(long * 0.1, -1.3)
    ctx.lineTo(-long, -1.3)
    ctx.lineTo(-long, 1.3)
    ctx.lineTo(long * 0.1, 1.3)
    ctx.lineTo(long * 0.1, 3.5)
    ctx.closePath()
  }
  ctx.fill()
  ctx.stroke()
  ctx.restore()
}

function drawBeam(ctx: CanvasRenderingContext2D, beam: Run['beams'][number]): void {
  ctx.globalAlpha = Math.max(0, beam.life / 0.14)
  const [dx, dy] = [beam.x2 - beam.x1, beam.y2 - beam.y1]
  const len = Math.hypot(dx, dy) || 1
  ctx.beginPath()
  ctx.moveTo(beam.x1, beam.y1)
  for (let i = 1; i < 5; i++) {
    const off = (i % 2 ? 1 : -1) * Math.min(7, len * 0.12)
    ctx.lineTo(beam.x1 + dx * i / 5 - dy / len * off, beam.y1 + dy * i / 5 + dx / len * off)
  }
  ctx.lineTo(beam.x2, beam.y2)
  ctx.lineJoin = 'round'
  ctx.strokeStyle = beam.color
  ctx.lineWidth = 5
  ctx.stroke()
  ctx.strokeStyle = '#fff'
  ctx.lineWidth = 2
  ctx.stroke()
  ctx.globalAlpha = 1
}

function drawBurst(ctx: CanvasRenderingContext2D, burst: Run['bursts'][number]): void {
  const t = 1 - burst.life / burst.max
  ctx.globalAlpha = Math.max(0, burst.life / burst.max)
  ctx.strokeStyle = burst.color
  ctx.lineWidth = 3
  ctx.beginPath()
  ctx.arc(burst.x, burst.y, burst.size * (0.4 + t), 0, Math.PI * 2)
  ctx.stroke()
  ctx.globalAlpha = 1
}

function drawFloat(ctx: CanvasRenderingContext2D, text: Run['floats'][number]): void {
  ctx.globalAlpha = Math.max(0, text.life / 0.55)
  ctx.fillStyle = text.color
  ctx.strokeStyle = '#1b2438'
  ctx.lineWidth = 3
  ctx.lineJoin = 'round'
  ctx.font = '800 11px "Outfit Variable", sans-serif'
  ctx.textAlign = 'center'
  ctx.strokeText(text.text, text.x, text.y)
  ctx.fillText(text.text, text.x, text.y)
  ctx.globalAlpha = 1
}

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const radius = Math.min(r, w / 2, h / 2)
  ctx.beginPath()
  ctx.moveTo(x + radius, y)
  ctx.arcTo(x + w, y, x + w, y + h, radius)
  ctx.arcTo(x + w, y + h, x, y + h, radius)
  ctx.arcTo(x, y + h, x, y, radius)
  ctx.arcTo(x, y, x + w, y, radius)
  ctx.closePath()
}
