import { DOT_R, FOES, H, SHOT_R, W, drones, type Drop, type Foe, type Run } from './game.ts'

export const SKIES = [
  { name: 'Violet Nebula', top: '#140f3d', low: '#3b1f66', glow: '#b15cff55', planet: '#ff9d6b', rock: '#2a1c55' },
  { name: 'Teal Drift', top: '#06263a', low: '#0d4f5c', glow: '#3fe0c955', planet: '#ffd56a', rock: '#0c3444' },
  { name: 'Ember Belt', top: '#2a0d22', low: '#6b2230', glow: '#ff6a3d55', planet: '#7fc4ff', rock: '#3d1526' },
  { name: 'Deep Field', top: '#05071c', low: '#161d4a', glow: '#5c8dff44', planet: '#c99bff', rock: '#10163a' },
]

export const skyOf = (stage: number) => SKIES[(stage - 1) % SKIES.length]!

export const CAPSULES: Record<Drop['kind'], { label: string; color: string; letter: string }> = {
  power: { label: 'Firepower up!', color: '#ff6b6b', letter: 'P' },
  drone: { label: 'Wingman!', color: '#4fd8ff', letter: 'W' },
  shield: { label: 'Shield!', color: '#6df08a', letter: 'S' },
  bomb: { label: 'Bomb +1', color: '#ffc53a', letter: 'B' },
  heart: { label: 'Heart!', color: '#ff8fc2', letter: '♥' },
}

const INK = '#17112e'
const wrap = (value: number, size: number) => ((value % size) + size) % size

