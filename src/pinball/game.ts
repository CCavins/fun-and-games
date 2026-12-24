import { random } from '../slot.ts'
import { TABLES, tableOf, type Line, type Point, type TableId, type Task } from './tables.ts'

export const W = 360
export const H = 600
export const R = 8.5
export const BALLS = 3
export const LOCKS = 2
export const GRAVITY = 760
export const EXTRA_AT = 500000
/** The right-hand lane the ball is launched from. */
export const LANE = { left: 322, right: 350, floor: 578, x: 336 }
export const FLIPPER = { length: 60, y: 540, left: 98, right: 234, rest: 0.5, up: -0.52 }
const MAX_SPEED = 1350
const STEP = 1 / 480
const SAVE_TIME = 12
const RAMP_SPEED = 560
/** Up out of the left outlane and back into play. */
const KICKBACK: readonly Point[] = [[20, 524], [20, 440], [46, 400], [84, 372]]

export interface Ball {
  id: number
  x: number
  y: number
  vx: number
  vy: number
  /** Distance ridden along the ramp or kickback, or -1 on the playfield. */
  ramp: number
  /** Set while the ride is the kickback rather than the ramp. */
  kicked: boolean
  /** Seconds left inside the scoop. */
  held: number
  /** Stops the scoop or ramp catching a ball it has just let go. */
  cool: number
  /** How long it has barely moved. */
  still: number
  /** Sensors the ball is over, so each is counted once per visit. */
  over: number
}

export interface Run {
  table: TableId
  score: number
  /** Which ball of three is in play. */
  ball: number
  extra: number
  earnedExtra: boolean
  over: boolean
  balls: Ball[]
  /** Balls waiting to be shot out automatically, for multiball and ball save. */
  queue: number
  queueTime: number
  /** 0 to 1 while the plunger is pulled back, -1 otherwise. */
  plunge: number
  /** Ball save: seconds left in which a lost ball comes straight back. */
  save: number
  /** Set until the ball in the lane has been launched by hand. */
  fresh: boolean
  /** The top lane worth a skill shot, or -1 once it has been decided. */
  skill: number
  mult: number
  lanes: boolean[]
  /** Which targets are down in each bank, as bits. */
  down: number[]
  reset: number[]
  lockLit: boolean
  locked: number
  multiball: boolean
  mission: number
  progress: number
  /** How many times every mission has been finished. */
  stage: number
  /** Seconds of double scoring left. */
  frenzy: number
  kickback: boolean
  /** What the end-of-ball bonus is counted from. */
  tally: { bumpers: number; ramps: number; targets: number }
  /** A pause after a ball is lost. */
  wait: number
  tilt: boolean
  nudges: number[]
  time: number
  left: number
  right: number
  ghost: number
  wheel: number
  nextId: number
  /** Time not yet simulated, carried to the next frame. */
  spare: number
}

export interface Input { left: boolean; right: boolean; plunger: boolean }

export type EventType =
  | 'launch' | 'bumper' | 'sling' | 'target' | 'bank' | 'spin' | 'lane' | 'lanes' | 'skill' | 'scoop' | 'kick' | 'lock'
  | 'multiball' | 'ramp' | 'jackpot' | 'mission' | 'wizard' | 'ghost' | 'wheel' | 'kickback' | 'saved' | 'drain'
  | 'ballEnd' | 'extra' | 'over' | 'tilt' | 'warn' | 'nudge' | 'knock'

export interface Event { type: EventType; x: number; y: number; points?: number; text?: string }

interface Wall { a: Point; b: Point; bounce?: number; /** The way a slingshot throws the ball. */ sling?: Point; /** Only stops balls on this side. */ oneWay?: Point }

const wall = (x1: number, y1: number, x2: number, y2: number, more: Partial<Wall> = {}): Wall => ({ a: [x1, y1], b: [x2, y2], ...more })
const chain = (points: readonly Point[], more: Partial<Wall> = {}): Wall[] => points.slice(1).map((b, i) => ({ a: points[i]!, b, ...more }))

