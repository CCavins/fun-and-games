import { ARC, FLIPPER, GATE, GUIDES, H, LANE, LANES, R, SEPARATORS, SLINGS, W, ghostX, mission, type Ball, type Run } from './game.ts'
import { tableOf, type Point, type TableId } from './tables.ts'

/** The score display sits above the playfield on the same canvas. */
export const HEAD = 40
export const VIEW_H = H + HEAD

export const THEMES: Record<TableId, { rail: string; edge: string; glow: string; sling: string; panel: string; lamp: string }> = {
  orbit: { rail: '#b9d2ff', edge: '#2b2f6e', glow: '#5ad7ff', sling: '#ff6fd8', panel: '#14123a', lamp: '#ffe66b' },
  manor: { rail: '#d3c4ff', edge: '#2c1b42', glow: '#ffb347', sling: '#79e8bd', panel: '#1b1030', lamp: '#ffd166' },
  temple: { rail: '#ffdc8c', edge: '#503712', glow: '#63f0ad', sling: '#ff8a5c', panel: '#10281f', lamp: '#fff08a' },
}

/** Which cell of the toy sheet belongs to each table. */
const TOY: Record<TableId, number> = { orbit: 0, manor: 1, temple: 2 }

export interface Art { tables: Record<TableId, HTMLImageElement>; toys: HTMLImageElement }
/** Seconds each part stays lit after being hit. */
export interface Lights { bumpers: number[]; slings: [number, number]; spin: number; turn: number }

export const darkLights = (): Lights => ({ bumpers: [0, 0, 0, 0], slings: [0, 0], spin: 0, turn: 0 })

function toy(ctx: CanvasRenderingContext2D, art: Art, cell: number, x: number, y: number, size: number): void {
  const side = art.toys.naturalWidth / 3
  ctx.drawImage(art.toys, cell % 3 * side, Math.floor(cell / 3) * side, side, side, x - size / 2, y - size / 2, size, size)
}

function trace(ctx: CanvasRenderingContext2D, points: readonly Point[]): void {
  ctx.beginPath()
  points.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))
}

/** A rail: a dark edge with a bright strip along the top. */
function rail(ctx: CanvasRenderingContext2D, points: readonly Point[], theme: (typeof THEMES)[TableId], width = 5): void {
  trace(ctx, points)
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  ctx.strokeStyle = theme.edge
  ctx.lineWidth = width + 3
  ctx.stroke()
  ctx.strokeStyle = theme.rail
  ctx.lineWidth = width - 2
  ctx.stroke()
}

/** Everything that never moves, painted once per table. */
export function paintBoard(art: Art, id: TableId): HTMLCanvasElement {
  const board = document.createElement('canvas')
  board.width = W * 3
  board.height = H * 3
  const ctx = board.getContext('2d')!
  ctx.scale(3, 3)
  const table = tableOf(id)
  const theme = THEMES[id]
  const image = art.tables[id]
  // The art is a little taller than the field, so trim its top and bottom.
  const tall = image.naturalWidth * H / W
  ctx.drawImage(image, 0, (image.naturalHeight - tall) / 2, image.naturalWidth, tall, 0, 0, W, H)
  ctx.fillStyle = 'rgba(8, 6, 24, .28)'
  ctx.fillRect(0, 0, W, H)
  // Outside the walls is darker, so the play area reads at a glance.
  ctx.fillStyle = 'rgba(8, 6, 24, .55)'
  trace(ctx, [[10, 600], [10, 160], ...ARC, [350, 160], [350, 600]])
  ctx.lineTo(W, H)
  ctx.lineTo(W, 0)
  ctx.lineTo(0, 0)
  ctx.lineTo(0, H)
  ctx.closePath()
  ctx.fill()

  rail(ctx, [[10, 600], [10, 160], ...ARC, [350, 160], [LANE.right, LANE.floor]], theme, 6)
  rail(ctx, [[LANE.left, 170], [LANE.left, 600]], theme)
  for (const points of GUIDES) rail(ctx, points, theme)
  for (const [x1, y1, x2, y2] of SEPARATORS) rail(ctx, [[x1, y1], [x2, y2]], theme, 5)
  for (const [x1, y1, x2, y2] of table.ramp.rails) rail(ctx, [[x1, y1], [x2, y2]], theme, 4)
  for (const bank of table.banks) {
    trace(ctx, bank.wedge)
    ctx.closePath()
    ctx.fillStyle = theme.edge
    ctx.fill()
    ctx.strokeStyle = theme.rail
    ctx.lineWidth = 2
    ctx.stroke()
  }
  // Arrows pointing up into the ramp.
  const [mx, my] = table.ramp.mouth
  ctx.fillStyle = theme.glow
  for (let i = 0; i < 3; i++) {
    ctx.globalAlpha = 0.85 - i * 0.22
    trace(ctx, [[mx - 9, my + 46 + i * 13], [mx, my + 36 + i * 13], [mx + 9, my + 46 + i * 13], [mx, my + 42 + i * 13]])
    ctx.fill()
  }
  ctx.globalAlpha = 1
  return board
}

