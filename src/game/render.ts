import { ENEMIES, START_LIVES, TOWERS } from './balance.ts'
import { BOARD_H, BOARD_W, BUILT_PATH, PADS, PATH, PATH_WIDTH, pointAt } from './map.ts'
import { isSlowed, padById, statsOf, type Run } from './sim.ts'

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
  run: Run,
  view: View,
  selectedPad: number | null,
  reducedMotion: boolean,
): void {
  const { dpr, scale, ox, oy } = view
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height)

  const shake = reducedMotion ? 0 : run.shake
  const sx = shake ? (Math.random() - 0.5) * shake * 7 : 0
  const sy = shake ? (Math.random() - 0.5) * shake * 7 : 0

  ctx.save()
  ctx.translate(ox + sx, oy + sy)
  ctx.scale(scale, scale)

  drawGround(ctx, run.time)
  drawPath(ctx)
  drawPads(ctx, run, selectedPad)
  drawKeep(ctx, run)
  drawSpawn(ctx, run.time)

  for (const mine of run.mines) drawMine(ctx, mine.x, mine.y)
  for (const tower of run.towers) drawTower(ctx, tower, selectedPad === tower.padId)
  for (const enemy of run.enemies) {
    if (enemy.alive) drawEnemy(ctx, enemy, run.time)
  }
  for (const shot of run.projectiles) drawShot(ctx, shot)
  for (const beam of run.beams) drawBeam(ctx, beam)
  for (const burst of run.bursts) drawBurst(ctx, burst)
  for (const text of run.floats) drawFloat(ctx, text)

  if (selectedPad !== null) {
    const tower = run.towers.find((t) => t.padId === selectedPad)
    const pad = padById(selectedPad)
    if (tower && pad) {
      const stats = statsOf(tower)
      ctx.beginPath()
      ctx.arc(pad.x, pad.y, stats.range, 0, Math.PI * 2)
      ctx.fillStyle = 'rgba(255, 236, 210, 0.08)'
      ctx.fill()
      ctx.strokeStyle = 'rgba(255, 236, 210, 0.45)'
      ctx.lineWidth = 1.5
      ctx.stroke()
    }
  }

  ctx.restore()
}

function drawGround(ctx: CanvasRenderingContext2D, time: number): void {
  const g = ctx.createLinearGradient(0, 0, 0, BOARD_H)
  g.addColorStop(0, '#1a2430')
  g.addColorStop(0.55, '#15202a')
  g.addColorStop(1, '#101820')
  ctx.fillStyle = g
  roundRect(ctx, 0, 0, BOARD_W, BOARD_H, 18)
  ctx.fill()

  ctx.save()
  ctx.globalAlpha = 0.18
  ctx.strokeStyle = '#d7c4a4'
  ctx.lineWidth = 1
  for (let y = 24; y < BOARD_H; y += 28) {
    ctx.beginPath()
    ctx.moveTo(12, y + Math.sin(time * 0.4 + y) * 0.6)
    ctx.lineTo(BOARD_W - 12, y)
    ctx.stroke()
  }
  ctx.restore()
}

function drawPath(ctx: CanvasRenderingContext2D): void {
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  ctx.beginPath()
  ctx.moveTo(PATH[0].x, PATH[0].y)
  for (let i = 1; i < PATH.length; i++) ctx.lineTo(PATH[i].x, PATH[i].y)
  ctx.strokeStyle = '#3a2c22'
  ctx.lineWidth = PATH_WIDTH + 8
  ctx.stroke()
  ctx.strokeStyle = '#c4a574'
  ctx.lineWidth = PATH_WIDTH
  ctx.stroke()
  ctx.strokeStyle = 'rgba(255, 236, 210, 0.28)'
  ctx.lineWidth = 3
  ctx.stroke()
}