/** The curved top of the table. */
export const ARC: readonly Point[] = Array.from({ length: 33 }, (_, i) => {
  const angle = Math.PI + i / 32 * Math.PI
  return [180 + Math.cos(angle) * 170, 160 + Math.sin(angle) * 150] as const
})

export const SLINGS: readonly (readonly [Point, Point, Point])[] = [
  [[54, 420], [96, 504], [54, 482]],
  [[278, 420], [236, 504], [278, 482]],
]
export const GUIDES: readonly (readonly Point[])[] = [
  [[30, 420], [30, 500], [FLIPPER.left, FLIPPER.y - 4]],
  [[302, 420], [302, 500], [FLIPPER.right, FLIPPER.y - 4]],
]
export const SEPARATORS: readonly Line[] = [97, 143, 189, 235].map(x => [x, 52, x, 84] as const)
export const LANES: readonly Point[] = [[120, 68], [166, 68], [212, 68]]
export const GATE: Line = [LANE.left, 170, LANE.right, 140]

const SHARED: Wall[] = [
  ...chain(ARC, { bounce: 0.3 }),
  wall(10, 160, 10, 640),
  wall(LANE.right, 160, LANE.right, 640),
  wall(LANE.left, 170, LANE.left, 640),
  wall(LANE.left, LANE.floor, LANE.right, LANE.floor, { bounce: 0.1 }),
  // One way: a launched ball passes up through, and can't fall back in.
  wall(...GATE, { oneWay: [-0.73, -0.68] }),
  ...SLINGS.flatMap(([top, low, corner]) => [
    // The kicking face points up and in, towards the middle of the table.
    { a: top, b: low, sling: [top[0] < W / 2 ? 0.89 : -0.89, -0.45] as const },
    wall(corner[0], corner[1], top[0], top[1]),
    wall(low[0], low[1], corner[0], corner[1]),
  ]),
  ...GUIDES.flatMap(points => chain(points, { bounce: 0.2 })),
  ...SEPARATORS.map(line => wall(...line)),
]

const built = new Map<TableId, Wall[]>()
function wallsOf(id: TableId): Wall[] {
  let walls = built.get(id)
  if (!walls) {
    const table = tableOf(id)
    walls = [...SHARED, ...table.ramp.rails.map(rail => wall(...rail)), ...table.banks.flatMap(bank => chain(bank.wedge))]
    built.set(id, walls)
  }
  return walls
}

const length = (path: readonly Point[]) => path.slice(1).reduce((sum, b, i) => sum + Math.hypot(b[0] - path[i]![0], b[1] - path[i]![1]), 0)

/** Where a ball that has ridden `distance` along a ramp is. */
export function along(path: readonly Point[], distance: number): Point {
  let left = distance
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1]!
    const b = path[i]!
    const step = Math.hypot(b[0] - a[0], b[1] - a[1])
    if (left <= step) return [a[0] + (b[0] - a[0]) * left / step, a[1] + (b[1] - a[1]) * left / step]
    left -= step
  }
  return path[path.length - 1]!
}

function newBall(run: Run, x = LANE.x, y = LANE.floor - R): Ball {
  return { id: run.nextId++, x, y, vx: 0, vy: 0, ramp: -1, kicked: false, held: 0, cool: 0, still: 0, over: 0 }
}

/** Put the next ball in the lane, ready to be launched. */
function serve(run: Run): void {
  run.balls = [newBall(run)]
  run.fresh = true
  run.skill = Math.floor(random() * 3)
  run.tilt = false
  run.nudges = []
  run.plunge = -1
  run.save = 0
  run.queue = 0
  run.multiball = false
}

export function startRun(table: TableId = TABLES[0]!.id): Run {
  const run: Run = {
    table, score: 0, ball: 1, extra: 0, earnedExtra: false, over: false,
    balls: [], queue: 0, queueTime: 0, plunge: -1, save: 0, fresh: true, skill: 0,
    mult: 1, lanes: [false, false, false], down: [0, 0], reset: [0, 0],
    lockLit: false, locked: 0, multiball: false, mission: 0, progress: 0, stage: 0, frenzy: 0, kickback: true,
    tally: { bumpers: 0, ramps: 0, targets: 0 }, wait: 0, tilt: false, nudges: [], time: 0,
    left: FLIPPER.rest, right: FLIPPER.rest, ghost: 0, wheel: 0, nextId: 1, spare: 0,
  }
  serve(run)
  return run
}