function disc(ctx: CanvasRenderingContext2D, x: number, y: number, radius: number, fill: string, stroke = true): void {
  ctx.beginPath()
  ctx.arc(x, y, radius, 0, Math.PI * 2)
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

export function drawSpace(ctx: CanvasRenderingContext2D, stage: number, clock: number, width = W, height = H): void {
  const sky = skyOf(stage)
  const fill = ctx.createLinearGradient(0, 0, 0, height)
  fill.addColorStop(0, sky.top)
  fill.addColorStop(1, sky.low)
  ctx.fillStyle = fill
  ctx.fillRect(-20, -20, width + 40, height + 40)

  for (let i = 0; i < 3; i++) {
    const x = wrap(i * 260 - clock * 9, width + 340) - 170
    const y = (i * 197 + 90) % height
    const cloud = ctx.createRadialGradient(x, y, 0, x, y, 150)
    cloud.addColorStop(0, sky.glow)
    cloud.addColorStop(1, '#0000')
    ctx.fillStyle = cloud
    ctx.fillRect(x - 150, y - 150, 300, 300)
  }

  for (const [count, speed, size, alpha] of [[46, 16, 1.1, 0.35], [30, 38, 1.6, 0.5], [14, 64, 2.2, 0.65]] as const) {
    ctx.globalAlpha = alpha
    ctx.fillStyle = '#fff'
    for (let i = 0; i < count; i++) {
      const x = wrap(i * 97 + i * i * 13 - clock * speed, width + 20) - 10
      ctx.fillRect(x, (i * 61 + i * i * 7) % height, size, size)
    }
  }
  ctx.globalAlpha = 1

  ctx.lineWidth = 2
  const px = wrap(280 - clock * 5, width + 240) - 120
  disc(ctx, px, height * 0.2, 34, sky.planet, false)
  disc(ctx, px + 10, height * 0.2 - 6, 30, '#00000022', false)
  ctx.strokeStyle = '#ffffff77'
  ctx.beginPath()
  ctx.ellipse(px, height * 0.2, 54, 12, -0.35, -0.25, Math.PI + 0.25)
  ctx.stroke()

  // A ridge of rock sliding past along the bottom sells the sideways flight.
  ctx.fillStyle = sky.rock
  ctx.beginPath()
  ctx.moveTo(-20, height + 20)
  for (let x = -20; x <= width + 20; x += 20) {
    const at = Math.floor((x + clock * 58) / 20)
    ctx.lineTo(x - wrap(clock * 58, 20), height - 14 - wrap(at * 29, 23) - Math.abs(Math.sin(at / 6)) * 20)
  }
  ctx.lineTo(width + 20, height + 20)
  ctx.fill()
}

export function drawShip(ctx: CanvasRenderingContext2D, x: number, y: number, clock: number, lean = 0): void {
  ctx.save()
  ctx.translate(x, y)
  ctx.rotate(lean)
  ctx.lineWidth = 2
  ctx.lineJoin = 'round'
  ctx.strokeStyle = INK
  const flame = 12 + Math.sin(clock * 50) * 4
  shape(ctx, [-16, -5, -18 - flame, 0, -16, 5], '#ff9a2e', false)
  shape(ctx, [-16, -3, -16 - flame * 0.55, 0, -16, 3], '#fff1a8', false)
  shape(ctx, [-8, -6, -19, -19, -4, -17, 8, -5], '#21b8c9')
  shape(ctx, [-8, 6, -19, 19, -4, 17, 8, 5], '#1797ab')
  ctx.beginPath()
  ctx.moveTo(24, 0)
  ctx.bezierCurveTo(14, -11, -8, -11, -17, -7)
  ctx.lineTo(-17, 7)
  ctx.bezierCurveTo(-8, 11, 14, 11, 24, 0)
  ctx.fillStyle = '#f4f7ff'
  ctx.fill()
  ctx.stroke()
  ctx.beginPath()
  ctx.ellipse(4, -2.5, 8, 4.5, 0, 0, Math.PI * 2)
  ctx.fillStyle = '#5ad7ff'
  ctx.fill()
  ctx.stroke()
  disc(ctx, 6.5, -4, 1.8, '#fff', false)
  shape(ctx, [-14, 1, -2, 2, -5, 5, -14, 5], '#ff5f7e', false)
  ctx.restore()
}

export function drawFoe(ctx: CanvasRenderingContext2D, foe: Foe, clock: number): void {
  const size = FOES[foe.kind].size
  ctx.save()
  ctx.translate(foe.x, foe.y)
  ctx.lineWidth = 2
  ctx.lineJoin = 'round'
  ctx.strokeStyle = INK
  if (foe.kind === 'dart') {
    shape(ctx, [-15, 0, 4, -13, 15, -9, 6, 0, 15, 9, 4, 13], '#b778ff')
    disc(ctx, -2, 0, 4.5, '#ffe36a')
  } else if (foe.kind === 'charger') {
    shape(ctx, [-18, 0, 2, -9, 14, -12, 9, 0, 14, 12, 2, 9], '#ff8a3d')
    shape(ctx, [11, -4, 24 + Math.sin(clock * 40) * 3, 0, 11, 4], '#ffe36a', false)
    disc(ctx, -5, 0, 3.5, INK, false)
  } else if (foe.kind === 'turret') {
    shape(ctx, [-17, 6, -10, 17, 10, 19, 18, 7], '#6c5a8e')
    disc(ctx, 0, 0, 15, '#5fd68a')
    disc(ctx, -4, -1, 7.5, '#fff')
    disc(ctx, -6.5, -1, 3.8, INK, false)
  } else if (foe.kind === 'rock' || foe.kind === 'pebble') {
    ctx.rotate(clock * (foe.kind === 'rock' ? 0.7 : 1.6) + foe.id)
    const points: number[] = []
    for (let i = 0; i < 9; i++) {
      const radius = size * (0.82 + ((foe.id * 7 + i * 5) % 9) / 40)
      points.push(Math.cos(i / 9 * Math.PI * 2) * radius, Math.sin(i / 9 * Math.PI * 2) * radius)
    }
    shape(ctx, points, '#a48b86')
    disc(ctx, size * 0.25, -size * 0.2, size * 0.22, '#806a68', false)
    disc(ctx, -size * 0.35, size * 0.25, size * 0.16, '#806a68', false)
  } else if (foe.kind === 'carrier') {
    shape(ctx, [-20, 0, -8, -13, 14, -13, 20, 0, 14, 13, -8, 13], '#ff5468')
    disc(ctx, 2, 0, 8, '#ffd23f')
    shape(ctx, [-2, -4, 6, 0, -2, 4], '#fff', false)
  } else if (foe.kind === 'gunship') {
    shape(ctx, [-34, 0, -16, -20, 22, -26, 30, -10, 20, 0, 30, 10, 22, 26, -16, 20], '#7d8bd6')
    shape(ctx, [-26, -5, -44, -5, -44, 5, -26, 5], '#c9d0ff')
    disc(ctx, -6, 0, 11, '#ff6bb0')
    disc(ctx, -9, -3, 3.5, '#fff', false)
  } else {
    const pulse = 1 + Math.sin(clock * 5) * 0.08
    shape(ctx, [-56, 0, -30, -26, 8, -30, 30, -56, 52, -48, 40, -16, 54, 0, 40, 16, 52, 48, 30, 56, 8, 30, -30, 26], '#5b4a9c')
    shape(ctx, [-44, 0, -24, -15, 16, -17, 30, 0, 16, 17, -24, 15], '#8d79d6')
    disc(ctx, -12, 0, 15 * pulse, '#ff4f7a')
    disc(ctx, -12, 0, 8 * pulse, '#ffd23f', false)
    disc(ctx, -16, -4, 3, '#fff', false)
    for (const way of [-1, 1]) {
      shape(ctx, [10, way * 24, -20, way * 30, -20, way * 36, 12, way * 34], '#c9d0ff')
      disc(ctx, 36, way * 33, 5, '#5ad7ff')
    }
  }
  ctx.restore()
}

export function drawCapsule(ctx: CanvasRenderingContext2D, drop: Drop, clock: number): void {
  const { color, letter } = CAPSULES[drop.kind]
  const pulse = 1 + Math.sin(clock * 8) * 0.07
  ctx.save()
  ctx.translate(drop.x, drop.y)
  ctx.scale(pulse, pulse)
  ctx.lineWidth = 2
  disc(ctx, 0, 0, 17, `${color}55`, false)
  ctx.strokeStyle = '#fff'
  disc(ctx, 0, 0, 12.5, color)
  ctx.fillStyle = INK
  ctx.font = '900 15px "Outfit Variable", sans-serif'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(letter, 0, 1)
  ctx.restore()
}

export function drawWorld(ctx: CanvasRenderingContext2D, run: Run, clock: number, reduce: boolean, lean: number): void {
  ctx.fillStyle = '#fff6a8'
  for (const bolt of run.bolts) {
    ctx.beginPath()
    ctx.roundRect(bolt.x - 9, bolt.y - 2.2, 16, 4.4, 2.2)
    ctx.fill()
  }
  for (const foe of run.foes) {
    if (foe.age < 0 || foe.x > W + 60) continue
    drawFoe(ctx, foe, clock)
    if (foe.kind === 'gunship' && foe.hp < foe.max) {
      ctx.fillStyle = '#17112ecc'
      ctx.fillRect(foe.x - 24, foe.y - 38, 48, 6)
      ctx.fillStyle = '#ff6a5c'
      ctx.fillRect(foe.x - 23, foe.y - 37, 46 * foe.hp / foe.max, 4)
    }
  }
  for (const drop of run.drops) drawCapsule(ctx, drop, reduce ? 0 : clock)

  for (const drone of drones(run)) {
    ctx.save()
    ctx.translate(drone.x, drone.y + (reduce ? 0 : Math.sin(clock * 6 + drone.y) * 2))
    ctx.lineWidth = 2
    ctx.strokeStyle = INK
    disc(ctx, 0, 0, 8, '#4fd8ff')
    shape(ctx, [4, -3, 14, 0, 4, 3], '#f4f7ff')
    disc(ctx, -2, -2, 2.2, '#fff', false)
    ctx.restore()
  }
  // Blink during the safe moment after a hit.
  if (!run.over && (run.safe <= 0 || reduce || Math.floor(clock * 14) % 2)) drawShip(ctx, run.x, run.y, clock, lean)
  if (run.shield) {
    ctx.strokeStyle = '#a8ffc4'
    ctx.fillStyle = '#6df08a2e'
    ctx.lineWidth = 2.5
    ctx.beginPath()
    ctx.arc(run.x + 2, run.y, 28, 0, Math.PI * 2)
    ctx.fill()
    ctx.stroke()
  }
  // The dot at the heart of the ship is all that enemy fire can touch.
  if (!run.over && run.shots.length) {
    ctx.lineWidth = 1.5
    ctx.strokeStyle = '#17112e'
    disc(ctx, run.x, run.y, DOT_R, '#7dfcff')
  }

  // Enemy fire goes on top so it is never hidden.
  ctx.lineWidth = 2
  ctx.strokeStyle = '#fff'
  for (const shot of run.shots) disc(ctx, shot.x, shot.y, SHOT_R, '#ff3d7f')
}