function drawPads(ctx: CanvasRenderingContext2D, run: Run, selectedPad: number | null): void {
  for (const pad of PADS) {
    const occupied = run.towers.some((t) => t.padId === pad.id)
    ctx.beginPath()
    ctx.arc(pad.x, pad.y, 16, 0, Math.PI * 2)
    ctx.fillStyle = occupied ? 'rgba(20, 24, 30, 0.35)' : 'rgba(255, 236, 210, 0.08)'
    ctx.fill()
    ctx.lineWidth = selectedPad === pad.id ? 2.5 : 1.5
    ctx.strokeStyle = selectedPad === pad.id ? '#ffe7c2' : 'rgba(255, 236, 210, 0.35)'
    ctx.stroke()
    if (!occupied) {
      ctx.fillStyle = 'rgba(255, 236, 210, 0.55)'
      ctx.fillRect(pad.x - 1, pad.y - 6, 2, 12)
      ctx.fillRect(pad.x - 6, pad.y - 1, 12, 2)
    }
  }
}

function drawKeep(ctx: CanvasRenderingContext2D, run: Run): void {
  const x = 180
  const y = 528
  ctx.fillStyle = '#2a211c'
  roundRect(ctx, x - 28, y - 8, 56, 28, 6)
  ctx.fill()
  ctx.fillStyle = '#e7c7a1'
  roundRect(ctx, x - 18, y - 22, 36, 22, 4)
  ctx.fill()
  ctx.fillStyle = '#8d3b32'
  ctx.fillRect(x - 4, y - 34, 8, 14)
  const ratio = Math.max(0, run.lives / START_LIVES)
  ctx.fillStyle = 'rgba(0,0,0,0.45)'
  roundRect(ctx, x - 26, y + 22, 52, 6, 3)
  ctx.fill()
  ctx.fillStyle = ratio > 0.35 ? '#7dcea0' : '#ef6b5a'
  roundRect(ctx, x - 26, y + 22, 52 * ratio, 6, 3)
  ctx.fill()
}

function drawSpawn(ctx: CanvasRenderingContext2D, time: number): void {
  const pulse = 10 + Math.sin(time * 3) * 2
  ctx.beginPath()
  ctx.arc(180, 18, pulse, 0, Math.PI * 2)
  ctx.fillStyle = 'rgba(239, 122, 74, 0.28)'
  ctx.fill()
  ctx.beginPath()
  ctx.arc(180, 18, 6, 0, Math.PI * 2)
  ctx.fillStyle = '#ef7a4a'
  ctx.fill()
}

