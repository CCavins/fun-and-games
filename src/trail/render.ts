import { HEIGHT, ROWS, TILE, levelOf, liftX, type Run } from './game.ts'

export const THEMES = [
  { name: 'Clover Meadow', sky: ['#62c4ff', '#d8f4ff'], far: '#a9dfa0', near: '#6cc46b', dirt: '#a8673d', dark: '#8a5030', top: '#52bf47', lip: '#8ee05f', night: false, snow: false },
  { name: 'Maple Woods', sky: ['#ff9a6e', '#ffe3ae'], far: '#d98377', near: '#a95468', dirt: '#7d4a3d', dark: '#643830', top: '#e8852f', lip: '#ffc04d', night: false, snow: false },
  { name: 'Frost Hills', sky: ['#8fb8ee', '#eef7ff'], far: '#cddcf3', near: '#9fb9e2', dirt: '#7385b0', dark: '#5d6d96', top: '#e8f3ff', lip: '#ffffff', night: false, snow: true },
  { name: 'Moonlit Hollow', sky: ['#121945', '#45438f'], far: '#2e3473', near: '#222861', dirt: '#54447a', dark: '#40345f', top: '#3fbf9d', lip: '#8ff0c8', night: true, snow: false },
]

export const themeOf = (level: number) => THEMES[(level - 1) % THEMES.length]!

export interface View {
  /** The visible part of the course, in world units. */
  camera: number
  width: number
  /** Includes any extra sky above the course. */
  height: number
}

const INK = '#2a1b3d'
const wrap = (value: number, size: number) => ((value % size) + size) % size

function blob(ctx: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number, fill: string, stroke = true, tilt = 0): void {
  ctx.beginPath()
  ctx.ellipse(x, y, rx, ry, tilt, 0, Math.PI * 2)
  ctx.fillStyle = fill
  ctx.fill()
  if (stroke) ctx.stroke()
}

function shape(ctx: CanvasRenderingContext2D, points: number[], fill: string, stroke = true): void {
  ctx.beginPath()
  ctx.moveTo(points[0]!, points[1]!)
  for (let i = 2; i < points.length; i += 2) ctx.lineTo(points[i]!, points[i + 1]!)
  ctx.closePath()
  ctx.fillStyle = fill
  ctx.fill()
  if (stroke) ctx.stroke()
}