function glow(ctx: CanvasRenderingContext2D, x: number, y: number, radius: number, color: string, alpha = 1): void {
  const light = ctx.createRadialGradient(x, y, 0, x, y, radius)
  light.addColorStop(0, color)
  light.addColorStop(1, `${color}00`)
  ctx.globalAlpha = alpha
  ctx.fillStyle = light
  ctx.beginPath()
  ctx.arc(x, y, radius, 0, Math.PI * 2)
  ctx.fill()
  ctx.globalAlpha = 1
}

function lamp(ctx: CanvasRenderingContext2D, x: number, y: number, on: boolean, color: string, label = ''): void {
  if (on) glow(ctx, x, y, 17, color, 0.8)
  ctx.beginPath()
  ctx.arc(x, y, 7, 0, Math.PI * 2)
  ctx.fillStyle = on ? color : 'rgba(20, 18, 48, .75)'
  ctx.fill()
  ctx.strokeStyle = 'rgba(255, 255, 255, .55)'
  ctx.lineWidth = 1.5
  ctx.stroke()
  if (!label) return
  ctx.fillStyle = on ? '#2a1c00' : '#ffffffb0'
  ctx.font = '900 9px "Outfit Variable", sans-serif'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(label, x, y + 0.5)
}

function silver(ctx: CanvasRenderingContext2D, x: number, y: number, r: number): void {
  ctx.fillStyle = 'rgba(0, 0, 0, .35)'
  ctx.beginPath()
  ctx.ellipse(x + 3, y + 4, r, r * 0.85, 0, 0, Math.PI * 2)
  ctx.fill()
  const shine = ctx.createRadialGradient(x - r * 0.4, y - r * 0.45, 1, x, y, r)
  shine.addColorStop(0, '#ffffff')
  shine.addColorStop(0.35, '#dbe4f2')
  shine.addColorStop(0.8, '#7f8aa8')
  shine.addColorStop(1, '#4a5272')
  ctx.fillStyle = shine
  ctx.beginPath()
  ctx.arc(x, y, r, 0, Math.PI * 2)
  ctx.fill()
}

function flipper(ctx: CanvasRenderingContext2D, x: number, angle: number, theme: (typeof THEMES)[TableId]): void {
  ctx.save()
  ctx.translate(x, FLIPPER.y)
  ctx.rotate(angle)
  const bar = (grow: number, color: string) => {
    const base = 8 + grow
    const tip = 4.5 + grow
    ctx.fillStyle = color
    ctx.beginPath()
    ctx.arc(0, 0, base, Math.PI / 2, -Math.PI / 2)
    ctx.lineTo(FLIPPER.length, -tip)
    ctx.arc(FLIPPER.length, 0, tip, -Math.PI / 2, Math.PI / 2)
    ctx.closePath()
    ctx.fill()
  }
  bar(2, theme.edge)
  bar(0, theme.sling)
  ctx.fillStyle = 'rgba(255, 255, 255, .45)'
  ctx.fillRect(4, -4.5, FLIPPER.length - 12, 2.5)
  ctx.fillStyle = '#fff'
  ctx.beginPath()
  ctx.arc(0, 0, 3.5, 0, Math.PI * 2)
  ctx.fill()
  ctx.restore()
}

function track(ctx: CanvasRenderingContext2D, path: readonly Point[], theme: (typeof THEMES)[TableId]): void {
  trace(ctx, path)
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  ctx.strokeStyle = `${theme.glow}24`
  ctx.lineWidth = 24
  ctx.stroke()
  // Two thin wires, so the table shows through.
  for (const side of [-11, 11]) {
    ctx.beginPath()
    path.forEach(([x, y], i) => {
      const [ax, ay] = path[Math.max(0, i - 1)]!
      const [bx, by] = path[Math.min(path.length - 1, i + 1)]!
      const size = Math.hypot(bx - ax, by - ay) || 1
      const px = x - (by - ay) / size * side
      const py = y + (bx - ax) / size * side
      if (i) ctx.lineTo(px, py)
      else ctx.moveTo(px, py)
    })
    ctx.strokeStyle = `${theme.rail}b0`
    ctx.lineWidth = 2
    ctx.stroke()
  }
}

