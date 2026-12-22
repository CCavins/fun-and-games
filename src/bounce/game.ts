import { random as roll, seeded } from '../slot.ts'

export const W = 360
export const H = 560
export const BALL = 9
export const PADDLE_Y = H - 36
export const WIDE_TIME = 12
export const FIRE_TIME = 6

const COLS = 7
const GAP = 6
const MARGIN = 10
const BRICK_W = (W - MARGIN * 2 - GAP * (COLS - 1)) / COLS
const BRICK_H = 20
const TOP = 54

export type BrickKind = 'plain' | 'bomb' | 'gift' | 'core'
export type PickupKind = 'multi' | 'wide' | 'fire' | 'heart'

export interface Brick {
  kind: BrickKind
  x: number
  y: number
  w: number
  h: number
  hp: number
  max: number
  row: number
  /** Swaying bricks swing this far either side of home. */
  home: number
  sway: number
}

export interface Ball {
  x: number
  y: number
  vx: number
  vy: number
}

export interface Pickup {
  kind: PickupKind
  x: number
  y: number
}

export interface Run {
  level: number
  score: number
  lives: number
  paddle: number
  balls: Ball[]
  stuck: boolean
  bricks: Brick[]
  pickups: Pickup[]
  /** Bricks broken since a ball last touched the paddle. */
  combo: number
  wide: number
  fire: number
  time: number
  over: boolean
  cleared: number
}

export type Event =
  | { type: 'wall' | 'paddle' | 'lost' | 'miss' | 'clear' }
  | { type: 'hit'; x: number; y: number; row: number; core: boolean }
  | { type: 'break'; x: number; y: number; row: number; gained: number; combo: number }
  | { type: 'boom'; x: number; y: number }
  | { type: 'pickup'; x: number; kind: PickupKind }

// 1-3 are hits to break, b explodes, g always drops a pickup and C is a boss
// core three columns wide. Rows that start with ~ sway from side to side.
const LAYOUTS = [
  ['1111111', '1111111', '1g111g1'],
  ['...1...', '..1g1..', '.11b11.', '1111111', '2.111.2'],
  ['1.1.1.1', '.1.b.1.', '1.1.1.1', '.g.1.g.', '1.b.b.1'],
  ['1111111', '~.11g11.', '2112112', '~.1b1b1.', '.......', '1111111'],
  ['11g1g11', '1.....1', '1.C...1', '1.....1', '1.....1', '.2b1b2.'],
  ['...2...', '..2g2..', '.21b12.', '2111112', '.21b12.', '..2g2..'],
  ['2.1.1.2', '2.b.g.2', '2.1.1.2', '2.1.b.2', '2.g.1.2', '1.1.1.1'],
  ['2222222', '2.....2', '2.bgb.2', '2.1.1.2', '2.....2', '222.222'],
  ['~.1b1b1.', '2.2.2.2', '~.11g11.', '2.2.2.2', '~.1b1b1.', '.......', '~.2ggg2.'],
  ['2bg2gb2', '2.....2', '2.C...2', '2.....2', '2.....2', '3.....3', '.22b22.'],
]

export const isBoss = (level: number) => level % 5 === 0

export function layout(level: number): Brick[] {
  const lap = Math.floor((level - 1) / LAYOUTS.length)
  const random = seeded(level * 7919)
  const bricks: Brick[] = []
  LAYOUTS[(level - 1) % LAYOUTS.length].forEach((line, row) => {
    const sways = line[0] === '~'
    const cells = [...(sways ? line.slice(1) : line)]
    // Later laps mirror each wall, toughen it and hide more bombs in it.
    if (lap % 2 && !cells.includes('C')) cells.reverse()
    cells.forEach((cell, col) => {
      if (cell === '.') return
      const core = cell === 'C'
      const kind: BrickKind = core ? 'core' : cell === 'g' ? 'gift' : cell === 'b' || (lap && random() < 0.08) ? 'bomb' : 'plain'
      const hp = core ? 10 + Math.floor(level / 5) * 4 : kind === 'plain' ? Math.min(4, Number(cell) + (random() < lap * 0.35 ? 1 : 0)) : 1
      const x = MARGIN + col * (BRICK_W + GAP)
      bricks.push({
        kind, x, home: x, hp, max: hp, row,
        y: TOP + row * (BRICK_H + GAP),
        w: core ? BRICK_W * 3 + GAP * 2 : BRICK_W,
        h: core ? BRICK_H * 2 + GAP : BRICK_H,
        sway: core ? 40 : sways ? 38 : 0,
      })
    })
  })
  return bricks
}