function drawTower(ctx: CanvasRenderingContext2D, tower: Run['towers'][number], selected: boolean): void {
  const pad = padById(tower.padId)
  if (!pad) return
  const def = TOWERS[tower.kind]
  const recoil = tower.recoil * 3
  const bx = pad.x - Math.cos(tower.angle) * recoil
  const by = pad.y - Math.sin(tower.angle) * recoil

  ctx.save()
  ctx.translate(bx, by)
  ctx.fillStyle = '#1b1714'
  ctx.beginPath()
  ctx.arc(0, 2, 13, 0, Math.PI * 2)
  ctx.fill()

  ctx.rotate(tower.angle)
  if (tower.kind === 'bolt') {
    ctx.fillStyle = def.color
    roundRect(ctx, -4, -5, 18, 10, 3)
    ctx.fill()
  } else if (tower.kind === 'cannon') {
    ctx.fillStyle = def.color
    roundRect(ctx, -6, -7, 22, 14, 4)
    ctx.fill()
    ctx.fillStyle = '#2a211c'
    ctx.fillRect(10, -3, 8, 6)
  } else if (tower.kind === 'longbow') {
    ctx.strokeStyle = def.color
    ctx.lineWidth = 3
    ctx.beginPath()
    ctx.arc(-2, 0, 9, -1.1, 1.1)
    ctx.stroke()
    ctx.beginPath()
    ctx.moveTo(2, 0)
    ctx.lineTo(16, 0)
    ctx.stroke()
  } else if (tower.kind === 'flame') {
    ctx.fillStyle = def.color
    ctx.beginPath()
    ctx.moveTo(12, 0)
    ctx.quadraticCurveTo(2, -10, -6, -2)
    ctx.quadraticCurveTo(0, 0, -6, 4)
    ctx.quadraticCurveTo(4, 8, 12, 0)
    ctx.fill()
  } else if (tower.kind === 'lance') {
    ctx.fillStyle = def.color
    roundRect(ctx, -4, -3, 24, 6, 2)
    ctx.fill()
  } else if (tower.kind === 'frost') {
    ctx.fillStyle = def.color
    ctx.beginPath()
    ctx.moveTo(12, 0)
    ctx.lineTo(-6, -8)
    ctx.lineTo(-2, 0)
    ctx.lineTo(-6, 8)
    ctx.closePath()
    ctx.fill()
  } else {
    ctx.strokeStyle = def.color
    ctx.lineWidth = 3
    ctx.beginPath()
    ctx.arc(0, 0, 8, 0, Math.PI * 2)
    ctx.stroke()
    ctx.beginPath()
    ctx.moveTo(2, 0)
    ctx.lineTo(14, 0)
    ctx.stroke()
  }
  ctx.restore()

  ctx.fillStyle = '#fff6e8'
  ctx.font = '700 9px Figtree, sans-serif'
  ctx.textAlign = 'center'
  ctx.fillText(String(tower.level), pad.x, pad.y + 22)
  if (selected) {
    ctx.beginPath()
    ctx.arc(pad.x, pad.y, 18, 0, Math.PI * 2)
    ctx.strokeStyle = '#ffe7c2'
    ctx.lineWidth = 2
    ctx.stroke()
  }
}

