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

  terrain ??= makeTerrain()
  ctx.drawImage(terrain, 0, 0, BOARD_W, BOARD_H)
  if (run.mineMode) {
    ctx.save()
    ctx.setLineDash([5, 5])
    ctx.lineDashOffset = reducedMotion ? 0 : -run.time * 20
    drawPath(ctx, true)
    ctx.restore()
  }
  drawPads(ctx, run, selectedPad)
  drawKeep(ctx, run)
  drawSpawn(ctx, reducedMotion ? 0 : run.time)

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

// Paint the forest, cobbles and trail markers once, not on every game tick.
let terrain: HTMLCanvasElement | undefined
function makeTerrain(): HTMLCanvasElement {
  const tile = document.createElement('canvas')
  tile.width = BOARD_W * 2
  tile.height = BOARD_H * 2
  const ctx = tile.getContext('2d')!
  ctx.scale(2, 2)
  const g = ctx.createLinearGradient(0, 0, 0, BOARD_H)
  g.addColorStop(0, '#253346')
  g.addColorStop(0.55, '#224542')
  g.addColorStop(1, '#193542')
  ctx.fillStyle = g
  roundRect(ctx, 0, 0, BOARD_W, BOARD_H, 18)
  ctx.fill()
  ctx.clip()

  for (let i = 0; i < 360; i++) {
    const x = (i * 71 + i * i * 13) % 361
    const y = (i * 47 + i * i * 7) % 563
    ctx.fillStyle = i % 3 ? '#85c69438' : '#0d182b66'
    ctx.fillRect(x, y, 3 + i % 4, 2)
    ctx.fillRect(x + 4, y - 3, 2, 2)
  }
  for (let i = 0; i < 30; i++) {
    const offset = i * 37 % 45
    pine(ctx, offset, i * 20, 0.75 + (i % 3) * 0.2)
    pine(ctx, BOARD_W - offset, i * 20 + 6, 1.2 - (i % 4) * 0.16)
  }
  for (const [x, y] of [[98, 38], [125, 20], [294, 47], [268, 70], [320, 84], [226, 132],
    [198, 130], [88, 226], [178, 230], [280, 341], [308, 329], [266, 368], [300, 376],
    [265, 392], [80, 450], [114, 506], [76, 497], [90, 530], [245, 531], [281, 515], [278, 554]]) {
    pine(ctx, x, y, 0.72 + x % 7 / 12)
  }
  drawPath(ctx)
  for (const seg of BUILT_PATH.segs) {
    const p = pointAt(BUILT_PATH, seg.start + seg.len / 2)
    ctx.save()
    ctx.translate(p.x, p.y)
    ctx.rotate(p.angle)
    ctx.strokeStyle = '#573d35a1'
    ctx.lineWidth = 2.5
    ctx.beginPath()
    ctx.moveTo(-3, -5)
    ctx.lineTo(2, 0)
    ctx.lineTo(-3, 5)
    ctx.stroke()
    ctx.restore()
  }
  return tile
}