/** A saved game comes back with its ball waiting in the lane, so nothing is lost mid-flight. */
export function restore(run: Run): Run {
  if (run.over) return run
  const skill = run.skill
  const wasFresh = run.fresh
  const multiball = run.multiball
  serve(run)
  run.fresh = wasFresh
  run.skill = wasFresh && skill >= 0 ? skill : run.skill
  run.wait = 0
  if (multiball) run.locked = 0
  run.left = FLIPPER.rest
  run.right = FLIPPER.rest
  run.spare = 0
  return run
}

export const inLane = (ball: Ball) => ball.x > LANE.left && ball.y > 190 && ball.ramp < 0
export const resting = (ball: Ball) => inLane(ball) && ball.y > LANE.floor - R - 3 && Math.abs(ball.vy) < 30
/** True while a ball is waiting for the player to pull the plunger. */
export const awaiting = (run: Run) => !run.over && !run.wait && run.balls.some(resting)

export function mission(run: Run) {
  return tableOf(run.table).missions[run.mission % tableOf(run.table).missions.length]!
}

function add(run: Run, points: number, events: Event[], type: EventType, x: number, y: number, text?: string): void {
  const value = points * (run.frenzy > 0 ? 2 : 1)
  run.score += value
  events.push({ type, x, y, points: value || undefined, text })
  if (!run.earnedExtra && run.score >= EXTRA_AT) {
    run.earnedExtra = true
    run.extra++
    events.push({ type: 'extra', x: W / 2, y: H / 2, text: 'Extra ball!' })
  }
}

function multiball(run: Run, events: Event[]): void {
  run.multiball = true
  run.queue += Math.max(0, 3 - run.balls.length - run.queue)
  run.queueTime = 0.6
  run.save = Math.max(run.save, 10)
  events.push({ type: 'multiball', x: W / 2, y: 260, text: 'Multiball!' })
}

/** Count one more of what the current mission asks for. */
function progress(run: Run, task: Task, events: Event[]): void {
  const goal = mission(run)
  if (goal.task !== task) return
  run.progress++
  if (run.progress < goal.need) return
  run.progress = 0
  run.mission++
  add(run, 5000 * (run.stage + 1), events, 'mission', W / 2, 260, `${goal.label}: done!`)
  if (run.mission < tableOf(run.table).missions.length) return
  run.mission = 0
  run.stage++
  run.frenzy = 30
  add(run, 25000, events, 'wizard', W / 2, 220, 'Table mastered! Double points')
  multiball(run, events)
}

/** Push a ball out of a line and bounce it, returning how hard it was moving into it. */
function collide(ball: Ball, ax: number, ay: number, bx: number, by: number, radius: number, bounce: number, surface?: (px: number, py: number) => Point): number {
  const dx = bx - ax
  const dy = by - ay
  const t = Math.max(0, Math.min(1, ((ball.x - ax) * dx + (ball.y - ay) * dy) / (dx * dx + dy * dy || 1)))
  const px = ax + dx * t
  const py = ay + dy * t
  const ox = ball.x - px
  const oy = ball.y - py
  const gap = Math.hypot(ox, oy)
  if (gap >= radius || gap < 1e-6) return 0
  const nx = ox / gap
  const ny = oy / gap
  ball.x = px + nx * radius
  ball.y = py + ny * radius
  const [sx, sy] = surface?.(px, py) ?? [0, 0]
  const into = (ball.vx - sx) * nx + (ball.vy - sy) * ny
  if (into >= 0) return 0
  // A gentle touch doesn't bounce at all, so a ball can roll and be cradled.
  const lively = -into > 60 ? bounce : 0
  ball.vx -= (1 + lively) * into * nx
  ball.vy -= (1 + lively) * into * ny
  return -into
}