/** Draw the playfield in its own coordinates. */
export function drawTable(ctx: CanvasRenderingContext2D, board: HTMLCanvasElement, art: Art, run: Run, lights: Lights, clock: number): void {
  const table = tableOf(run.table)
  const theme = THEMES[run.table]
  const pulse = 0.5 + Math.sin(clock * 5) * 0.5
  ctx.drawImage(board, 0, 0, W, H)

  // Top lanes, skill shot and kickback lamps.
  LANES.forEach(([x, y], i) => lamp(ctx, x, y, run.lanes[i]! || (run.skill === i && pulse > 0.4), run.skill === i && !run.lanes[i] ? '#ff7aa8' : theme.lamp))
  lamp(ctx, 20, 476, run.kickback, '#6bff9e', 'K')
  if (run.lockLit) lamp(ctx, table.scoop.x, table.scoop.y + 28, pulse > 0.35, '#ff7a5c', 'L')
  for (let i = 0; i < run.locked; i++) silver(ctx, table.scoop.x - 8 + i * 16, table.scoop.y - 30, 6)

  // Spinner: its blade squashes as it turns.
  const [sx, sy, ex] = table.spinner
  const flat = Math.abs(Math.cos(lights.turn))
  rail(ctx, [[sx + 2, sy], [ex - 2, sy]], theme, 3)
  const half = 2 + flat * 7
  ctx.beginPath()
  ctx.roundRect?.(sx + 8, sy - half, ex - sx - 16, half * 2, Math.min(5, half))
  ctx.fillStyle = lights.spin > 0 ? theme.lamp : theme.glow
  ctx.fill()
  ctx.strokeStyle = theme.edge
  ctx.lineWidth = 2
  ctx.stroke()
  ctx.fillStyle = 'rgba(255, 255, 255, .6)'
  ctx.fillRect(sx + 12, sy - half * 0.55, ex - sx - 24, Math.max(1, half * 0.35))

  // Scoop: a lit hole under its themed toy.
  const { x: hx, y: hy } = table.scoop
  glow(ctx, hx, hy, 28, theme.glow, 0.35 + pulse * 0.25)
  ctx.fillStyle = '#05040f'
  ctx.beginPath()
  ctx.arc(hx, hy, 13, 0, Math.PI * 2)
  ctx.fill()
  ctx.strokeStyle = theme.rail
  ctx.lineWidth = 3
  ctx.stroke()
  if (run.table === 'orbit') toy(ctx, art, 3, hx, hy - 17, 40)
  if (run.table === 'temple') toy(ctx, art, 5, hx, hy - 6, 50)
  if (run.table === 'manor') {
    ctx.fillStyle = theme.edge
    ctx.beginPath()
    ctx.moveTo(hx - 20, hy - 8)
    ctx.lineTo(hx - 20, hy - 22)
    ctx.quadraticCurveTo(hx, hy - 44, hx + 20, hy - 22)
    ctx.lineTo(hx + 20, hy - 8)
    ctx.closePath()
    ctx.fill()
    ctx.strokeStyle = theme.rail
    ctx.lineWidth = 2
    ctx.stroke()
    ctx.fillStyle = theme.glow
    ctx.fillRect(hx - 2, hy - 30, 4, 16)
    ctx.fillRect(hx - 7, hy - 25, 14, 4)
  }

  // Drop targets.
  table.banks.forEach((bank, i) => {
    bank.targets.forEach(([x1, y1, x2, y2], t) => {
      const down = Boolean(run.down[i]! & 1 << t)
      ctx.lineCap = 'round'
      ctx.beginPath()
      ctx.moveTo(x1, y1 + 1)
      ctx.lineTo(x2, y2 - 1)
      ctx.strokeStyle = down ? 'rgba(10, 8, 30, .5)' : theme.edge
      ctx.lineWidth = down ? 4 : 9
      ctx.stroke()
      if (down) return
      ctx.strokeStyle = theme.lamp
      ctx.lineWidth = 5
      ctx.stroke()
    })
  })

  // Bumpers.
  table.bumpers.forEach((bumper, i) => {
    const lit = lights.bumpers[i]! / 0.18
    ctx.fillStyle = 'rgba(0, 0, 0, .35)'
    ctx.beginPath()
    ctx.arc(bumper.x + 3, bumper.y + 5, bumper.r + 2, 0, Math.PI * 2)
    ctx.fill()
    if (lit > 0) glow(ctx, bumper.x, bumper.y, bumper.r * 2.3, theme.lamp, lit)
    toy(ctx, art, TOY[run.table], bumper.x, bumper.y, bumper.r * 2.35 * (1 + Math.max(0, lit) * 0.14))
  })

  if (table.ghost) {
    const x = ghostX(run)
    toy(ctx, art, 4, x, table.ghost.y - 3 + Math.sin(clock * 4) * 2, table.ghost.r * 2.7)
  }
  if (table.wheel) {
    const { x, y, arm } = table.wheel
    for (const offset of [0, Math.PI / 2]) {
      const dx = Math.cos(run.wheel + offset) * arm
      const dy = Math.sin(run.wheel + offset) * arm
      rail(ctx, [[x - dx, y - dy], [x + dx, y + dy]], theme, 7)
    }
    ctx.fillStyle = theme.lamp
    ctx.beginPath()
    ctx.arc(x, y, 6, 0, Math.PI * 2)
    ctx.fill()
  }

  SLINGS.forEach(([top, low, corner], i) => {
    const lit = lights.slings[i]! > 0
    trace(ctx, [top, low, corner])
    ctx.closePath()
    ctx.fillStyle = lit ? theme.lamp : theme.edge
    ctx.fill()
    ctx.lineJoin = 'round'
    ctx.lineWidth = 3
    ctx.strokeStyle = theme.rail
    ctx.stroke()
    rail(ctx, [top, low], { ...theme, rail: lit ? '#fff' : theme.sling }, 6)
  })

  // The gate out of the plunger lane, and the plunger itself.
  rail(ctx, [[GATE[0], GATE[1]], [GATE[2], GATE[3]]], theme, 3.5)
  const pull = Math.max(0, run.plunge)
  const top = LANE.floor + pull * 14
  ctx.strokeStyle = theme.rail
  ctx.lineWidth = 2
  ctx.beginPath()
  for (let i = 0; i <= 8; i++) {
    const y = top + (H - 2 - top) * i / 8
    ctx.lineTo(LANE.x + (i % 2 ? 7 : -7), y)
  }
  ctx.stroke()
  ctx.fillStyle = theme.sling
  ctx.fillRect(LANE.x - 10, top - 2, 20, 5)
  if (run.plunge >= 0) {
    ctx.fillStyle = 'rgba(10, 8, 30, .75)'
    ctx.fillRect(LANE.x - 6, 420, 12, 130)
    ctx.fillStyle = theme.lamp
    ctx.fillRect(LANE.x - 4, 548 - 126 * pull, 8, 126 * pull)
  }

  // Ball save light between the flippers.
  if (run.save > 0 && (run.save > 3 || pulse > 0.5)) {
    ctx.fillStyle = theme.lamp
    ctx.font = '900 11px "Outfit Variable", sans-serif'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText('BALL SAVE', 166, 514)
  }

  const onTrack = (ball: Ball) => ball.ramp >= 0 && !ball.kicked
  for (const ball of run.balls) {
    if (onTrack(ball) || ball.held > 0) continue
    silver(ctx, ball.x, ball.y + (ball.y > LANE.floor - R - 4 && run.plunge > 0 ? run.plunge * 14 : 0), R)
  }
  flipper(ctx, FLIPPER.left, run.left, theme)
  flipper(ctx, FLIPPER.right, Math.PI - run.right, theme)
  track(ctx, table.ramp.path, theme)
  for (const ball of run.balls) if (onTrack(ball)) silver(ctx, ball.x, ball.y, R + 1.5)
}