function pine(ctx: CanvasRenderingContext2D, x: number, y: number, size: number): void {
  ctx.save()
  ctx.translate(x, y)
  ctx.scale(size, size)
  ctx.fillStyle = '#10242c'
  ctx.beginPath()
  ctx.ellipse(0, 0, 12, 5, 0, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = '#725045'
  ctx.fillRect(-2, -12, 4, 12)
  for (let i = 0; i < 3; i++) {
    const r = 13 - i * 2
    const base = -5 - i * 8
    ctx.fillStyle = ['#0f3138', '#14504b', '#286a5b'][i]
    ctx.beginPath()
    ctx.moveTo(-r, base)
    ctx.lineTo(0, base - 17)
    ctx.lineTo(r, base)
    ctx.lineTo(0, base + 3)
    ctx.fill()
    ctx.fillStyle = '#0e273973'
    ctx.beginPath()
    ctx.moveTo(0, base + 3)
    ctx.lineTo(0, base - 17)
    ctx.lineTo(r, base)
    ctx.fill()
  }
  ctx.restore()
}

function drawPath(ctx: CanvasRenderingContext2D, highlight = false): void {
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  ctx.beginPath()
  ctx.moveTo(PATH[0].x, PATH[0].y)
  for (let i = 1; i < PATH.length; i++) ctx.lineTo(PATH[i].x, PATH[i].y)
  if (highlight) {
    ctx.strokeStyle = '#ffe889'
    ctx.lineWidth = 3
    ctx.stroke()
    return
  }
  ctx.strokeStyle = '#101f28'
  ctx.lineWidth = PATH_WIDTH + 12
  ctx.stroke()
  ctx.strokeStyle = '#835847'
  ctx.lineWidth = PATH_WIDTH + 8
  ctx.stroke()
  ctx.strokeStyle = '#c4926a'
  ctx.lineWidth = PATH_WIDTH
  ctx.stroke()
  ctx.lineCap = 'butt'
  ctx.setLineDash([13, 1.5])
  ctx.strokeStyle = '#e1b380'
  ctx.lineWidth = PATH_WIDTH - 4
  ctx.stroke()
  ctx.setLineDash([])
}

function drawPads(ctx: CanvasRenderingContext2D, run: Run, selectedPad: number | null): void {
  for (const pad of PADS) {
    const occupied = run.towers.some((t) => t.padId === pad.id)
    ctx.beginPath()
    ctx.arc(pad.x, pad.y, 16, 0, Math.PI * 2)
    ctx.fillStyle = selectedPad === pad.id ? '#83623d' : '#122331'
    ctx.fill()
    ctx.lineWidth = selectedPad === pad.id ? 2.5 : 1.5
    ctx.strokeStyle = selectedPad === pad.id ? '#ffe7a2' : '#8bb8ac'
    ctx.stroke()
    if (!occupied) {
      ctx.fillStyle = '#f6ecd2'
      ctx.fillRect(pad.x - 1, pad.y - 6, 2, 12)
      ctx.fillRect(pad.x - 6, pad.y - 1, 12, 2)
    }
  }
}

function drawKeep(ctx: CanvasRenderingContext2D, run: Run): void {
  const x = 180
  const y = 528
  ctx.fillStyle = '#11212e'
  roundRect(ctx, x - 32, y - 8, 64, 28, 6)
  ctx.fill()
  ctx.fillStyle = '#e7c7a1'
  roundRect(ctx, x - 25, y - 10, 50, 26, 3)
  ctx.fill()
  ctx.fillStyle = '#563442'
  roundRect(ctx, x - 7, y - 1, 14, 22, 7)
  ctx.fill()
  for (const side of [-1, 1]) {
    const cx = x + side * 21
    ctx.fillStyle = '#bd8b72'
    ctx.fillRect(cx - 8, y - 17, 16, 34)
    ctx.fillStyle = '#ffe8a0'
    ctx.fillRect(cx - 2, y - 10, 4, 8)
    ctx.fillStyle = '#da5847'
    ctx.beginPath()
    ctx.moveTo(cx - 12, y - 16)
    ctx.lineTo(cx, y - 37)
    ctx.lineTo(cx + 12, y - 16)
    ctx.fill()
  }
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

  if (selected) {
    ctx.beginPath()
    ctx.arc(pad.x, pad.y, 18, 0, Math.PI * 2)
    ctx.strokeStyle = '#ffe7c2'
    ctx.lineWidth = 2
    ctx.stroke()
  }
  ctx.fillStyle = '#122331'
  roundRect(ctx, pad.x - 10, pad.y + 10, 20, 14, 5)
  ctx.fill()
  ctx.fillStyle = '#fff6e8'
  ctx.font = '700 11px "Outfit Variable", sans-serif'
  ctx.textAlign = 'center'
  ctx.fillText(String(tower.level), pad.x, pad.y + 22)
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

  if (enemy.kind !== 'healer') {
    const w = enemy.kind === 'boss' ? 14 : 8
    ctx.fillStyle = '#342535'
    roundRect(ctx, -w, -4, w * 2, 9, 4)
    ctx.fill()
    ctx.fillStyle = slowed ? '#91eeff' : '#ffe883'
    for (const side of [-1, 1]) ctx.fillRect(side * w * 0.44 - 1, -1, 2.5, 3)
  }
  if (slowed || enemy.burnUntil > time) {
    ctx.strokeStyle = slowed ? '#76dcff' : '#ff7540'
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
  return '#c04842'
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
  ctx.font = '700 11px "Outfit Variable", sans-serif'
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