/** Knock a ball away from a round object. */
function pop(ball: Ball, x: number, y: number, radius: number, kick: number, bounce = 0.75): boolean {
  const ox = ball.x - x
  const oy = ball.y - y
  const gap = Math.hypot(ox, oy)
  if (gap >= radius + R) return false
  const nx = gap ? ox / gap : 0
  const ny = gap ? oy / gap : -1
  ball.x = x + nx * (radius + R)
  ball.y = y + ny * (radius + R)
  const into = ball.vx * nx + ball.vy * ny
  const out = Math.max(kick, -into * bounce)
  ball.vx += (out - into) * nx
  ball.vy += (out - into) * ny
  return true
}

function flipper(run: Run, ball: Ball, side: 'left' | 'right', spin: number): void {
  const angle = side === 'left' ? run.left : Math.PI - run.right
  const px = FLIPPER[side]
  const py = FLIPPER.y
  const tipX = px + Math.cos(angle) * FLIPPER.length
  const tipY = py + Math.sin(angle) * FLIPPER.length
  // The right flipper is the left one mirrored, so it turns the other way.
  const turn = side === 'left' ? spin : -spin
  collide(ball, px, py, tipX, tipY, R + 5.5, 0.25, (cx, cy) => [-turn * (cy - py), turn * (cx - px)])
}

export const ghostX = (run: Run) => {
  const ghost = tableOf(run.table).ghost!
  return (ghost.from + ghost.to) / 2 + Math.sin(run.ghost) * (ghost.to - ghost.from) / 2
}

function drain(run: Run, ball: Ball, events: Event[]): void {
  run.balls = run.balls.filter(other => other !== ball)
  if (run.save > 0 && !run.tilt) {
    run.queue++
    run.queueTime = Math.max(run.queueTime, 0.7)
    events.push({ type: 'saved', x: ball.x, y: H - 30, text: 'Ball saved!' })
    return
  }
  events.push({ type: 'drain', x: ball.x, y: H - 20 })
  if (run.balls.length + run.queue > 0) {
    if (run.balls.length + run.queue === 1) run.multiball = false
    return
  }
  const { bumpers, ramps, targets } = run.tally
  const bonus = run.tilt ? 0 : (bumpers * 100 + ramps * 1500 + targets * 250) * run.mult
  run.score += bonus
  events.push({ type: 'ballEnd', x: W / 2, y: 300, points: bonus, text: run.tilt ? 'Tilt: no bonus' : `Bonus ${bonus.toLocaleString()} (x${run.mult})` })
  run.tally = { bumpers: 0, ramps: 0, targets: 0 }
  run.mult = 1
  run.lanes = [false, false, false]
  run.frenzy = 0
  run.multiball = false
  run.save = 0
  if (run.extra > 0) run.extra--
  else if (run.ball >= BALLS) {
    run.over = true
    events.push({ type: 'over', x: W / 2, y: 300 })
    return
  } else run.ball++
  run.kickback = true
  run.wait = 1.6
}

/** Flippers turn at a fixed rate; the ball takes their speed when struck. */
function turn(from: number, held: boolean): [number, number] {
  const target = held ? FLIPPER.up : FLIPPER.rest
  const rate = held ? 19 : 11
  const next = from > target ? Math.max(target, from - rate * STEP) : Math.min(target, from + rate * STEP)
  return [next, (next - from) / STEP]
}

