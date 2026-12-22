import type { TowerKind } from './balance.ts'

/** Where each turret's weapon sits, in board units. Shots start here, so what you see matches what fires. */
interface Turret {
  /** Height of the weapon's pivot above the foot of the tower. */
  rise: number
  /** Distance from the pivot to the tip, before and after choosing a specialty. */
  reach: [number, number]
  /** Crystals and coils fire from their middle and never turn. */
  turns: boolean
}

export const TURRETS: Record<TowerKind, Turret> = {
  bolt: { rise: 32, reach: [24, 27], turns: true },
  cannon: { rise: 32, reach: [23, 28], turns: true },
  frost: { rise: 36, reach: [0, 0], turns: false },
  arc: { rise: 40, reach: [0, 0], turns: false },
  longbow: { rise: 43, reach: [21, 24], turns: true },
  flame: { rise: 40, reach: [18, 21], turns: true },
  lance: { rise: 41, reach: [36, 34], turns: true },
}

/** The foot of every tower sits this far below the middle of its pad. */
export const FOOT = 14
/** Aim at an enemy's body, not the road under its feet. */
export const CHEST = 8

export function pivotOf(kind: TowerKind, pad: { x: number; y: number }): { x: number; y: number } {
  return { x: pad.x, y: pad.y + FOOT - TURRETS[kind].rise }
}

export function muzzleOf(kind: TowerKind, upgraded: boolean, angle: number, pad: { x: number; y: number }): { x: number; y: number } {
  const pivot = pivotOf(kind, pad)
  const reach = TURRETS[kind].reach[upgraded ? 1 : 0]
  return { x: pivot.x + Math.cos(angle) * reach, y: pivot.y + Math.sin(angle) * reach }
}