/** Sky, clouds and two layers of scenery, each drifting at its own pace. */
export function drawSky(ctx: CanvasRenderingContext2D, view: View, level: number, clock: number): void {
  const theme = themeOf(level)
  const { width, height, camera } = view
  const top = HEIGHT - height
  const sky = ctx.createLinearGradient(0, top, 0, HEIGHT)
  sky.addColorStop(0, theme.sky[0]!)
  sky.addColorStop(1, theme.sky[1]!)
  ctx.fillStyle = sky
  ctx.fillRect(-20, top - 20, width + 40, height + 40)

  if (theme.night) {
    ctx.fillStyle = '#fff'
    for (let i = 0; i < 60; i++) {
      ctx.globalAlpha = 0.35 + 0.35 * Math.sin(clock * 2 + i)
      ctx.fillRect(wrap(i * 83 - camera * 0.04, width), top + (i * 47) % (height - 130), 2, 2)
    }
    ctx.globalAlpha = 1
    blob(ctx, width - 60, top + 70, 26, 26, '#fdf3c0', false)
    blob(ctx, width - 50, top + 62, 22, 22, theme.sky[0]!, false)
  } else {
    blob(ctx, width - 58, top + 68, 34, 34, '#fff8', false)
    blob(ctx, width - 58, top + 68, 25, 25, '#fff3a6', false)
  }

  ctx.fillStyle = theme.night ? '#ffffff14' : '#ffffffd0'
  for (let i = 0; i < 5; i++) {
    const x = wrap(i * 190 - camera * 0.12 - clock * 4, width + 160) - 80
    const y = top + 36 + (i * 71) % Math.max(60, height * 0.38)
    ctx.beginPath()
    ctx.arc(x, y, 17, 0, Math.PI * 2)
    ctx.arc(x + 20, y - 10, 21, 0, Math.PI * 2)
    ctx.arc(x + 44, y, 16, 0, Math.PI * 2)
    ctx.roundRect(x - 16, y - 2, 76, 19, 9)
    ctx.fill()
  }

  for (const [speed, base, tall, color] of [[0.2, 250, 62, theme.far], [0.42, 305, 46, theme.near]] as const) {
    ctx.fillStyle = color
    ctx.beginPath()
    ctx.moveTo(-10, HEIGHT)
    for (let x = -10; x <= width + 10; x += 10) {
      const at = x + camera * speed
      ctx.lineTo(x, base - Math.abs(Math.sin(at / 97) * tall) - Math.sin(at / 41) * 9)
    }
    ctx.lineTo(width + 10, HEIGHT)
    ctx.fill()
    // Trees along each ridge.
    const spacing = speed < 0.3 ? 127 : 171
    const first = Math.floor(camera * speed / spacing)
    for (let i = first - 1; i < first + width / spacing + 2; i++) {
      const at = i * spacing + wrap(i * 53, 60)
      const x = at - camera * speed
      const y = base - Math.abs(Math.sin(at / 97) * tall) - Math.sin(at / 41) * 9 + 8
      const size = speed < 0.3 ? 0.7 : 1
      ctx.fillStyle = color
      if (theme.snow || theme.night) {
        ctx.beginPath()
        ctx.moveTo(x, y - 52 * size)
        ctx.lineTo(x + 17 * size, y)
        ctx.lineTo(x - 17 * size, y)
        ctx.fill()
      } else {
        ctx.fillRect(x - 3 * size, y - 24 * size, 6 * size, 26 * size)
        ctx.beginPath()
        ctx.arc(x, y - 34 * size, 17 * size, 0, Math.PI * 2)
        ctx.arc(x - 11 * size, y - 23 * size, 11 * size, 0, Math.PI * 2)
        ctx.arc(x + 11 * size, y - 23 * size, 11 * size, 0, Math.PI * 2)
        ctx.fill()
      }
    }
  }
}

function drawGround(ctx: CanvasRenderingContext2D, run: Run, view: View): void {
  const level = levelOf(run)
  const theme = themeOf(run.level)
  const first = Math.max(0, Math.floor(view.camera / TILE) - 1)
  const last = Math.min(level.cols, first + Math.ceil(view.width / TILE) + 3)
  let col = first
  while (col < last) {
    const row = level.ground[col]!
    let end = col + 1
    while (end < last && level.ground[end] === row) end++
    if (row < ROWS) {
      const x = col * TILE
      const w = (end - col) * TILE
      const y = row * TILE
      const openLeft = col === 0 || (level.ground[col - 1] ?? ROWS) > row
      const openRight = (level.ground[end] ?? ROWS) > row
      ctx.fillStyle = theme.dirt
      ctx.fillRect(x, y, w + 0.6, HEIGHT - y + 40)
      ctx.fillStyle = theme.dark
      for (let c = col; c < end; c++) {
        for (let i = 0; i < 5; i++) {
          const sx = c * TILE + wrap(c * 37 + i * 19, 26) + 3
          const sy = y + 16 + wrap(c * 23 + i * 31, HEIGHT - y - 4)
          ctx.beginPath()
          ctx.ellipse(sx, sy, 4, 3, 0, 0, Math.PI * 2)
          ctx.fill()
        }
      }
      ctx.fillStyle = theme.top
      ctx.beginPath()
      ctx.roundRect(x - (openLeft ? 3 : 0), y, w + (openLeft ? 3 : 0) + (openRight ? 3 : 0.6), 12, [openLeft ? 7 : 0, openRight ? 7 : 0, openRight ? 7 : 0, openLeft ? 7 : 0])
      ctx.fill()
      for (let at = x + 8; at < x + w - 4; at += 16) {
        ctx.beginPath()
        ctx.arc(at, y + 11, 5, 0, Math.PI)
        ctx.fill()
      }
      ctx.fillStyle = theme.lip
      ctx.fillRect(x - (openLeft ? 1 : 0), y, w + (openLeft ? 1 : 0) + (openRight ? 1 : 0.6), 4)
    } else {
      // Darkness in the gap, so a pit never passes for scenery.
      const depth = ctx.createLinearGradient(0, HEIGHT - 80, 0, HEIGHT)
      depth.addColorStop(0, '#1a0f2b00')
      depth.addColorStop(1, '#1a0f2bd0')
      ctx.fillStyle = depth
      ctx.fillRect(col * TILE, HEIGHT - 80, (end - col) * TILE, 120)
    }
    col = end
  }
}