function move(run: Run, ball: Ball, events: Event[], spins: { left: number; right: number }): void {
  const table = tableOf(run.table)
  if (ball.held > 0) {
    ball.held -= STEP
    if (ball.held <= 0) {
      ball.held = 0
      ball.cool = 0.5
      ball.vx = table.scoop.out[0] + (random() - 0.5) * 80
      ball.vy = table.scoop.out[1]
      events.push({ type: 'kick', x: ball.x, y: ball.y })
    }
    return
  }
  if (ball.ramp >= 0) {
    const path = ball.kicked ? KICKBACK : table.ramp.path
    ball.ramp += (ball.kicked ? 800 : RAMP_SPEED) * STEP
    const [x, y] = along(path, ball.ramp)
    ball.x = x
    ball.y = y
    if (ball.ramp >= length(path)) {
      ball.ramp = -1
      ball.cool = 0.4
      ;[ball.vx, ball.vy] = ball.kicked ? [150, -260] : table.ramp.out
      ball.kicked = false
    }
    return
  }

  ball.cool = Math.max(0, ball.cool - STEP)
  ball.vy += GRAVITY * STEP
  const speed = Math.hypot(ball.vx, ball.vy)
  if (speed > MAX_SPEED) {
    ball.vx *= MAX_SPEED / speed
    ball.vy *= MAX_SPEED / speed
  }
  const before = ball.y
  ball.x += ball.vx * STEP
  ball.y += ball.vy * STEP

  for (const item of wallsOf(run.table)) {
    if (item.oneWay && (ball.x - item.a[0]) * item.oneWay[0] + (ball.y - item.a[1]) * item.oneWay[1] < 0) continue
    const hit = collide(ball, item.a[0], item.a[1], item.b[0], item.b[1], R + 1, item.bounce ?? 0.45)
    // Only a ball on the face's own side is thrown: the same kick from behind would pin it there.
    if (item.sling && hit > 70 && !run.tilt && (ball.x - item.a[0]) * item.sling[0] + (ball.y - item.a[1]) * item.sling[1] > R) {
      const power = 390 + random() * 80
      ball.vx = item.sling[0] * power
      ball.vy = item.sling[1] * power - 140
      add(run, 110, events, 'sling', ball.x, ball.y)
    } else if (hit > 260) events.push({ type: 'knock', x: ball.x, y: ball.y })
  }

  for (const b of table.bumpers) {
    if (pop(ball, b.x, b.y, b.r, run.tilt ? 0 : 340)) {
      if (run.tilt) continue
      run.tally.bumpers++
      add(run, 250, events, 'bumper', b.x, b.y)
      progress(run, 'bumper', events)
    }
  }

  table.banks.forEach((bank, i) => {
    bank.targets.forEach((line, t) => {
      if (run.down[i]! & 1 << t) return
      if (collide(ball, line[0], line[1], line[2], line[3], R + 2.5, 0.5) < 40 || run.tilt) return
      run.down[i]! |= 1 << t
      run.tally.targets++
      add(run, 750, events, 'target', (line[0] + line[2]) / 2, (line[1] + line[3]) / 2)
      if (run.down[i] !== 7) return
      run.reset[i] = 1.2
      if (!run.multiball) run.lockLit = true
      add(run, 3000, events, 'bank', (line[0] + line[2]) / 2, line[1], run.multiball ? 'Bank cleared' : 'Lock is lit')
      progress(run, 'bank', events)
    })
  })

  if (table.ghost) {
    const x = ghostX(run)
    if (pop(ball, x, table.ghost.y, table.ghost.r, 260) && !run.tilt && ball.cool <= 0) {
      ball.cool = 0.25
      add(run, 1500, events, 'ghost', x, table.ghost.y)
      progress(run, 'ghost', events)
    }
  }

  if (table.wheel) {
    const { x, y, arm, speed: rate } = table.wheel
    for (const offset of [0, Math.PI / 2]) {
      const dx = Math.cos(run.wheel + offset) * arm
      const dy = Math.sin(run.wheel + offset) * arm
      const hit = collide(ball, x - dx, y - dy, x + dx, y + dy, R + 3, 0.5, (cx, cy) => [-rate * (cy - y), rate * (cx - x)])
      if (hit > 90 && !run.tilt && ball.cool <= 0) {
        ball.cool = 0.3
        add(run, 600, events, 'wheel', x, y)
        progress(run, 'wheel', events)
      }
    }
  }

  flipper(run, ball, 'left', spins.left)
  flipper(run, ball, 'right', spins.right)

  // Top lanes.
  LANES.forEach(([x, y], i) => {
    const bit = 1 << i
    if (Math.hypot(ball.x - x, ball.y - y) > 13) {
      ball.over &= ~bit
      return
    }
    if (ball.over & bit) return
    ball.over |= bit
    if (run.skill === i) add(run, 5000, events, 'skill', x, y, 'Skill shot!')
    run.skill = -1
    run.lanes[i] = true
    add(run, 500, events, 'lane', x, y)
    if (!run.lanes.every(Boolean)) return
    run.lanes = [false, false, false]
    run.mult = Math.min(5, run.mult + 1)
    run.kickback = true
    add(run, 2000, events, 'lanes', 166, 100, `Bonus x${run.mult}`)
  })

  // The spinner pays by how fast the ball passes through.
  const [sx, sy, ex] = table.spinner
  if ((before - sy) * (ball.y - sy) < 0 && ball.x > sx && ball.x < ex && !run.tilt) {
    const turns = Math.min(8, 1 + Math.floor(Math.abs(ball.vy) / 150))
    add(run, 150 * turns, events, 'spin', (sx + ex) / 2, sy)
    for (let i = 0; i < turns; i++) progress(run, 'spin', events)
  }

  const [mx, my] = table.ramp.mouth
  if (ball.cool <= 0 && ball.vy < -240 && Math.hypot(ball.x - mx, ball.y - my) < 19) {
    ball.ramp = 0
    run.tally.ramps++
    if (run.multiball) add(run, 10000, events, 'jackpot', mx, my, 'Jackpot!')
    else add(run, 3000, events, 'ramp', mx, my)
    progress(run, 'ramp', events)
    return
  }

  const scoop = table.scoop
  if (ball.cool <= 0 && !run.tilt && Math.hypot(ball.x - scoop.x, ball.y - scoop.y) < 14 && Math.hypot(ball.vx, ball.vy) < 950) {
    ball.x = scoop.x
    ball.y = scoop.y
    ball.vx = 0
    ball.vy = 0
    ball.held = 1.1
    add(run, 1500, events, 'scoop', scoop.x, scoop.y)
    progress(run, 'scoop', events)
    if (run.lockLit && !run.multiball) {
      run.lockLit = false
      run.locked++
      if (run.locked >= LOCKS) {
        run.locked = 0
        multiball(run, events)
      } else events.push({ type: 'lock', x: scoop.x, y: scoop.y, text: `Ball ${run.locked} locked` })
    }
    return
  }

  // The left outlane's kickback throws a lost ball back up once.
  if (run.kickback && !run.tilt && ball.x < 30 && ball.y > 520 && ball.vy > 0) {
    run.kickback = false
    ball.ramp = 0
    ball.kicked = true
    events.push({ type: 'kickback', x: 20, y: 520, text: 'Kickback!' })
  }
}

