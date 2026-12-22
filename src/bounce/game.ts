export const W = 360
export const H = 560
export const BALL = 9

export interface Brick {
  x: number
  y: number
  w: number
  h: number
  hp: number
  max: number
  row: number
}

export interface Run {
  level: number
  score: number
  lives: number
  paddle: number
  ball: { x: number; y: number; vx: number; vy: number }
  stuck: boolean
  bricks: Brick[]
  over: boolean
  cleared: number
}

export function paddleWidth(level: number): number {
  return Math.max(70, 112 - (level - 1) * 5)
}

export function ballSpeed(level: number): number {
  return Math.min(430, 236 + (level - 1) * 16)
}

export function layout(level: number): Brick[] {
  const cols = 5
  const rows = Math.min(7, 3 + Math.ceil(level / 2))
  const gap = 8
  const margin = 14
  const w = (W - margin * 2 - gap * (cols - 1)) / cols
  const h = 20
  const bricks: Brick[] = []
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      if (level > 1 && (row * 3 + col + level) % 8 === 0) continue
      const hp = level >= 3 && (row + col + level) % 5 === 0 ? 2 : 1
      bricks.push({
        x: margin + col * (w + gap),
        y: 56 + row * (h + gap),
        w,
        h,
        hp,
        max: hp,
        row,
      })
    }
  }
  return bricks
}

export function startRun(): Run {
  return serve({
    level: 1,
    score: 0,
    lives: 3,
    paddle: W / 2,
    ball: { x: W / 2, y: H - 50, vx: 0, vy: 0 },
    stuck: true,
    bricks: layout(1),
    over: false,
    cleared: 0,
  })
}

export function serve(run: Run): Run {
  return {
    ...run,
    stuck: true,
    ball: { x: run.paddle, y: H - 50, vx: 0, vy: 0 },
  }
}

/** Angle is measured from straight up, in radians. */
export function launch(run: Run, angle = run.level % 2 ? 0.42 : -0.42): Run {
  if (!run.stuck || run.over || run.lives <= 0) return run
  const speed = ballSpeed(run.level)
  const lean = Math.max(-1.1, Math.min(1.1, angle))
  return {
    ...run,
    stuck: false,
    ball: { ...run.ball, vx: Math.sin(lean) * speed, vy: -Math.cos(lean) * speed },
  }
}

export function movePaddle(run: Run, x: number): Run {
  const half = paddleWidth(run.level) / 2
  const paddle = Math.min(W - half - 6, Math.max(half + 6, x))
  return { ...run, paddle, ball: run.stuck ? { ...run.ball, x: paddle } : run.ball }
}

function bouncePaddle(run: Run): Run {
  const half = paddleWidth(run.level) / 2
  const offset = Math.max(-1, Math.min(1, (run.ball.x - run.paddle) / half))
  const angle = offset * (Math.PI / 3.1)
  const speed = Math.min(ballSpeed(run.level) + 24, Math.hypot(run.ball.vx, run.ball.vy) + 6)
  return {
    ...run,
    ball: {
      x: run.ball.x,
      y: H - 36 - BALL,
      vx: Math.sin(angle) * speed,
      vy: -Math.cos(angle) * speed,
    },
  }
}

function hit(ball: Run['ball'], brick: Brick): boolean {
  const nx = Math.max(brick.x, Math.min(ball.x, brick.x + brick.w))
  const ny = Math.max(brick.y, Math.min(ball.y, brick.y + brick.h))
  const dx = ball.x - nx
  const dy = ball.y - ny
  return dx * dx + dy * dy <= BALL * BALL
}

export function step(run: Run, dt: number): { run: Run; event: 'none' | 'wall' | 'paddle' | 'brick' | 'clear' | 'miss' } {
  if (run.over || run.stuck || run.lives <= 0) return { run, event: 'none' }
  let event: 'none' | 'wall' | 'paddle' | 'brick' | 'clear' | 'miss' = 'none'
  let next = { ...run, ball: { ...run.ball }, bricks: run.bricks.map(brick => ({ ...brick })) }
  const slices = Math.max(1, Math.ceil(dt / 0.008))
  const slice = dt / slices

  for (let i = 0; i < slices; i++) {
    next.ball.x += next.ball.vx * slice
    next.ball.y += next.ball.vy * slice

    if (next.ball.x < BALL) {
      next.ball.x = BALL
      next.ball.vx = Math.abs(next.ball.vx)
      event = 'wall'
    } else if (next.ball.x > W - BALL) {
      next.ball.x = W - BALL
      next.ball.vx = -Math.abs(next.ball.vx)
      event = 'wall'
    }
    if (next.ball.y < BALL + 8) {
      next.ball.y = BALL + 8
      next.ball.vy = Math.abs(next.ball.vy)
      event = 'wall'
    }

    const half = paddleWidth(next.level) / 2
    const paddleTop = H - 36
    if (next.ball.vy > 0 && next.ball.y + BALL >= paddleTop && next.ball.y < paddleTop + 16
      && next.ball.x >= next.paddle - half - 2 && next.ball.x <= next.paddle + half + 2) {
      next = bouncePaddle(next)
      event = 'paddle'
    }

    for (const brick of next.bricks) {
      if (brick.hp <= 0 || !hit(next.ball, brick)) continue
      const overlapX = Math.min(next.ball.x + BALL - brick.x, brick.x + brick.w - (next.ball.x - BALL))
      const overlapY = Math.min(next.ball.y + BALL - brick.y, brick.y + brick.h - (next.ball.y - BALL))
      if (overlapX < overlapY) {
        const left = next.ball.x < brick.x + brick.w / 2
        next.ball.x = left ? brick.x - BALL : brick.x + brick.w + BALL
        next.ball.vx = left ? -Math.abs(next.ball.vx) : Math.abs(next.ball.vx)
      } else {
        const above = next.ball.y < brick.y + brick.h / 2
        next.ball.y = above ? brick.y - BALL : brick.y + brick.h + BALL
        next.ball.vy = above ? -Math.abs(next.ball.vy) : Math.abs(next.ball.vy)
      }
      brick.hp -= 1
      next.score += brick.hp === 0 ? 10 * brick.max : 5
      event = 'brick'
      break
    }

    if (next.bricks.every(brick => brick.hp <= 0)) {
      const bonus = 40 * next.level
      next = serve({
        ...next,
        score: next.score + bonus,
        level: next.level + 1,
        bricks: layout(next.level + 1),
        cleared: next.level,
      })
      return { run: next, event: 'clear' }
    }

    if (next.ball.y - BALL > H) {
      const lives = next.lives - 1
      if (lives <= 0) return { run: { ...next, lives: 0, over: true }, event: 'miss' }
      return { run: serve({ ...next, lives }), event: 'miss' }
    }
  }

  return { run: next, event }
}
