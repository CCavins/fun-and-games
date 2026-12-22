/** One packed image plus where each frame sits in it. */
export interface Atlas {
  image: HTMLImageElement
  frames: Record<string, Frame>
}

/** x, y, width, height, then the point that stands on the ground. */
export type Frame = readonly [number, number, number, number, number, number]

export function loadImage(url: string): Promise<HTMLImageElement> {
  const image = new Image()
  image.src = url
  return image.decode().then(() => image)
}

export async function loadAtlas(url: string, frames: Record<string, readonly number[]>): Promise<Atlas> {
  return { image: await loadImage(url), frames: frames as unknown as Record<string, Frame> }
}

export interface Pose {
  /** Size of one atlas pixel in game units. */
  scale: number
  flip?: boolean
  /** Lean in radians, around the feet. */
  tilt?: number
  /** Stretch factors, for squash and bounce. */
  sx?: number
  sy?: number
  alpha?: number
}

/** Draw a frame with its feet at (x, y). */
export function drawFrame(ctx: CanvasRenderingContext2D, atlas: Atlas, name: string, x: number, y: number, pose: Pose): void {
  const frame = atlas.frames[name]
  if (!frame) return
  const [fx, fy, w, h, ax, ay] = frame
  const { scale, flip = false, tilt = 0, sx = 1, sy = 1, alpha = 1 } = pose
  ctx.save()
  ctx.translate(x, y)
  if (tilt) ctx.rotate(flip ? -tilt : tilt)
  ctx.scale((flip ? -1 : 1) * scale * sx, scale * sy)
  if (alpha < 1) ctx.globalAlpha *= alpha
  ctx.drawImage(atlas.image, fx, fy, w, h, -ax, -ay, w, h)
  ctx.restore()
}

/** Repeat a strip across the view. Every other copy is mirrored, so edges always meet. */
export function drawStrip(ctx: CanvasRenderingContext2D, image: HTMLImageElement, offset: number, bottom: number, height: number, width: number): void {
  const w = image.naturalWidth * height / image.naturalHeight
  const first = Math.floor(offset / w)
  for (let i = first; i * w - offset < width; i++) {
    ctx.save()
    ctx.translate(i * w - offset, bottom - height)
    if (i % 2) {
      ctx.translate(w, 0)
      ctx.scale(-1, 1)
    }
    // A hair of overlap hides seams from sub-pixel positions.
    ctx.drawImage(image, 0, 0, w + 0.6, height)
    ctx.restore()
  }
}