/** Balls bounce off each other during multiball. */
function clack(a: Ball, b: Ball): void {
  if (a.ramp >= 0 || b.ramp >= 0 || a.held > 0 || b.held > 0 || inLane(a) || inLane(b)) return
  const dx = b.x - a.x
  const dy = b.y - a.y
  const gap = Math.hypot(dx, dy)
  if (gap >= R * 2 || gap < 1e-6) return
  const nx = dx / gap
  const ny = dy / gap
  const shift = (R * 2 - gap) / 2
  a.x -= nx * shift
  a.y -= ny * shift
  b.x += nx * shift
  b.y += ny * shift
  const along = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny
  if (along <= 0) return
  a.vx -= along * nx * 0.95
  a.vy -= along * ny * 0.95
  b.vx += along * nx * 0.95
  b.vy += along * ny * 0.95
}

function launch(run: Run, ball: Ball, power: number, events: Event[]): void {
  ball.vy = -(1010 + 290 * power)
  ball.vx = 0
  ball.still = 0
  if (run.fresh) {
    run.fresh = false
    run.save = SAVE_TIME
  }
  events.push({ type: 'launch', x: ball.x, y: ball.y })
}

function tick(run: Run, input: Input, events: Event[]): void {
  run.time += STEP
  const table = tableOf(run.table)
  if (table.ghost) run.ghost += STEP * 1.3
  if (table.wheel) run.wheel = (run.wheel + table.wheel.speed * STEP) % (Math.PI * 2)
  const [left, leftSpin] = turn(run.left, input.left && !run.tilt)
  const [right, rightSpin] = turn(run.right, input.right && !run.tilt)
  run.left = left
  run.right = right
  if (run.over) return
  if (run.wait > 0) {
    run.wait -= STEP
    if (run.wait <= 0) {
      run.wait = 0
      serve(run)
    }
    return
  }
  run.frenzy = Math.max(0, run.frenzy - STEP)
  // The save clock waits while a ball is still in the lane.
  if (!run.balls.some(inLane)) run.save = Math.max(0, run.save - STEP)
  run.reset.forEach((time, i) => {
    if (!time) return
    run.reset[i] = Math.max(0, time - STEP)
    if (run.reset[i]) return
    // Don't stand the targets up through a ball that's still among them.
    const busy = table.banks[i]!.targets.some(([x1, y1, x2, y2]) => run.balls.some(ball => Math.hypot(ball.x - (x1 + x2) / 2, ball.y - (y1 + y2) / 2) < 24))
    if (busy) run.reset[i] = 0.2
    else run.down[i] = 0
  })

  // Balls queued for multiball or ball save are shot out one at a time.
  if (run.queue > 0) {
    run.queueTime -= STEP
    if (run.queueTime <= 0 && !run.balls.some(inLane)) {
      const ball = newBall(run)
      run.balls.push(ball)
      run.queue--
      run.queueTime = 0.9
      launch(run, ball, 0.3 + random() * 0.6, events)
    }
  }

  for (const ball of [...run.balls]) {
    if (resting(ball)) {
      ball.vy = 0
      ball.y = LANE.floor - R - 2
      // In multiball nobody has to reach for the plunger.
      if (run.multiball) launch(run, ball, 0.3 + random() * 0.6, events)
      else if (input.plunger) run.plunge = Math.min(1, Math.max(0, run.plunge) + STEP / 0.9)
      else if (run.plunge >= 0) {
        launch(run, ball, run.plunge, events)
        run.plunge = -1
      }
      continue
    }
    move(run, ball, events, { left: leftSpin, right: rightSpin })
    if (ball.y > H + 20) {
      drain(run, ball, events)
      continue
    }
    // Nothing should ever leave the table. If it does, hand the ball back.
    if (ball.x < 0 || ball.x > W || ball.y < 0) {
      ball.x = LANE.x
      ball.y = LANE.floor - R - 2
      ball.vx = 0
      ball.vy = 0
      continue
    }
    const slow = ball.held <= 0 && ball.ramp < 0 && Math.hypot(ball.vx, ball.vy) < 25
    // A ball cradled on a raised flipper is meant to be still.
    ball.still = slow && !input.left && !input.right ? ball.still + STEP : 0
    if (ball.still > 2) {
      ball.still = 0
      ball.vx = (random() - 0.5) * 300
      ball.vy = -320
    }
  }
  for (let i = 0; i < run.balls.length; i++) for (let j = i + 1; j < run.balls.length; j++) clack(run.balls[i]!, run.balls[j]!)
}