export function drawAcorn(ctx: CanvasRenderingContext2D, x: number, y: number, size = 1): void {
  ctx.save()
  ctx.translate(x, y)
  ctx.scale(size, size)
  ctx.strokeStyle = INK
  ctx.lineWidth = 1.5
  blob(ctx, 0, 2, 6.5, 7.5, '#f2a93b')
  ctx.beginPath()
  ctx.ellipse(0, -2, 8, 5.5, 0, Math.PI, Math.PI * 2)
  ctx.closePath()
  ctx.fillStyle = '#8a5325'
  ctx.fill()
  ctx.stroke()
  ctx.fillStyle = INK
  ctx.fillRect(-1, -10, 2.5, 4)
  blob(ctx, -2.5, 3, 1.6, 2.6, '#ffe2a0', false)
  ctx.restore()
}

function drawBlocks(ctx: CanvasRenderingContext2D, run: Run, clock: number, bumps: Map<number, number>): void {
  const level = levelOf(run)
  ctx.lineWidth = 2
  ctx.strokeStyle = INK
  level.blocks.forEach((block, i) => {
    const x = block.col * TILE
    const since = clock - (bumps.get(i) ?? -9)
    const y = block.row * TILE - (since < 0.18 ? Math.sin(since / 0.18 * Math.PI) * 7 : 0)
    const spent = run.used.includes(i)
    const prize = block.gift && !spent
    ctx.fillStyle = prize ? '#ffc53a' : block.gift ? '#a98d78' : '#d9804a'
    ctx.beginPath()
    ctx.roundRect(x + 1, y + 1, TILE - 2, TILE - 2, 6)
    ctx.fill()
    ctx.stroke()
    ctx.fillStyle = '#ffffff55'
    ctx.fillRect(x + 4, y + 4, TILE - 8, 3)
    if (prize) {
      ctx.fillStyle = INK
      ctx.font = '900 20px "Outfit Variable", sans-serif'
      ctx.textAlign = 'center'
      ctx.fillText('?', x + TILE / 2, y + 23)
    } else if (!block.gift) {
      ctx.strokeStyle = '#7a3f27'
      ctx.beginPath()
      ctx.moveTo(x + 2, y + 16)
      ctx.lineTo(x + 30, y + 16)
      ctx.moveTo(x + 16, y + 3)
      ctx.lineTo(x + 16, y + 16)
      ctx.moveTo(x + 9, y + 16)
      ctx.lineTo(x + 9, y + 30)
      ctx.moveTo(x + 23, y + 16)
      ctx.lineTo(x + 23, y + 30)
      ctx.stroke()
      ctx.strokeStyle = INK
    }
  })
}

