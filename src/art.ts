import { loadAtlas, loadImage, type Atlas } from './sprites.ts'
import frames from './art/atlas.json'
import url from './art/atlas.webp'

/** Shared pickups and characters for the smaller games, fetched once. */
let shared: Promise<Atlas> | null = null

export function loadItems(): Promise<Atlas> {
  shared ??= loadAtlas(url, frames).catch(error => {
    shared = null
    throw error
  })
  return shared
}

export { loadImage }

/** Draw an item centered on a point, at a given height. */
export function drawItem(ctx: CanvasRenderingContext2D, atlas: Atlas, name: string, x: number, y: number, height: number, angle = 0): void {
  const [fx, fy, w, h] = atlas.frames[name]
  const width = height * w / h
  ctx.save()
  ctx.translate(x, y)
  if (angle) ctx.rotate(angle)
  ctx.drawImage(atlas.image, fx, fy, w, h, -width / 2, -height / 2, width, height)
  ctx.restore()
}
