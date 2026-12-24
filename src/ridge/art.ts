import { drawFrame, type Atlas } from '../sprites.ts'
import type { TruckId } from './garage.ts'

type Canvas = CanvasRenderingContext2D
/** The atlas is drawn at four pixels to a game unit. */
const PX = 0.25
let art: Atlas | null = null
let bodies: Atlas | null = null
let hazards: Atlas | null = null

export function useArt(atlas: Atlas, trucks: Atlas, obstacles: Atlas): void {
  art = atlas
  bodies = trucks
  hazards = obstacles
}

function paint(ctx: Canvas, d: string, fill: string): void {
  ctx.fillStyle = fill
  ctx.fill(new Path2D(d))
}

function exhaust(ctx: Canvas, spin: number): void {
  ctx.save()
  ctx.translate(-38, -18)
  ctx.scale(1 + 0.18 * Math.sin(spin * 4), 1 + 0.1 * Math.cos(spin * 7))
  paint(ctx, 'M1 -2 Q-6 -9 -17 -7 L-13 -4 L-33 -6 L-23 -1 L-40 1 L-16 4 L-20 7 Q-3 7 1 2 Z', '#ff5524')
  paint(ctx, 'M0 -2 L-11 -5 L-8 -2 L-22 -3 L-15 0 L-27 1 L-9 3 L-11 5 L0 2 Z', '#ffcf21')
  paint(ctx, 'M0 -1.6 L-8 -2 L-5 -0.5 L-15 1 L0 1.7 Z', '#fffbd4')
  ctx.restore()
}

function body(ctx: Canvas, truck: TruckId, x: number, y: number): void {
  if (truck === 'bolt') drawFrame(ctx, art!, 'body', x, y, { scale: PX })
  else drawFrame(ctx, bodies!, truck, x, y, { scale: PX })
}

function wheel(ctx: Canvas, x: number, y: number, spin: number): void {
  ctx.save()
  ctx.translate(x, y)
  ctx.rotate(spin)
  drawFrame(ctx, art!, 'tire', 0, 0, { scale: PX })
  ctx.restore()
}

/** Origin is halfway between the axles. Both angles are in radians. `squash` sinks the body onto its springs. */
export function drawTruck(ctx: Canvas, x: number, y: number, angle: number, spin: number, boosted: boolean, squash = 0, truck: TruckId = 'bolt'): void {
  if (!art || !bodies) return
  ctx.save()
  ctx.translate(x, y)
  ctx.rotate(angle)
  if (boosted) exhaust(ctx, spin)
  body(ctx, truck, 0, squash * 4)
  for (const axle of [-23, 23]) wheel(ctx, axle, 0, spin)
  ctx.restore()
}

/** The body tumbles away while the wheels bounce off on their own. `floor` is how far below the axles the road is. */
export function drawWreck(ctx: Canvas, x: number, y: number, angle: number, time: number, truck: TruckId, floor: number): void {
  if (!art || !bodies) return
  const t = Math.min(time, 1.4)
  const fall = (start: number, speed: number, delay = 0) => {
    const up = t - delay
    return Math.min(floor, start - speed * up + 420 * up * up)
  }
  for (const [side, speed] of [[-1, 260], [1, 330]] as const) {
    wheel(ctx, x + side * (23 + 95 * t), y + fall(0, speed) - Math.abs(Math.sin(t * 9)) * 8 * Math.max(0, 1 - t), side * t * 14)
  }
  ctx.save()
  ctx.translate(x + 34 * t, y + Math.min(floor - 6, -230 * t + 360 * t * t))
  ctx.rotate(angle + 4.2 * t)
  body(ctx, truck, 0, 0)
  ctx.restore()
}

/** Obstacles sit on the baseline; floating pickups are centered on (x, y). `seed` picks between look-alikes. */
export function drawProp(ctx: Canvas, kind: 'car' | 'crate' | 'fuel' | 'star' | 'rock' | 'barrel', x: number, y: number, seed = 0): void {
  if (!art || !hazards) return
  if (kind === 'car') drawFrame(ctx, art, seed % 2 ? 'wagon' : 'car', x, y + 1, { scale: PX })
  else if (kind === 'crate') {
    for (const [dx, dy] of [[-9, -10], [9, -10], [0, -29]]) drawFrame(ctx, art, 'crate', x + dx!, y + dy!, { scale: PX * 0.92 })
  } else if (kind === 'rock') drawFrame(ctx, hazards, 'rock', x, y + 3, { scale: PX * 0.9, flip: seed % 2 === 1 })
  else if (kind === 'barrel') drawFrame(ctx, hazards, 'barrel', x, y + 2, { scale: PX * 0.95 })
  else drawFrame(ctx, art, kind, x, y, { scale: PX })
}

export function drawCactus(ctx: Canvas, x: number, y: number, size: number, flip: boolean): void {
  if (art) drawFrame(ctx, art, 'cactus', x, y, { scale: PX * size, flip })
}
