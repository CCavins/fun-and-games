/*
 * The three tables. All share the outer walls, the plunger lane, the slingshots
 * and the flippers; what stands between them differs from table to table.
 *
 * The playfield is 360 × 600 units with y running down towards the flippers.
 */
export type TableId = 'orbit' | 'manor' | 'temple'
export type Point = readonly [number, number]
export type Line = readonly [number, number, number, number]

export type Task = 'bumper' | 'ramp' | 'bank' | 'scoop' | 'spin' | 'ghost' | 'wheel'
export interface Mission { task: Task; need: number; label: string }

export interface Table {
  id: TableId
  name: string
  blurb: string
  bumpers: readonly { x: number; y: number; r: number }[]
  /** Sets of three drop targets standing just in front of a solid wedge. */
  banks: readonly { targets: readonly Line[]; wedge: readonly Point[] }[]
  /** A hole that holds the ball for a moment, then throws it back out. */
  scoop: { x: number; y: number; out: Point }
  /** A ball climbing fast through the mouth rides the path and is let go at its end. */
  ramp: { mouth: Point; rails: readonly Line[]; path: readonly Point[]; out: Point }
  spinner: Line
  /** A ghost that drifts from side to side and can be hit. */
  ghost?: { y: number; from: number; to: number; r: number }
  /** A turning bar that bats the ball about. */
  wheel?: { x: number; y: number; arm: number; speed: number }
  missions: readonly Mission[]
}

/** A bank leaning against the wall at `edge`, facing into the table. */
function bank(edge: number, inward: 1 | -1, x: number, y: number): Table['banks'][number] {
  const lean = 7 * inward
  return {
    targets: [0, 1, 2].map(i => [x + lean * i, y + 25 * i, x + lean * (i + 1) - inward, y + 25 * i + 22] as const),
    // Close behind the targets, so a ball can never slip in between when they stand up again.
    wedge: [[edge, y - 22], [x - 5 * inward, y - 2], [x + lean * 3 - 5 * inward, y + 76], [edge, y + 98]],
  }
}

export const TABLES: readonly Table[] = [
  {
    id: 'orbit',
    name: 'Star Harbor',
    blurb: 'Warp ramp, docking bay and spinning satellite',
    bumpers: [{ x: 122, y: 140, r: 19 }, { x: 210, y: 140, r: 19 }, { x: 166, y: 190, r: 19 }],
    banks: [bank(10, 1, 34, 300), bank(322, -1, 298, 296)],
    scoop: { x: 262, y: 246, out: [-190, 230] },
    ramp: {
      mouth: [82, 262],
      rails: [[58, 250, 60, 298], [106, 250, 104, 298]],
      path: [[82, 262], [74, 196], [84, 116], [128, 72], [200, 62], [266, 98], [300, 186], [296, 300], [290, 420], [290, 468]],
      out: [0, 170],
    },
    spinner: [12, 228, 60, 228],
    missions: [
      { task: 'bumper', need: 10, label: 'Charge the planets' },
      { task: 'ramp', need: 2, label: 'Fly the warp ramp' },
      { task: 'bank', need: 1, label: 'Clear a shield bank' },
      { task: 'scoop', need: 2, label: 'Dock at the station' },
      { task: 'spin', need: 8, label: 'Spin the satellite' },
    ],
  },
  {
    id: 'manor',
    name: 'Moonlit Manor',
    blurb: 'A wandering ghost, four pumpkins and the old crypt',
    bumpers: [{ x: 166, y: 126, r: 17 }, { x: 126, y: 166, r: 17 }, { x: 206, y: 166, r: 17 }, { x: 166, y: 206, r: 17 }],
    banks: [bank(10, 1, 32, 306), bank(322, -1, 300, 306)],
    scoop: { x: 68, y: 244, out: [200, 220] },
    ramp: {
      mouth: [260, 262],
      rails: [[236, 250, 238, 298], [284, 250, 282, 298]],
      path: [[260, 262], [270, 196], [256, 108], [208, 70], [130, 68], [72, 112], [42, 200], [38, 320], [42, 420], [42, 468]],
      out: [0, 170],
    },
    spinner: [282, 228, 320, 228],
    ghost: { y: 278, from: 112, to: 214, r: 17 },
    missions: [
      { task: 'ghost', need: 3, label: 'Catch the ghost' },
      { task: 'bumper', need: 15, label: 'Light the pumpkins' },
      { task: 'scoop', need: 2, label: 'Visit the crypt' },
      { task: 'ramp', need: 2, label: 'Climb to the attic' },
      { task: 'bank', need: 2, label: 'Board up the windows' },
    ],
  },
  {
    id: 'temple',
    name: 'Golden Temple',
    blurb: 'Sun drums, a hungry idol and a turning stone wheel',
    bumpers: [{ x: 104, y: 160, r: 24 }, { x: 228, y: 160, r: 24 }],
    banks: [bank(10, 1, 34, 302), bank(322, -1, 298, 302)],
    scoop: { x: 166, y: 122, out: [60, 240] },
    ramp: {
      mouth: [254, 262],
      rails: [[230, 250, 232, 298], [278, 250, 276, 298]],
      path: [[254, 262], [272, 190], [252, 96], [180, 56], [100, 82], [72, 170], [112, 250], [210, 318], [288, 408], [290, 468]],
      out: [0, 170],
    },
    spinner: [12, 228, 60, 228],
    wheel: { x: 148, y: 290, arm: 28, speed: 2.4 },
    missions: [
      { task: 'wheel', need: 4, label: 'Turn the sun wheel' },
      { task: 'scoop', need: 2, label: 'Feed the stone idol' },
      { task: 'bumper', need: 12, label: 'Beat the sun drums' },
      { task: 'ramp', need: 2, label: 'Cross the vine bridge' },
      { task: 'bank', need: 2, label: 'Break the stone seals' },
    ],
  },
]

export const tableOf = (id: string) => TABLES.find(table => table.id === id) ?? TABLES[0]!