function drawEnemy(ctx: CanvasRenderingContext2D, enemy: Run['enemies'][number], time: number): void {
  const p = pointAt(BUILT_PATH, enemy.dist)
  const y = enemy.flying ? p.y - 8 : p.y
  const flash = enemy.hitFlash > 0
  const entrance = enemy.kind === 'boss' ? Math.min(1, (time - enemy.born) / 0.45) : 1
  ctx.save()
  ctx.translate(p.x, y)
  ctx.scale(0.55 + entrance * 0.45, 0.55 + entrance * 0.45)
  if (enemy.flying) {
    ctx.rotate(Math.sin(time * 8 + enemy.id) * 0.15)
  }

  const slowed = isSlowed(enemy, time)
  ctx.fillStyle = flash ? '#fff' : enemyColor(enemy.kind)
  if (enemy.kind === 'runner') {
    ctx.beginPath()
    ctx.ellipse(0, 0, enemy.radius + 2, enemy.radius - 2, p.angle, 0, Math.PI * 2)
    ctx.fill()
  } else if (enemy.kind === 'armored') {
    ctx.beginPath()
    for (let i = 0; i < 6; i++) {
      const a = (Math.PI / 3) * i
      const px = Math.cos(a) * enemy.radius
      const py = Math.sin(a) * enemy.radius
      if (i === 0) ctx.moveTo(px, py)
      else ctx.lineTo(px, py)
    }
    ctx.closePath()
    ctx.fill()
  } else if (enemy.kind === 'flyer') {
    ctx.beginPath()
    ctx.moveTo(0, -enemy.radius)
    ctx.lineTo(enemy.radius, 0)
    ctx.lineTo(0, enemy.radius)
    ctx.lineTo(-enemy.radius, 0)
    ctx.closePath()
    ctx.fill()
  } else if (enemy.kind === 'boss') {
    ctx.beginPath()
    ctx.arc(0, 0, enemy.radius, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = '#3a2418'
    ctx.fillRect(-8, -enemy.radius - 6, 16, 6)
  } else if (enemy.kind === 'healer') {
    ctx.beginPath()
    ctx.arc(0, 0, enemy.radius, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = '#143028'
    ctx.fillRect(-2, -6, 4, 12)
    ctx.fillRect(-6, -2, 12, 4)
  } else {
    ctx.beginPath()
    ctx.arc(0, 0, enemy.radius, 0, Math.PI * 2)
    ctx.fill()
  }

  if (slowed) {
    ctx.strokeStyle = 'rgba(126, 200, 240, 0.9)'
    ctx.lineWidth = 2
    ctx.beginPath()
    ctx.arc(0, 0, enemy.radius + 3, 0, Math.PI * 2)
    ctx.stroke()
  }
  ctx.restore()

  const w = enemy.kind === 'boss' ? 34 : 20
  const ratio = Math.max(0, enemy.hp / enemy.maxHp)
  ctx.fillStyle = 'rgba(0,0,0,0.45)'
  ctx.fillRect(p.x - w / 2, y - enemy.radius - 8, w, 3)
  ctx.fillStyle = ratio > 0.4 ? '#9be7b0' : '#ff8d7a'
  ctx.fillRect(p.x - w / 2, y - enemy.radius - 8, w * ratio, 3)
}

function enemyColor(kind: Run['enemies'][number]['kind']): string {
  if (kind === 'runner') return '#f0d36a'
  if (kind === 'armored') return '#9aa7b5'
  if (kind === 'flyer') return '#d7b6ff'
  if (kind === 'healer') return '#7dcea0'
  if (kind === 'boss') return '#e35d4f'
  return '#e7b089'
}

function drawMine(ctx: CanvasRenderingContext2D, x: number, y: number): void {
  ctx.save()
  ctx.translate(x, y)
  ctx.beginPath()
  ctx.arc(0, 0, 9, 0, Math.PI * 2)
  ctx.fillStyle = '#2a2118'
  ctx.fill()
  ctx.strokeStyle = '#ffe08a'
  ctx.lineWidth = 2
  ctx.stroke()
  ctx.rotate(Math.PI / 4)
  ctx.fillStyle = '#f0c27a'
  ctx.fillRect(-4, -4, 8, 8)
  ctx.restore()
}

function drawShot(ctx: CanvasRenderingContext2D, shot: Run['projectiles'][number]): void {
  ctx.beginPath()
  ctx.arc(shot.x, shot.y, shot.kind === 'cannon' ? 4.5 : 3, 0, Math.PI * 2)
  ctx.fillStyle = TOWERS[shot.kind].color
  ctx.fill()
}

function drawBeam(ctx: CanvasRenderingContext2D, beam: Run['beams'][number]): void {
  ctx.strokeStyle = beam.color
  ctx.globalAlpha = Math.max(0, beam.life / 0.14)
  ctx.lineWidth = 2
  ctx.beginPath()
  ctx.moveTo(beam.x1, beam.y1)
  ctx.lineTo(beam.x2, beam.y2)
  ctx.stroke()
  ctx.globalAlpha = 1
}

function drawBurst(ctx: CanvasRenderingContext2D, burst: Run['bursts'][number]): void {
  const t = 1 - burst.life / burst.max
  ctx.globalAlpha = Math.max(0, burst.life / burst.max)
  ctx.strokeStyle = burst.color
  ctx.lineWidth = 2
  ctx.beginPath()
  ctx.arc(burst.x, burst.y, burst.size * (0.4 + t), 0, Math.PI * 2)
  ctx.stroke()
  ctx.globalAlpha = 1
}

function drawFloat(ctx: CanvasRenderingContext2D, text: Run['floats'][number]): void {
  ctx.globalAlpha = Math.max(0, text.life / 0.55)
  ctx.fillStyle = text.color
  ctx.font = '700 11px Figtree, sans-serif'
  ctx.textAlign = 'center'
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

export function enemyLabel(kind: Run['enemies'][number]['kind']): string {
  return ENEMIES[kind].name
}
