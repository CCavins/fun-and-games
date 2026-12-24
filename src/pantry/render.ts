import { drawFrame, type Atlas } from '../sprites.ts'
import { COLS, MAZES, ROWS, STEP, TREATS, CATS, cell, frightTime, treatSpot, type Cat, type Run } from './game.ts'

export const TILE = 18
export const W = COLS * TILE
export const H = ROWS * TILE

/** Each level repaints the cupboard. */
export const THEMES = [
  { name: 'Oak Pantry', floor: '#2a1c24', tile: '#33232c', edge: '#3d1f14', wall: '#c27a3e', top: '#e8a868' },
  { name: 'Mint Larder', floor: '#16262a', tile: '#1c3034', edge: '#103a35', wall: '#3fae95', top: '#8be3c8' },
  { name: 'Berry Cellar', floor: '#24172c', tile: '#2d1d36', edge: '#3c1340', wall: '#b04f9e', top: '#ef98da' },
  { name: 'Blue Cupboard', floor: '#141b30', tile: '#1a233c', edge: '#14204a', wall: '#4d73c9', top: '#9cbcff' },
]
export const themeOf = (level: number) => THEMES[(level - 1) % THEMES.length]!

const at = (n: number) => (n + 0.5) * TILE
const cache = new Map<string, HTMLCanvasElement>()

/** The maze never changes within a level, so it is painted once, as sharp as the screen, and copied each frame. */
function maze(level: number, index: number, flash: boolean, scale: number): HTMLCanvasElement {
  const theme = themeOf(level)
  const name = `${index} ${flash ? 'flash' : theme.name} ${scale}`
  const known = cache.get(name)
  if (known) return known
  const rows = MAZES[index]!
  const wall = (x: number, y: number) => cell(index, x, y) === '#'
  const canvas = document.createElement('canvas')
  canvas.width = W * scale
  canvas.height = H * scale
  const ctx = canvas.getContext('2d')!
  ctx.scale(scale, scale)
  const colors = flash ? { ...theme, edge: '#fff', wall: '#fff', top: '#fff' } : theme
  ctx.fillStyle = theme.floor
  ctx.fillRect(0, 0, W, H)
  rows.forEach((row, y) => [...row].forEach((c, x) => {
    if (c !== '#' && c !== '_' && (x + y) % 2) {
      ctx.fillStyle = theme.tile
      ctx.fillRect(x * TILE, y * TILE, TILE, TILE)
    }
  }))
  // Walls join into shelves: corners round only where both sides face open floor.
  for (const [inset, color] of [[0, colors.edge], [2.5, colors.wall]] as const) {
    ctx.fillStyle = color
    rows.forEach((row, y) => [...row].forEach((c, x) => {
      if (c !== '#') return
      const up = wall(x, y - 1), down = wall(x, y + 1), left = wall(x - 1, y), right = wall(x + 1, y)
      const l = left ? 0 : inset, r = right ? 0 : inset, t = up ? 0 : inset, b = down ? 0 : inset
      const round = (a: boolean, b2: boolean) => (!a && !b2 ? 6 : 0)
      ctx.beginPath()
      ctx.roundRect(x * TILE + l, y * TILE + t, TILE - l - r, TILE - t - b, [round(up, left), round(up, right), round(down, right), round(down, left)])
      ctx.fill()
    }))
  }
  // A lighter lip along every top edge gives the shelves some depth.
  ctx.fillStyle = colors.top
  rows.forEach((row, y) => [...row].forEach((c, x) => {
    if (c !== '#' || wall(x, y - 1)) return
    const l = wall(x - 1, y) ? 0 : 4.5, r = wall(x + 1, y) ? 0 : 4.5
    ctx.beginPath()
    ctx.roundRect(x * TILE + l, y * TILE + 3.5, TILE - l - r, 3, 1.5)
    ctx.fill()
  }))
  rows.forEach((row, y) => [...row].forEach((c, x) => {
    if (c !== '-') return
    ctx.fillStyle = '#ffb3d1'
    ctx.fillRect(x * TILE - 2, y * TILE + TILE / 2 - 2, TILE + 4, 4)
  }))
  if (cache.size > 6) cache.clear()
  cache.set(name, canvas)
  return canvas
}