function drawFittings(ctx: CanvasRenderingContext2D, run: Run, clock: number): void {
  const level = levelOf(run)
  ctx.lineWidth = 2
  ctx.strokeStyle = INK
  for (const ledge of level.ledges) {
    const x = ledge.col * TILE
    const y = ledge.row * TILE
    ctx.fillStyle = '#b5763f'
    ctx.beginPath()
    ctx.roundRect(x, y, ledge.width * TILE, 14, 7)
    ctx.fill()
    ctx.stroke()
    ctx.fillStyle = themeOf(run.level).lip
    ctx.fillRect(x + 6, y + 1.5, ledge.width * TILE - 12, 3.5)
    for (let i = 0; i < ledge.width; i++) blob(ctx, x + 16 + i * TILE, y + 9, 3, 2, '#8a5325', false)
  }
  for (const lift of level.lifts) {
    const x = liftX(lift, run.clock)
    ctx.fillStyle = '#7b86b8'
    ctx.beginPath()
    ctx.roundRect(x, lift.y, lift.width, 15, 6)
    ctx.fill()
    ctx.stroke()
    ctx.fillStyle = '#ffd23f'
    for (let i = 8; i < lift.width - 8; i += 18) shape(ctx, [x + i, lift.y + 4, x + i + 7, lift.y + 7.5, x + i, lift.y + 11], '#ffd23f', false)
  }
  for (const col of level.spikes) {
    const x = col * TILE
    const y = level.ground[col]! * TILE
    for (let i = 0; i < 3; i++) shape(ctx, [x + i * 10.6, y + 2, x + i * 10.6 + 5.3, y - 14 - (i === 1 ? 3 : 0), x + i * 10.6 + 10.6, y + 2], '#8b3566')
  }
  for (const col of level.springs) {
    const x = col * TILE + TILE / 2
    const y = level.ground[col]! * TILE
    ctx.fillStyle = '#fbe9cd'
    ctx.beginPath()
    ctx.roundRect(x - 6, y - 10, 12, 11, 4)
    ctx.fill()
    ctx.stroke()
    ctx.beginPath()
    ctx.ellipse(x, y - 9, 16, 11, 0, Math.PI, Math.PI * 2)
    ctx.closePath()
    ctx.fillStyle = '#ff5a68'
    ctx.fill()
    ctx.stroke()
    blob(ctx, x - 7, y - 13, 3, 2.4, '#fff', false)
    blob(ctx, x + 5, y - 15, 3.5, 2.8, '#fff', false)
  }

  // The halfway lantern and the finishing flag.
  const post = (col: number) => (level.ground[Math.min(level.cols - 1, Math.floor(col / TILE))] ?? 10) * TILE
  const check = level.checkpoint
  if (check) {
    const y = post(check)
    ctx.fillStyle = '#6e4a3a'
    ctx.fillRect(check - 2.5, y - 46, 5, 46)
    if (run.check) blob(ctx, check, y - 50, 18, 18, '#ffe36a55', false)
    ctx.beginPath()
    ctx.roundRect(check - 8, y - 60, 16, 20, 6)
    ctx.fillStyle = run.check ? '#ffd23f' : '#8d93a8'
    ctx.fill()
    ctx.stroke()
  }
  const y = post(level.goal)
  ctx.fillStyle = '#f4f1ff'
  ctx.fillRect(level.goal - 2.5, y - 120, 5, 120)
  blob(ctx, level.goal, y - 122, 6, 6, '#ffd23f')
  const raised = run.clear > 0 ? Math.min(1, (1.7 - run.clear) * 2) : 0
  const flag = y - 62 - raised * 56
  const wave = Math.sin(clock * 6) * 3
  shape(ctx, [level.goal + 2, flag, level.goal + 44, flag + 10 + wave, level.goal + 2, flag + 30], '#ff5a68')
  drawAcorn(ctx, level.goal + 16, flag + 15 + wave * 0.3, 0.8)
}

