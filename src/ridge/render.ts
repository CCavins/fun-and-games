import { drawProp, drawTruck } from './art.ts'
import { road, slope, TIRE, type Run } from './game.ts'

type Ink = CanvasRenderingContext2D
export interface View { width: number; height: number; base: number; camera: number }

function disc(ctx: Ink, x: number, y: number, r: number, color: string) {
  ctx.fillStyle = color
  ctx.beginPath()
  ctx.arc(x, y, r, 0, Math.PI * 2)
  ctx.fill()
}

function mesa(ctx: Ink, x: number, base: number, width: number, height: number, color: string, shade: string) {
  ctx.save()
  ctx.translate(x, base)
  ctx.scale(width, height)
  ctx.fillStyle = color
  ctx.beginPath()
  ctx.moveTo(-0.3, 0)
  ctx.lineTo(0.09, -0.39)
  ctx.lineTo(0.18, -0.43)
  ctx.lineTo(0.22, -0.89)
  ctx.lineTo(0.28, -1)
  ctx.lineTo(0.7, -1)
  ctx.lineTo(0.75, -0.94)
  ctx.lineTo(0.78, -0.64)
  ctx.lineTo(0.87, -0.6)
  ctx.lineTo(0.93, -0.28)
  ctx.lineTo(1.38, 0)
  ctx.fill()
  ctx.fillStyle = shade
  ctx.beginPath()
  ctx.moveTo(0.28, -1)
  ctx.lineTo(0.46, -1)
  ctx.lineTo(0.39, -0.88)
  ctx.lineTo(0.34, -0.4)
  ctx.lineTo(0.55, -0.34)
  ctx.lineTo(0.21, 0)
  ctx.lineTo(-0.3, 0)
  ctx.lineTo(0.09, -0.39)
  ctx.lineTo(0.18, -0.43)
  ctx.lineTo(0.22, -0.89)
  ctx.fill()
  ctx.restore()
}

export function drawSky(ctx: Ink, { width, height, base, camera }: View) {
  const sky = ctx.createLinearGradient(0, 0, 0, base)
  sky.addColorStop(0, '#656acb')
  sky.addColorStop(0.36, '#fc8e86')
  sky.addColorStop(0.7, '#ffcc78')
  sky.addColorStop(1, '#ffed9a')
  ctx.fillStyle = sky
  ctx.fillRect(-16, -16, width + 32, height + 32)
  const sx = width * 0.74, sy = base * 0.49
  const radius = Math.min(70, height * 0.115)
  disc(ctx, sx, sy, radius * 1.4, '#ffe58340')
  disc(ctx, sx, sy, radius * 1.16, '#ffe58360')
  disc(ctx, sx, sy, radius, '#fff3b7')
  for (let i = 0; i < 16; i++) {
    const x = ((i * 157 - camera * 0.07) % (width + 240) + width + 240) % (width + 240) - 150
    const y = (i * 103 + 45) % (base * 0.74)
    ctx.fillStyle = '#fff1cd66'
    ctx.beginPath()
    ctx.roundRect(x, y, 47 + i % 5 * 21, 4 + i % 3 * 2, 6)
    ctx.roundRect(x + 20, y - 5, 24 + i % 4 * 11, 10, 5)
    ctx.fill()
  }
  for (const far of [true, false]) {
    const offset = camera * (far ? 0.13 : 0.29)
    const horizon = base - (far ? 58 : 20)
    const gap = far ? 145 : 195
    for (let i = Math.floor(offset / gap) - 2; i * gap - offset < width + gap; i++) {
      const h = (far ? base * 0.24 : base * 0.14) + Math.sin(i * 23) * 43
      mesa(ctx, i * gap - offset, horizon, gap, h, far ? '#eb9166' : '#ae5860', far ? '#d47965' : '#904766')
    }
    ctx.fillStyle = far ? '#eb9166' : '#ae5860'
    ctx.fillRect(-16, horizon - 1, width + 32, height)
  }
  // Cacti in the near layer scroll more slowly than the track.
  const shift = camera * 0.67
  for (let i = Math.floor(shift / 222) - 1; i * 222 - shift < width + 30; i++) {
    const x = i * 222 - shift + 35
    const y = base - 76 - Math.sin(i * 3.7) * 24
    ctx.lineCap = 'round'
    ctx.lineWidth = 9
    ctx.strokeStyle = '#67395a'
    ctx.beginPath()
    ctx.moveTo(x, base + 50)
    ctx.lineTo(x, y)
    ctx.moveTo(x - 14, y + 21)
    ctx.lineTo(x - 14, y + 38)
    ctx.lineTo(x, y + 38)
    ctx.lineTo(x + 14, y + 30)
    ctx.lineTo(x + 14, y + 13)
    ctx.stroke()
  }
}

