import { drawFrame, type Atlas } from '../sprites.ts'
import { COLS, LOCK_DELAY, ROWS, SPARE, cells, ghost, type Kind, type Run } from './game.ts'

export const CELL = 24
const SIDE = 66
const GAP = 7
export const BOARD_X = SIDE + GAP
export const BOARD_Y = 6
export const W = SIDE * 2 + GAP * 2 + COLS * CELL
export const H = ROWS * CELL + BOARD_Y * 2

export const GLOW: Record<Kind | 'X', string> = {
  Z: '#ff4f6d', L: '#ff9a3c', O: '#ffd84a', S: '#5ee37a', I: '#4fe3ff', T: '#c06cff', J: '#4f7dff', X: '#9aa0b4',
}

/** A cleared row's flash, in screen rows, fading out over its life. */
export interface Flash { rows: number[]; left: number }
export const FLASH = 0.32
/** Where a hard drop passed, fading out. */
export interface Trail { cells: [number, number][]; rows: number; color: string; left: number }
export const TRAIL = 0.16

export const cellX = (x: number) => BOARD_X + x * CELL
export const cellY = (y: number) => BOARD_Y + (y - SPARE) * CELL

function gem(ctx: CanvasRenderingContext2D, atlas: Atlas, kind: string, x: number, y: number, size: number, alpha = 1) {
  drawFrame(ctx, atlas, kind, x, y, { scale: size / 80, alpha })
}

function panel(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number) {
  ctx.fillStyle = '#0d0a1fb8'
  ctx.strokeStyle = '#8d7cff40'
  ctx.lineWidth = 1.5
  ctx.beginPath()
  ctx.roundRect(x, y, w, h, 10)
  ctx.fill()
  ctx.stroke()
}

/** A piece centred in a box, for the hold and next panels. */
function mini(ctx: CanvasRenderingContext2D, atlas: Atlas, kind: Kind, cx: number, cy: number, size: number, alpha = 1) {
  const spots = cells({ kind, rot: 0, x: 0, y: 0 })
  const xs = spots.map(([x]) => x)
  const ys = spots.map(([, y]) => y)
  const ox = cx - ((Math.min(...xs) + Math.max(...xs) + 1) * size) / 2
  const oy = cy - ((Math.min(...ys) + Math.max(...ys) + 1) * size) / 2
  for (const [x, y] of spots) gem(ctx, atlas, kind, ox + x * size, oy + y * size, size, alpha)
}

function label(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, size = 11, color = '#b9b0ff') {
  ctx.fillStyle = color
  ctx.font = `800 ${size}px system-ui, sans-serif`
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(text, x, y)
}

/** How far above its place a row is still drawn while the stack settles into the gap. */
function lift(y: number, flashes: Flash[], reduce: boolean): number {
  const flash = flashes[flashes.length - 1]
  if (!flash || reduce || !flash.rows.length) return 0
  const t = Math.min(1, flash.left / (FLASH * 0.6))
  const count = flash.rows.length
  if (y < count) return 0
  // Find which old row now sits at y, by skipping the rows that were removed.
  let from = -1
  for (let kept = 0; kept <= y - count;) if (!flash.rows.includes(++from)) kept++
  return (y - from) * CELL * t
}

