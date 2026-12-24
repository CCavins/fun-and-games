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

export function drawBoard(ctx: CanvasRenderingContext2D, atlas: Atlas, run: Run, view: View, cursor: number, flagging: boolean): void {
  const { cell } = view
  ctx.clearRect(0, 0, view.width, view.height)
  for (let i = 0; i < run.cells.length; i++) {
    const item = run.cells[i]!
    const x = (i % run.cols) * cell
    const y = Math.floor(i / run.cols) * cell
    const cx = x + cell / 2
    const cy = y + cell / 2
    const lost = run.over && !run.won
    const showMine = item.mine && (lost || run.won)
    if (item.open || showMine) {
      tile(ctx, atlas, 'open', x, y, cell)
      if (item.mine) sprite(ctx, atlas, i === run.boom ? 'boom' : 'mine', cx, cy + cell * 0.02, cell * 0.78)
      else if (item.near) {
        ctx.fillStyle = NUM[item.near]!
        ctx.font = `800 ${Math.round(cell * 0.52)}px system-ui, sans-serif`
        ctx.textAlign = 'center'
        ctx.textBaseline = 'middle'
        ctx.lineWidth = Math.max(2, cell * 0.08)
        ctx.strokeStyle = '#fff6e4'
        ctx.strokeText(String(item.near), cx, cy + 1)
        ctx.fillText(String(item.near), cx, cy + 1)
      }
    } else {
      tile(ctx, atlas, 'cover', x, y, cell)
      if (item.flag) sprite(ctx, atlas, 'flag', cx, cy + cell * 0.04, cell * 0.9)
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
    if (i === cursor) {
      ctx.strokeStyle = flagging ? '#ff6b6b' : '#ffe08a'
      ctx.lineWidth = 2
      ctx.strokeRect(x + 1.5, y + 1.5, cell - 3, cell - 3)
    }
  }
}