function eyes(ctx: CanvasRenderingContext2D, cat: Cat, x: number, y: number): void {
  const look = STEP[cat.dir]
  for (const side of [-1, 1]) {
    ctx.fillStyle = '#fff'
    ctx.beginPath()
    ctx.ellipse(x + side * 4.5, y - 1, 3.6, 4.6, 0, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = '#2346a8'
    ctx.beginPath()
    ctx.arc(x + side * 4.5 + look.x * 1.8, y - 1 + look.y * 2, 2, 0, Math.PI * 2)
    ctx.fill()
  }
}

export function drawBoard(ctx: CanvasRenderingContext2D, atlas: Atlas, run: Run, clock: number, reduce: boolean): void {
  const flash = run.clearing > 0 && !reduce && Math.floor(run.clearing * 6) % 2 === 0
  ctx.drawImage(maze(run.level, run.maze, flash, Math.max(2, Math.ceil(ctx.getTransform().a))), 0, 0, W, H)

  ctx.fillStyle = '#ffe3a3'
  for (const crumb of run.crumbs) {
    const [x, y] = crumb.split(',').map(Number) as [number, number]
    ctx.beginPath()
    ctx.arc(at(x), at(y), 2.3, 0, Math.PI * 2)
    ctx.fill()
  }
  const pulse = reduce ? 1 : 1 + Math.sin(clock * 7) * 0.1
  for (const cheese of run.cheese) {
    const [x, y] = cheese.split(',').map(Number) as [number, number]
    drawFrame(ctx, atlas, 'cheese', at(x), at(y), { scale: 0.21 * pulse })
  }
  // A treat blinks for its last two seconds.
  if (run.treat && (run.treat.left > 2 || Math.floor(clock * 8) % 2)) {
    drawFrame(ctx, atlas, TREATS[run.treat.kind]!.name, at(treatSpot.x), at(treatSpot.y) + (reduce ? 0 : Math.sin(clock * 4) * 1.5), { scale: 0.24 })
  }

  for (const cat of run.cats) {
    if (run.dying > 0 && run.dying < 1) continue
    const x = at(cat.x)
    const y = at(cat.y) - 2
    if (cat.state === 'eaten' || cat.state === 'entering') {
      eyes(ctx, cat, x, y)
      continue
    }
    const bob = reduce ? 0 : Math.abs(Math.sin(clock * 9 + cat.x + cat.y)) * 1.2
    let name: string = cat.name
    if (cat.scared) name = run.fright < 2 && Math.floor(clock * 5) % 2 ? 'blink' : 'scared'
    // Cats squash and stretch as they run, and lean into the way they are going.
    const stride = reduce ? 0 : Math.sin(clock * 14 + CATS.indexOf(cat.name) * 1.7) * 0.07
    drawFrame(ctx, atlas, name, x, y - bob, { scale: 0.28, flip: cat.dir === 'left', sx: 1 + stride, sy: 1 - stride, tilt: reduce || cat.dir === 'up' || cat.dir === 'down' ? 0 : 0.07 })
  }

  // The mouse spins away when caught.
  const x = at(run.x)
  const y = at(run.y)
  // A warm glow keeps the grey mouse easy to find on the dark floor.
  const glow = ctx.createRadialGradient(x, y, 0, x, y, 17)
  glow.addColorStop(0, '#fff3c466')
  glow.addColorStop(1, '#fff3c400')
  ctx.fillStyle = glow
  ctx.fillRect(x - 17, y - 17, 34, 34)
  ctx.save()
  ctx.translate(x, y)
  if (run.dying > 0) {
    const t = Math.min(1, (1.4 - run.dying) / 1.2)
    ctx.rotate(reduce ? 0 : t * Math.PI * 4)
    ctx.scale(1 - t * 0.9, 1 - t * 0.9)
  } else if (run.dir === 'left') ctx.scale(-1, 1)
  else if (run.dir === 'up') ctx.rotate(-Math.PI / 2)
  else if (run.dir === 'down') ctx.rotate(Math.PI / 2)
  const frame = run.moving && !reduce ? Math.floor(run.travel * 5) % 4 : 0
  drawFrame(ctx, atlas, `mouse${frame}`, 0, 0, { scale: 0.25 })
  ctx.restore()

  if (run.ready > 0.35 && !run.over) {
    ctx.font = '900 17px "Outfit Variable", sans-serif'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.lineWidth = 4
    ctx.strokeStyle = themeOf(run.level).floor
    ctx.strokeText('Ready!', at(treatSpot.x), at(treatSpot.y))
    ctx.fillStyle = '#ffe36a'
    ctx.fillText('Ready!', at(treatSpot.x), at(treatSpot.y))
  }
}

/** Fraction of the fright left, for the HUD timer. */
export const frightLeft = (run: Run) => run.fright / frightTime(run.level)