export function paddleWidth(run: Pick<Run, 'level' | 'wide'>): number {
  return Math.max(66, 108 - (run.level - 1) * 3.5) * (run.wide > 0 ? 1.5 : 1)
}

export function ballSpeed(level: number): number {
  return Math.min(470, 250 + (level - 1) * 15)
}

export const comboMultiplier = (combo: number) => Math.min(5, 1 + Math.floor(combo / 4))

export function startRun(): Run {
  return serve({
    level: 1, score: 0, lives: 3, paddle: W / 2, balls: [], stuck: true, bricks: layout(1), pickups: [],
    combo: 0, wide: 0, fire: 0, time: 0, over: false, cleared: 0,
  })
}

/** Hold one ball on the paddle, ready to launch. */
export function serve(run: Run): Run {
  return { ...run, stuck: true, balls: [{ x: run.paddle, y: H - 50, vx: 0, vy: 0 }], pickups: [], combo: 0, wide: 0, fire: 0 }
}

/** Angle is measured from straight up, in radians. */
export function launch(run: Run, angle = run.level % 2 ? 0.42 : -0.42): Run {
  if (!run.stuck || run.over || run.lives <= 0) return run
  const speed = ballSpeed(run.level)
  const lean = Math.max(-1.1, Math.min(1.1, angle))
  return { ...run, stuck: false, balls: [{ ...run.balls[0], vx: Math.sin(lean) * speed, vy: -Math.cos(lean) * speed }] }
}

export function movePaddle(run: Run, x: number): Run {
  const half = paddleWidth(run) / 2
  const paddle = Math.min(W - half - 6, Math.max(half + 6, x))
  return { ...run, paddle, balls: run.stuck ? [{ ...run.balls[0], x: paddle }] : run.balls }
}

function touches(ball: Ball, brick: Brick): boolean {
  const dx = ball.x - Math.max(brick.x, Math.min(ball.x, brick.x + brick.w))
  const dy = ball.y - Math.max(brick.y, Math.min(ball.y, brick.y + brick.h))
  return dx * dx + dy * dy <= BALL * BALL
}