/** Advance the game by `dt` seconds with the buttons held as given. */
export function step(run: Run, input: Input, dt: number): Event[] {
  const events: Event[] = []
  run.spare += Math.min(0.05, dt)
  while (run.spare >= STEP) {
    run.spare -= STEP
    tick(run, input, events)
  }
  return events
}

/** A shove to save a ball. Too many in a short time tilts the machine. */
export function nudge(run: Run): Event[] {
  const events: Event[] = []
  if (run.over || run.tilt || run.wait) return events
  run.nudges = [...run.nudges.filter(time => run.time - time < 4), run.time]
  const way = random() < 0.5 ? -1 : 1
  for (const ball of run.balls) {
    if (ball.held > 0 || ball.ramp >= 0 || inLane(ball)) continue
    ball.vx += way * (90 + random() * 60)
    ball.vy -= 130
  }
  events.push({ type: 'nudge', x: way, y: 0 })
  if (run.nudges.length >= 5) {
    run.tilt = true
    run.save = 0
    events.push({ type: 'tilt', x: W / 2, y: 300, text: 'TILT' })
  } else if (run.nudges.length === 4) events.push({ type: 'warn', x: W / 2, y: 300, text: 'Easy! One more tilts' })
  return events
}

/** A flipper press moves the lit top lanes along, so a gap can be steered under the ball. */
export function rotateLanes(run: Run, way: -1 | 1): void {
  if (run.over || run.tilt) return
  const [a, b, c] = run.lanes as [boolean, boolean, boolean]
  run.lanes = way < 0 ? [b, c, a] : [c, a, b]
}