function drawCritter(ctx: CanvasRenderingContext2D, kind: 'hog' | 'bee', x: number, y: number, dir: number, clock: number): void {
  ctx.save()
  ctx.translate(x, y)
  ctx.scale(dir < 0 ? -1 : 1, 1)
  ctx.lineWidth = 2
  ctx.strokeStyle = INK
  ctx.lineJoin = 'round'
  if (kind === 'hog') {
    const step = Math.sin(clock * 14) * 2
    blob(ctx, -7, -2 + Math.max(0, step), 4, 3, '#6b4332')
    blob(ctx, 6, -2 + Math.max(0, -step), 4, 3, '#6b4332')
    const spikes: number[] = [-13, -5]
    for (let i = 0; i <= 6; i++) {
      const angle = Math.PI * (1.05 + i * 0.12)
      spikes.push(Math.cos(angle) * 18 - 1, -7 + Math.sin(angle) * 18, Math.cos(angle + 0.19) * 12 - 1, -7 + Math.sin(angle + 0.19) * 12)
    }
    spikes.push(9, -5)
    shape(ctx, spikes, '#8c5a9e')
    blob(ctx, 6, -8, 8, 7, '#f6cfa0')
    blob(ctx, 14, -7, 2.5, 2.5, INK, false)
    blob(ctx, 7, -11, 2.2, 3, '#fff', false)
    blob(ctx, 7.8, -10.5, 1.3, 2, INK, false)
    ctx.beginPath()
    ctx.moveTo(4, -15)
    ctx.lineTo(11, -13)
    ctx.stroke()
  } else {
    const flap = Math.sin(clock * 34)
    blob(ctx, -4, -11, 6, 9 + flap * 3, '#e6f6ffd0', true, -0.5)
    blob(ctx, 4, -11, 6, 9 - flap * 3, '#e6f6ffd0', true, 0.4)
    shape(ctx, [-13, -3, -20, 1, -12, 4], INK, false)
    blob(ctx, 0, 1, 13, 10, '#ffd23f')
    ctx.fillStyle = INK
    ctx.fillRect(-7, -7.5, 4, 17)
    ctx.fillRect(0, -9, 4, 20)
    blob(ctx, 9, -1, 3, 3.8, '#fff', false)
    blob(ctx, 10, -0.6, 1.6, 2.4, INK, false)
  }
  ctx.restore()
}

export interface FoxPose {
  facing: number
  running: boolean
  airborne: boolean
  rising: boolean
  clock: number
  cap?: boolean
}

/** The fox, standing on (x, y). */
export function drawFox(ctx: CanvasRenderingContext2D, x: number, y: number, pose: FoxPose): void {
  const { facing, running, airborne, rising, clock } = pose
  const gait = running && !airborne ? clock * 18 : 0
  const bob = running && !airborne ? Math.abs(Math.sin(gait)) * 2 : 0
  ctx.save()
  ctx.translate(x, y - bob)
  ctx.scale(facing < 0 ? -1 : 1, 1)
  if (airborne) ctx.rotate(rising ? -0.12 : 0.12)
  ctx.lineWidth = 2
  ctx.strokeStyle = INK
  ctx.lineJoin = 'round'

  const sway = Math.sin(clock * (running ? 12 : 3)) * 0.18
  ctx.save()
  ctx.translate(-8, -10)
  ctx.rotate(sway - (airborne ? 0.3 : 0))
  blob(ctx, -10, -3, 13, 7.5, '#ff8a2b', true, 0.35)
  blob(ctx, -18, -6.5, 6, 5, '#fff4e2', true, 0.35)
  ctx.restore()

  const stride = airborne ? 0 : Math.sin(gait) * (running ? 6 : 0)
  for (const [at, swing] of [[-6, -stride], [5, stride]] as const) {
    blob(ctx, at + swing + (airborne ? (at < 0 ? -3 : 3) : 0), airborne ? -4 : -2.5, 4.5, 3.5, '#5a2c22')
  }
  blob(ctx, -1, -11, 10, 10, '#ff8a2b')
  blob(ctx, 3, -8, 5.5, 6, '#fff4e2', false)

  // Head, ears, muzzle.
  shape(ctx, [-5, -27, -7, -41, 3, -32], '#ff8a2b')
  shape(ctx, [6, -31, 14, -40, 15, -26], '#ff8a2b')
  shape(ctx, [-3.5, -30, -4.5, -37, 1, -32], '#5a2c22', false)
  shape(ctx, [9, -31, 12.5, -36, 13, -28], '#5a2c22', false)
  blob(ctx, 4, -24, 11.5, 10, '#ff8a2b')
  shape(ctx, [2, -20, 18, -21, 9, -15], '#fff4e2', false)
  blob(ctx, 17.5, -21.5, 2.4, 2.2, INK, false)
  if (Math.sin(clock * 1.7) > 0.985) {
    ctx.beginPath()
    ctx.moveTo(6, -26)
    ctx.lineTo(11, -26)
    ctx.stroke()
  } else blob(ctx, 8.5, -26, 2, 2.8, INK, false)

  const flutter = Math.sin(clock * 16) * (running || airborne ? 3 : 1)
  shape(ctx, [-6, -17, -19, -18 + flutter, -17, -12 + flutter, -5, -13], '#19b5a5')
  ctx.beginPath()
  ctx.roundRect(-7, -18, 17, 6, 3)
  ctx.fillStyle = '#21cdb9'
  ctx.fill()
  ctx.stroke()

  if (pose.cap) {
    ctx.beginPath()
    ctx.ellipse(3, -31, 13, 9, 0, Math.PI, Math.PI * 2)
    ctx.closePath()
    ctx.fillStyle = '#8a5325'
    ctx.fill()
    ctx.stroke()
    ctx.fillStyle = INK
    ctx.fillRect(2, -44, 3, 5)
  }
  ctx.restore()
}