export function step(current: Run, dt: number, random: () => number = roll): { run: Run; events: Event[] } {
  if (current.over || current.lives <= 0) return { run: current, events: [] }
  const events: Event[] = []
  const run: Run = {
    ...current,
    time: current.time + dt,
    balls: current.balls.map(ball => ({ ...ball })),
    bricks: current.bricks.map(brick => ({ ...brick })),
    pickups: current.pickups.map(pickup => ({ ...pickup })),
  }
  for (const brick of run.bricks) {
    if (brick.sway) brick.x = brick.home + Math.sin(run.time * (brick.kind === 'core' ? 1.1 : 0.9) + (brick.kind === 'core' ? 0 : brick.row)) * brick.sway
  }
  if (run.stuck) return { run, events }
  run.wide = Math.max(0, run.wide - dt)
  run.fire = Math.max(0, run.fire - dt)

  const damage = (brick: Brick, amount: number) => {
    if (brick.hp <= 0) return
    brick.hp = Math.max(0, brick.hp - amount)
    const x = brick.x + brick.w / 2
    const y = brick.y + brick.h / 2
    if (brick.hp > 0) {
      run.score += 5
      events.push({ type: 'hit', x, y, row: brick.row, core: brick.kind === 'core' })
      return
    }
    run.combo++
    const gained = (brick.kind === 'core' ? 250 : 10 * brick.max) * comboMultiplier(run.combo)
    run.score += gained
    events.push({ type: 'break', x, y, row: brick.row, gained, combo: run.combo })
    if (brick.kind === 'gift' || (brick.kind === 'plain' && random() < 0.05)) {
      const pick = random()
      const kind = run.lives < 3 && pick > 0.88 ? 'heart' : pick < 0.4 ? 'multi' : pick < 0.72 ? 'wide' : 'fire'
      run.pickups.push({ kind, x, y })
    }
    if (brick.kind === 'bomb') {
      events.push({ type: 'boom', x, y })
      for (const other of run.bricks) {
        const dx = Math.max(other.x - x, 0, x - other.x - other.w)
        const dy = Math.max(other.y - y, 0, y - other.y - other.h)
        if (other.hp > 0 && Math.hypot(dx, dy) < 44) damage(other, 2)
      }
    }
    // The wall can't stand without its core.
    if (brick.kind === 'core') for (const other of run.bricks) damage(other, other.hp)
  }

  const slices = Math.max(1, Math.ceil(dt / 0.008))
  const slice = dt / slices
  for (let i = 0; i < slices; i++) {
    const half = paddleWidth(run) / 2
    for (const ball of run.balls) {
      ball.x += ball.vx * slice
      ball.y += ball.vy * slice
      if (ball.x < BALL || ball.x > W - BALL) {
        ball.vx = ball.x < BALL ? Math.abs(ball.vx) : -Math.abs(ball.vx)
        ball.x = Math.max(BALL, Math.min(W - BALL, ball.x))
        events.push({ type: 'wall' })
      }
      if (ball.y < BALL + 8) {
        ball.y = BALL + 8
        ball.vy = Math.abs(ball.vy)
        events.push({ type: 'wall' })
      }
      if (ball.vy > 0 && ball.y + BALL >= PADDLE_Y && ball.y < PADDLE_Y + 16 && Math.abs(ball.x - run.paddle) <= half + 4) {
        const angle = Math.max(-1, Math.min(1, (ball.x - run.paddle) / half)) * (Math.PI / 3.1)
        const speed = Math.min(ballSpeed(run.level) + 60, Math.hypot(ball.vx, ball.vy) + 5)
        Object.assign(ball, { y: PADDLE_Y - BALL, vx: Math.sin(angle) * speed, vy: -Math.cos(angle) * speed })
        run.combo = 0
        events.push({ type: 'paddle' })
      }
      const brick = run.bricks.find(item => item.hp > 0 && touches(ball, item))
      if (!brick) continue
      const pierce = run.fire > 0 && brick.kind !== 'core'
      if (!pierce) {
        const overlapX = Math.min(ball.x + BALL - brick.x, brick.x + brick.w - (ball.x - BALL))
        const overlapY = Math.min(ball.y + BALL - brick.y, brick.y + brick.h - (ball.y - BALL))
        if (overlapX < overlapY) {
          const left = ball.x < brick.x + brick.w / 2
          ball.x = left ? brick.x - BALL : brick.x + brick.w + BALL
          ball.vx = left ? -Math.abs(ball.vx) : Math.abs(ball.vx)
        } else {
          const above = ball.y < brick.y + brick.h / 2
          ball.y = above ? brick.y - BALL : brick.y + brick.h + BALL
          ball.vy = above ? -Math.abs(ball.vy) : Math.abs(ball.vy)
        }
        // A nearly flat ball could rattle between the walls for ages.
        const speed = Math.hypot(ball.vx, ball.vy)
        if (Math.abs(ball.vy) < speed * 0.22) {
          ball.vy = Math.sign(ball.vy || 1) * speed * 0.22
          ball.vx = Math.sign(ball.vx) * Math.sqrt(speed * speed - ball.vy * ball.vy)
        }
      }
      damage(brick, pierce ? 4 : run.fire > 0 ? 2 : 1)
    }

    if (run.bricks.every(brick => brick.hp <= 0)) {
      events.push({ type: 'clear' })
      return {
        run: serve({
          ...run,
          score: run.score + (isBoss(run.level) ? 150 : 50) * run.level,
          level: run.level + 1, bricks: layout(run.level + 1), cleared: run.level,
        }),
        events,
      }
    }

    const before = run.balls.length
    run.balls = run.balls.filter(ball => ball.y - BALL <= H)
    if (!run.balls.length) {
      events.push({ type: 'miss' })
      const lives = run.lives - 1
      return { run: lives > 0 ? serve({ ...run, lives }) : { ...run, lives: 0, over: true }, events }
    }
    if (run.balls.length < before) events.push({ type: 'lost' })
  }

  for (const pickup of run.pickups) {
    pickup.y += 135 * dt
    if (pickup.y < PADDLE_Y - 12 || pickup.y > PADDLE_Y + 22 || Math.abs(pickup.x - run.paddle) > paddleWidth(run) / 2 + 14) continue
    pickup.y = H + 99
    run.score += 20
    events.push({ type: 'pickup', x: pickup.x, kind: pickup.kind })
    if (pickup.kind === 'wide') run.wide = WIDE_TIME
    else if (pickup.kind === 'fire') run.fire = FIRE_TIME
    else if (pickup.kind === 'heart') run.lives = Math.min(3, run.lives + 1)
    else {
      const lead = run.balls[0]
      const speed = Math.hypot(lead.vx, lead.vy)
      const angle = Math.atan2(lead.vx, Math.abs(lead.vy))
      for (const turn of [-0.45, 0.45]) {
        if (run.balls.length >= 6) break
        const lean = Math.max(-1.1, Math.min(1.1, angle + turn))
        run.balls.push({ x: lead.x, y: lead.y, vx: Math.sin(lean) * speed, vy: -Math.cos(lean) * speed })
      }
    }
  }
  run.pickups = run.pickups.filter(pickup => pickup.y < H + 30)
  return { run, events }
}
