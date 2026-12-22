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

export type MapId = 'hollow' | 'frost' | 'amber'

export interface GameMap {
  id: MapId
  name: string
  note: string
  /** The road, from the enemy gate to the keep. */
  road: BuiltPath
  points: Vec[]
  /** Flyers cut the corners, so they need their own cover. */
  air: BuiltPath
  pads: Pad[]
  /** Extra enemy health, to even out easier roads. */
  tough: number
}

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

export function buildPath(points: Vec[]): BuiltPath {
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

function makeMap(id: MapId, name: string, note: string, road: [number, number][], air: [number, number][], pads: [number, number][], tough = 1): GameMap {
  const toVec = ([x, y]: [number, number]) => ({ x, y })
  const points = road.map(toVec)
  return { id, name, note, points, road: buildPath(points), air: buildPath(air.map(toVec)), pads: pads.map(([x, y], pad) => ({ id: pad, x, y })), tough }
}

export const MAPS: GameMap[] = [
  makeMap('hollow', 'Pine Hollow', 'Long, even bends. A good first siege.',
    [[180, -8], [180, 58], [72, 58], [72, 162], [288, 162], [288, 274], [72, 274], [72, 386], [180, 386], [180, 528]],
    [[180, -8], [120, 130], [236, 290], [130, 410], [180, 528]],
    [[246, 34], [128, 108], [140, 192], [220, 192], [236, 244], [124, 244], [148, 320], [222, 332], [128, 438], [246, 448]]),
  makeMap('frost', 'Frost Pass', 'A winding climb. Flyers cut straight down the middle.',
    [[300, -8], [300, 90], [72, 90], [72, 200], [216, 200], [216, 310], [72, 310], [72, 420], [288, 420], [288, 528]],
    [[300, -8], [200, 140], [150, 300], [230, 430], [288, 528]],
    [[244, 46], [124, 146], [196, 146], [262, 182], [140, 256], [262, 262], [124, 366], [190, 366], [262, 366], [196, 474]]),
  makeMap('amber', 'Amber Crossing', 'The road crosses itself. Hold the middle to hit tougher raiders twice.',
    [[180, -8], [180, 360], [66, 360], [66, 200], [300, 200], [300, 440], [180, 440], [180, 528]],
    [[180, -8], [236, 130], [120, 300], [230, 420], [180, 528]],
    [[230, 84], [136, 156], [224, 156], [136, 244], [224, 244], [228, 318], [122, 306], [246, 384], [134, 408], [240, 486]], 1.25),
]

export function mapById(id: string | undefined): GameMap {
  return MAPS.find(map => map.id === id) ?? MAPS[0]
}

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

export function padClearance(pad: Pad, path: BuiltPath): number {
  let min = Infinity
  for (const s of path.segs) min = Math.min(min, distToSegment(pad.x, pad.y, s))
  return min
}

export function closestPathDist(px: number, py: number, path: BuiltPath): { dist: number; gap: number } {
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