export function drawWorld(ctx: CanvasRenderingContext2D, run: Run, view: View, clock: number, reduce: boolean, bumps: Map<number, number>): void {
  const level = levelOf(run)
  drawGround(ctx, run, view)
  drawFittings(ctx, run, clock)
  drawBlocks(ctx, run, clock, bumps)

  level.coins.forEach((coin, i) => {
    if (run.taken.includes(i) || coin.x < view.camera - 20 || coin.x > view.camera + view.width + 20) return
    drawAcorn(ctx, coin.x, coin.y + (reduce ? 0 : Math.sin(clock * 4 + coin.x / 30) * 2.5))
  })
  level.critters.forEach((critter, i) => {
    const foe = run.foes[i]!
    if (foe.gone || foe.x < view.camera - 30 || foe.x > view.camera + view.width + 30) return
    drawCritter(ctx, critter.kind, foe.x, foe.y, critter.kind === 'bee' ? (run.x > foe.x ? 1 : -1) : foe.dir, clock + i)
  })

  if (run.star > 0) {
    const hue = reduce ? 45 : (clock * 300) % 360
    ctx.strokeStyle = `hsl(${hue} 100% 65% / ${run.star < 2 && Math.sin(clock * 18) < 0 ? 0.2 : 0.9})`
    ctx.lineWidth = 3
    ctx.beginPath()
    ctx.arc(run.x, run.y - 20, 29, 0, Math.PI * 2)
    ctx.stroke()
  }
  // Blink during the safe moment after a knock.
  if (run.safe <= 0 || reduce || run.over || Math.floor(clock * 14) % 2) {
    // The fox's tail and nose extend beyond its collision box. Hide them
    // behind the dirt on either side as the fox drops into a pit.
    const center = Math.floor(run.x / TILE)
    const falling = !run.grounded && level.ground[center] === ROWS
    if (falling) {
      ctx.save()
      ctx.beginPath()
      for (let col = center - 2; col <= center + 2; col++) {
        ctx.rect(col * TILE, -HEIGHT, TILE, HEIGHT + (level.ground[col] ?? ROWS) * TILE)
      }
      ctx.clip()
    }
    drawFox(ctx, run.x, run.y, {
      facing: run.facing, running: Math.abs(run.vx) > 20, airborne: !run.grounded && !run.clear, rising: run.vy < 0, clock, cap: run.shield,
    })
    if (falling) ctx.restore()
  }

  if (themeOf(run.level).snow && !reduce) {
    ctx.fillStyle = '#ffffffd0'
    for (let i = 0; i < 46; i++) {
      const x = view.camera + wrap(i * 79 - view.camera + Math.sin(clock + i) * 16, view.width)
      const y = HEIGHT - view.height + wrap(i * 53 + clock * (26 + i % 4 * 9), view.height)
      ctx.beginPath()
      ctx.arc(x, y, 1.5 + i % 3 * 0.6, 0, Math.PI * 2)
      ctx.fill()
    }
  }
}
