import { drawFrame, type Atlas } from '../sprites.ts'

type Canvas = CanvasRenderingContext2D
/** The atlas is drawn at four pixels to a game unit. */
const PX = 0.25
let art: Atlas | null = null

export function useArt(atlas: Atlas): void {
  art = atlas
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

/** Origin is halfway between the axles. Both angles are in radians. `squash` sinks the body onto its springs. */
export function drawTruck(ctx: Canvas, x: number, y: number, angle: number, spin: number, boosted: boolean, squash = 0): void {
  if (!art) return
  ctx.save()
  ctx.translate(x, y)
  ctx.rotate(angle)
  if (boosted) exhaust(ctx, spin)
  drawFrame(ctx, art, 'body', 0, squash * 4, { scale: PX })
  for (const axle of [-23, 23]) {
    ctx.save()
    ctx.translate(axle, 0)
    ctx.rotate(spin)
    drawFrame(ctx, art, 'tire', 0, 0, { scale: PX })
    ctx.restore()
  }
  ctx.restore()
}

/** Obstacles sit on the baseline; floating pickups are centered on (x, y). `seed` picks between look-alikes. */
export function drawProp(ctx: Canvas, kind: 'car' | 'crate' | 'fuel' | 'star', x: number, y: number, seed = 0): void {
  if (!art) return
  if (kind === 'car') drawFrame(ctx, art, seed % 2 ? 'wagon' : 'car', x, y + 1, { scale: PX })
  else if (kind === 'crate') {
    for (const [dx, dy] of [[-9, -10], [9, -10], [0, -29]]) drawFrame(ctx, art, 'crate', x + dx!, y + dy!, { scale: PX * 0.92 })
  } else drawFrame(ctx, art, kind, x, y, { scale: PX })
}

export function drawCactus(ctx: Canvas, x: number, y: number, size: number, flip: boolean): void {
  if (art) drawFrame(ctx, art, 'cactus', x, y, { scale: PX * size, flip })
}
