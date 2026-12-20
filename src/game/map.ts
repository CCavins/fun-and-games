export interface Vec {
  x: number
  y: number
}

export interface Pad {
  id: number
  x: number
  y: number
}

export const BOARD_W = 360
export const BOARD_H = 560
export const PATH_WIDTH = 28

export const PATH: Vec[] = [
  { x: 180, y: -8 },
  { x: 180, y: 58 },
  { x: 72, y: 58 },
  { x: 72, y: 162 },
  { x: 288, y: 162 },
  { x: 288, y: 274 },
  { x: 72, y: 274 },
  { x: 72, y: 386 },
  { x: 180, y: 386 },
  { x: 180, y: 528 },
]

export const PADS: Pad[] = [
  { id: 0, x: 246, y: 34 },
  { id: 1, x: 128, y: 108 },
  { id: 2, x: 148, y: 196 },
  { id: 3, x: 214, y: 196 },
  { id: 4, x: 222, y: 228 },
  { id: 5, x: 138, y: 228 },
  { id: 6, x: 148, y: 320 },
  { id: 7, x: 222, y: 332 },
  { id: 8, x: 128, y: 438 },
  { id: 9, x: 246, y: 448 },
]

export interface PathSeg {
  ax: number
  ay: number
  bx: number
  by: number
  len: number
  start: number
}

export interface BuiltPath {
  segs: PathSeg[]
  total: number
}

export function buildPath(points: Vec[] = PATH): BuiltPath {
  const segs: PathSeg[] = []
  let total = 0
  for (let i = 0; i < points.length - 1; i++) {
    const a = points[i]
    const b = points[i + 1]
    const len = Math.hypot(b.x - a.x, b.y - a.y)
    segs.push({ ax: a.x, ay: a.y, bx: b.x, by: b.y, len, start: total })
    total += len
  }
  return { segs, total }
}

export const BUILT_PATH = buildPath()

export function pointAt(path: BuiltPath, dist: number): Vec & { angle: number } {
  const d = Math.max(0, Math.min(path.total, dist))
  for (let i = 0; i < path.segs.length; i++) {
    const s = path.segs[i]
    if (d <= s.start + s.len || i === path.segs.length - 1) {
      const t = s.len === 0 ? 0 : (d - s.start) / s.len
      return {
        x: s.ax + (s.bx - s.ax) * t,
        y: s.ay + (s.by - s.ay) * t,
        angle: Math.atan2(s.by - s.ay, s.bx - s.ax),
      }
    }
  }
  const last = path.segs[path.segs.length - 1]
  return { x: last.bx, y: last.by, angle: 0 }
}

export function distToSegment(px: number, py: number, s: PathSeg): number {
  const dx = s.bx - s.ax
  const dy = s.by - s.ay
  const len2 = dx * dx + dy * dy
  const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((px - s.ax) * dx + (py - s.ay) * dy) / len2))
  const x = s.ax + dx * t
  const y = s.ay + dy * t
  return Math.hypot(px - x, py - y)
}

export function padClearance(pad: Pad, path: BuiltPath = BUILT_PATH): number {
  let min = Infinity
  for (const s of path.segs) min = Math.min(min, distToSegment(pad.x, pad.y, s))
  return min
}

export function closestPathDist(px: number, py: number, path: BuiltPath = BUILT_PATH): { dist: number; gap: number } {
  let bestGap = Infinity
  let bestDist = 0
  for (const s of path.segs) {
    const dx = s.bx - s.ax
    const dy = s.by - s.ay
    const len2 = dx * dx + dy * dy
    const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((px - s.ax) * dx + (py - s.ay) * dy) / len2))
    const x = s.ax + dx * t
    const y = s.ay + dy * t
    const gap = Math.hypot(px - x, py - y)
    if (gap < bestGap) {
      bestGap = gap
      bestDist = s.start + s.len * t
    }
  }
  return { dist: bestDist, gap: bestGap }
}
