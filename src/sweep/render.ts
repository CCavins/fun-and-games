import { drawFrame, type Atlas } from '../sprites.ts'
import type { Run } from './game.ts'

export const NUM = ['', '#2f6fe0', '#2f9a45', '#d64545', '#3b3f9a', '#8a3a22', '#1f8a86', '#2a2430', '#6a6570']

export interface View {
  cell: number
  width: number
  height: number
}

export function viewOf(run: Run, cell: number): View {
  return { cell, width: run.cols * cell, height: run.rows * cell }
}

function sprite(ctx: CanvasRenderingContext2D, atlas: Atlas, name: string, x: number, y: number, size: number) {
  const frame = atlas.frames[name]
  if (!frame) return
  const scale = size / Math.max(frame[2], frame[3])
  drawFrame(ctx, atlas, name, x, y, { scale })
}

/** Tiles are painted edge to edge so the meadow reads as one board. */
function tile(ctx: CanvasRenderingContext2D, atlas: Atlas, name: string, x: number, y: number, size: number) {
  const frame = atlas.frames[name]
  if (!frame) return
  ctx.drawImage(atlas.image, frame[0], frame[1], frame[2], frame[3], x, y, size, size)
}

export interface Look {
  cursor: number
  flagging: boolean
  /** When each tile started to appear, in the same milliseconds as `now`. It may be in the future. */
  born: Map<number, number>
  now: number
  /** A finger resting on a tile, and how close it is to planting a flag. */
  hold: { index: number; progress: number } | null
  /** The tile a hint points at. */
  hint: number
}

export function drawBoard(ctx: CanvasRenderingContext2D, atlas: Atlas, run: Run, view: View, look: Look): void {
  const { cell } = view
  ctx.clearRect(0, 0, view.width, view.height)
  for (let i = 0; i < run.cells.length; i++) {
    const item = run.cells[i]!
    const x = (i % run.cols) * cell
    const y = Math.floor(i / run.cols) * cell
    const cx = x + cell / 2
    const cy = y + cell / 2
    const lost = run.over && !run.won
    const born = look.born.get(i)
    const age = born === undefined ? 1 : Math.min(1, (look.now - born) / 200)
    const shown = (item.open || item.mine && run.over) && age > 0
    if (!shown || age < 1) {
      tile(ctx, atlas, 'cover', x, y, cell)
      // A flag drops into place.
      if (item.flag && !item.open) sprite(ctx, atlas, 'flag', cx, cy + cell * 0.04 - (item.mine && run.over ? 0 : (1 - Math.max(0, age)) * cell * 0.5), cell * 0.9)
    }
    if (shown) {
      const size = age < 1 ? 0.5 + 0.5 * age + Math.sin(age * Math.PI) * 0.12 : 1
      ctx.save()
      ctx.translate(cx, cy)
      ctx.scale(size, size)
      ctx.globalAlpha = Math.min(1, age * 1.6)
      tile(ctx, atlas, 'open', -cell / 2, -cell / 2, cell)
      if (item.mine) sprite(ctx, atlas, i === run.boom ? 'boom' : 'mine', 0, cell * 0.02, cell * 0.78)
      else if (item.near) {
        ctx.fillStyle = NUM[item.near]!
        ctx.font = `800 ${Math.round(cell * 0.58)}px system-ui, sans-serif`
        ctx.textAlign = 'center'
        ctx.textBaseline = 'middle'
        ctx.lineWidth = Math.max(2, cell * 0.08)
        ctx.strokeStyle = '#fff6e4'
        ctx.strokeText(String(item.near), 0, 1)
        ctx.fillText(String(item.near), 0, 1)
      }
      ctx.restore()
    }
    if (lost && item.flag && !item.mine) {
      ctx.strokeStyle = '#d64545'
      ctx.lineWidth = Math.max(2, cell * 0.08)
      ctx.beginPath()
      ctx.moveTo(x + cell * 0.28, y + cell * 0.28)
      ctx.lineTo(x + cell * 0.72, y + cell * 0.72)
      ctx.moveTo(x + cell * 0.72, y + cell * 0.28)
      ctx.lineTo(x + cell * 0.28, y + cell * 0.72)
      ctx.stroke()
    }
    if (i === look.hint && !item.open) {
      ctx.strokeStyle = '#4fd6ff'
      ctx.lineWidth = Math.max(3, cell * 0.12)
      ctx.globalAlpha = 0.65 + 0.35 * Math.sin(look.now / 140)
      ctx.strokeRect(x + 2, y + 2, cell - 4, cell - 4)
      ctx.globalAlpha = 1
    }
    if (i === look.cursor) {
      ctx.strokeStyle = look.flagging ? '#ff6b6b' : '#ffe08a'
      ctx.lineWidth = 2
      ctx.strokeRect(x + 1.5, y + 1.5, cell - 3, cell - 3)
    }
  }
  // The ring stays visible around the fingertip while a flag is coming.
  const hold = look.hold
  if (hold && hold.index >= 0 && hold.progress > 0.2) {
    const x = (hold.index % run.cols + 0.5) * cell
    const y = (Math.floor(hold.index / run.cols) + 0.5) * cell
    ctx.strokeStyle = '#ffd23f'
    ctx.lineWidth = 4
    ctx.lineCap = 'round'
    ctx.beginPath()
    ctx.arc(x, y, cell * 0.95, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.min(1, hold.progress))
    ctx.stroke()
  }
}