function drawTrack(ctx: Ink, view: View) {
  const start = Math.floor((view.camera - 20) / 8) * 8
  const end = start + view.width + 56
  ctx.beginPath()
  for (let x = start; x <= end; x += 8) ctx.lineTo(x, -road(x))
  ctx.lineTo(end, view.height)
  ctx.lineTo(start, view.height)
  ctx.closePath()
  ctx.fillStyle = '#542d46'
  ctx.fill()
  ctx.save()
  ctx.clip()
  for (const [size, color] of [[68, '#753643'], [36, '#b55438'], [15, '#f28b3b'], [5, '#ffdb81']] as const) {
    ctx.lineWidth = size
    ctx.strokeStyle = color
    ctx.stroke()
  }
  for (let x = start; x < end; x += 8) {
    const y = -road(x) + 10 + Math.abs(Math.sin(x * 5)) * 56
    disc(ctx, x, y, 1.8 + Math.sin(x), '#321e39aa')
    disc(ctx, x + 4, y + 32, 3, '#753643')
  }
  ctx.restore()
}

export function drawRamp(ctx: Ink) {
  ctx.fillStyle = '#31233f'
  ctx.beginPath()
  ctx.moveTo(-66, 5)
  ctx.lineTo(0, -23)
  ctx.lineTo(0, 7)
  ctx.closePath()
  ctx.fill()
  ctx.rotate(-0.4)
  ctx.fillStyle = '#ffbf34'
  ctx.fillRect(-59, -22, 68, 6)
  for (let i = 0; i < 6; i++) {
    ctx.fillStyle = '#33243c'
    ctx.fillRect(i * 11 - 54, -22, 4, 6)
  }
}

/** Leaves world coordinates active for the game's particles and score popups. */
export function drawWorld(ctx: Ink, run: Run, view: View, reduce: boolean) {
  drawSky(ctx, view)
  ctx.translate(-view.camera, view.base)
  drawTrack(ctx, view)
  for (const prop of run.props) {
    if (prop.x > view.camera + view.width + 70) continue
    ctx.save()
    ctx.translate(prop.x, -road(prop.x) - prop.height)
    if (!prop.height) ctx.rotate(slope(prop.x))
    if (prop.kind === 'ramp') drawRamp(ctx)
    else if (prop.kind === 'kicker') {
      ctx.translate(0, 3)
      ctx.scale(1.45, 1.6)
      drawRamp(ctx)
    } else drawProp(ctx, prop.kind, 0, 0)
    ctx.restore()
  }
  ctx.save()
  ctx.translate(run.x, -road(run.x))
  ctx.rotate(slope(run.x))
  ctx.fillStyle = '#25153570'
  ctx.beginPath()
  ctx.ellipse(0, 2, 40, 5, 0, 0, Math.PI * 2)
  ctx.fill()
  ctx.restore()
  if (run.safe && !reduce && Math.floor(run.safe * 8) % 2) ctx.globalAlpha = 0.55
  drawTruck(ctx, run.x, -run.y, run.angle, run.x / TIRE, run.boost > 0)
  ctx.globalAlpha = 1
}