/** The score display above the table. */
export function drawHead(ctx: CanvasRenderingContext2D, run: Run, message: string): void {
  const theme = THEMES[run.table]
  ctx.fillStyle = theme.panel
  ctx.fillRect(0, 0, W, HEAD)
  ctx.fillStyle = theme.rail
  ctx.fillRect(0, HEAD - 2, W, 2)
  ctx.textBaseline = 'alphabetic'
  ctx.textAlign = 'left'
  ctx.fillStyle = '#fff'
  ctx.font = '900 21px "Outfit Variable", sans-serif'
  ctx.fillText(run.score.toLocaleString(), 10, 21)
  ctx.textAlign = 'right'
  ctx.font = '800 12px "Outfit Variable", sans-serif'
  ctx.fillStyle = theme.lamp
  const extra = run.extra ? ` +${run.extra}` : ''
  ctx.fillText(`BALL ${run.ball}/3${extra}   x${run.mult}`, W - 10, 17)
  ctx.textAlign = 'left'
  ctx.font = '700 12px "Outfit Variable", sans-serif'
  ctx.fillStyle = message ? theme.lamp : '#cfd2ff'
  const goal = mission(run)
  const status = run.multiball ? 'MULTIBALL: ramp scores the jackpot' : run.frenzy > 0 ? `DOUBLE POINTS ${Math.ceil(run.frenzy)}s` : `${goal.label} ${run.progress}/${goal.need}`
  ctx.fillText(message || status, 10, 34, W - 20)
}