export function drawGems(ctx: CanvasRenderingContext2D, atlas: Atlas, run: Run, flashes: Flash[], trails: Trail[], clock: number, reduce: boolean): void {
  ctx.clearRect(0, 0, W, H)
  const bw = COLS * CELL
  const bh = ROWS * CELL

  // The well, darker towards the bottom, with a faint grid to judge columns by.
  const height = run.board.findIndex(row => row.some(Boolean))
  const danger = height >= 0 && height < SPARE + 4
  const well = ctx.createLinearGradient(0, BOARD_Y, 0, BOARD_Y + bh)
  well.addColorStop(0, '#0b0820d0')
  well.addColorStop(1, '#05040fe8')
  ctx.fillStyle = well
  ctx.beginPath()
  ctx.roundRect(BOARD_X - 3, BOARD_Y - 3, bw + 6, bh + 6, 8)
  ctx.fill()
  ctx.strokeStyle = danger ? `rgba(255, 79, 109, ${reduce ? 0.8 : 0.5 + 0.4 * Math.sin(clock * 8)})` : '#8d7cff55'
  ctx.lineWidth = 2
  ctx.stroke()
  ctx.strokeStyle = '#ffffff0d'
  ctx.lineWidth = 1
  ctx.beginPath()
  for (let x = 1; x < COLS; x++) {
    ctx.moveTo(cellX(x), BOARD_Y)
    ctx.lineTo(cellX(x), BOARD_Y + bh)
  }
  for (let y = 1; y < ROWS; y++) {
    ctx.moveTo(BOARD_X, BOARD_Y + y * CELL)
    ctx.lineTo(BOARD_X + bw, BOARD_Y + y * CELL)
  }
  ctx.stroke()

  ctx.save()
  ctx.beginPath()
  ctx.rect(BOARD_X, BOARD_Y, bw, bh)
  ctx.clip()
  for (const trail of trails) {
    for (const [x, y] of trail.cells) {
      const top = cellY(y - trail.rows)
      const fade = ctx.createLinearGradient(0, top, 0, cellY(y) + CELL)
      fade.addColorStop(0, `${trail.color}00`)
      fade.addColorStop(1, trail.color)
      ctx.globalAlpha = 0.55 * trail.left / TRAIL
      ctx.fillStyle = fade
      ctx.fillRect(cellX(x) + 3, top, CELL - 6, cellY(y) + CELL - top)
    }
  }
  ctx.globalAlpha = 1

  run.board.forEach((row, y) => {
    const up = lift(y, flashes, reduce)
    row.forEach((kind, x) => {
      if (kind) gem(ctx, atlas, run.over ? 'X' : kind, cellX(x), cellY(y) - up, CELL)
    })
  })

  if (!run.over) {
    // The ghost shows where a hard drop lands.
    const shadow = ghost(run)
    if (shadow.y !== run.piece.y) {
      ctx.strokeStyle = GLOW[run.piece.kind]
      ctx.lineWidth = 2
      for (const [x, y] of cells(shadow)) {
        gem(ctx, atlas, run.piece.kind, cellX(x), cellY(y), CELL, 0.22)
        ctx.strokeRect(cellX(x) + 2, cellY(y) + 2, CELL - 4, CELL - 4)
      }
    }
    // A piece that has landed fades a little as its lock delay runs out.
    const fade = 1 - 0.35 * Math.min(1, run.lock / LOCK_DELAY)
    for (const [x, y] of cells(run.piece)) gem(ctx, atlas, run.piece.kind, cellX(x), cellY(y), CELL, fade)
  }

  for (const flash of flashes) {
    const t = Math.max(0, (flash.left - FLASH * 0.4) / (FLASH * 0.6))
    ctx.fillStyle = `rgba(255, 255, 255, ${0.85 * t})`
    for (const row of flash.rows) {
      const grow = (1 - t) * 6
      ctx.fillRect(BOARD_X, cellY(row) - grow / 2, bw, CELL + grow)
    }
  }
  ctx.restore()

  // Hold on the left, with the level and lines beneath.
  const lx = GAP / 2
  panel(ctx, lx, BOARD_Y, SIDE, 74)
  label(ctx, 'HOLD', lx + SIDE / 2, BOARD_Y + 13)
  if (run.hold) mini(ctx, atlas, run.hold, lx + SIDE / 2, BOARD_Y + 45, 14, run.held ? 0.35 : 1)
  for (const [i, [name, value]] of ([['LEVEL', run.level], ['LINES', run.lines]] as const).entries()) {
    const y = BOARD_Y + 86 + i * 60
    panel(ctx, lx, y, SIDE, 52)
    label(ctx, name, lx + SIDE / 2, y + 14)
    label(ctx, String(value), lx + SIDE / 2, y + 35, 20, '#fff')
  }
  if (run.combo > 0) {
    const y = BOARD_Y + 206
    panel(ctx, lx, y, SIDE, 52)
    label(ctx, 'COMBO', lx + SIDE / 2, y + 14, 11, '#ffd84a')
    label(ctx, `×${run.combo}`, lx + SIDE / 2, y + 35, 20, '#ffd84a')
  }

  // Next pieces on the right, the first one largest.
  const rx = BOARD_X + bw + GAP / 2 + 3
  panel(ctx, rx, BOARD_Y, SIDE, 198)
  label(ctx, 'NEXT', rx + SIDE / 2, BOARD_Y + 13)
  run.queue.slice(0, 3).forEach((kind, i) => {
    mini(ctx, atlas, kind, rx + SIDE / 2, BOARD_Y + 48 + i * 56, i ? 12 : 15)
  })
}
