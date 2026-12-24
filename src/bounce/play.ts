import { buzz, comboNote, sfx } from '../game/audio.ts'
import { Fx } from '../fx.ts'
import { drawItem, loadItems } from '../art.ts'
import { mountShell, sharpCanvas } from '../shell.ts'
import { BALL, H, PADDLE_Y, W, comboMultiplier, isBoss, launch, movePaddle, paddleWidth, startRun, step, type PickupKind } from './game.ts'
import { loadBounce, saveBounce } from './storage.ts'
import './play.css'

const COLORS = ['#ff6d6d', '#ffb14a', '#ffe066', '#7ddea2', '#6ec8ff', '#b28cff', '#ff8ec8']

const PICKUPS: Record<PickupKind, [sprite: string, label: string]> = {
  multi: ['ball1', 'Multi-ball!'], wide: ['ball2', 'Wide paddle!'], fire: ['ball3', 'Fireball!'], heart: ['ball4', 'Extra life!'],
}

export async function mountBounce(root: HTMLElement) {
  const atlas = await loadItems()
  const loaded = loadBounce()
  let run = loaded.saved ?? startRun()
  let record = loaded.best
  let previousBest = loaded.best
  let holding = 0
  let clock = 0
  let savedAt = 0
  let hint = ''

  const shell = mountShell(root, {
    id: 'bounce',
    name: 'Brick Bounce',
    // A held ball already waits for the player, so only a live ball counts down.
    countdown: () => !run.stuck,
    body: `
      <div class="hud-row bounce-stats">
        <span class="hearts"></span>
        <strong data-score></strong>
        <span>Level <b data-level></b></span>
      </div>
      <div class="fit">
        <canvas aria-label="Brick field. Drag to move the paddle. Tap to launch."></canvas>
      </div>
      <p class="hint"></p>`,
    isOver: () => run.over,
    score: () => run.score,
    previousBest: () => previousBest,
    summary: () => `${run.score.toLocaleString()} points · Level ${run.level} · Best ${record.toLocaleString()}`,
    save: persist,
    onPause: () => { holding = 0 },
    restart() {
      previousBest = record
      run = startRun()
      hint = ''
      fx.clear()
      persist()
    },
    onKey(event) {
      const dir = event.key === 'ArrowLeft' || event.key === 'a' ? -1 : event.key === 'ArrowRight' || event.key === 'd' ? 1 : 0
      if (dir) {
        event.preventDefault()
        holding = dir
      } else if ((event.code === 'Space' || event.key === 'Enter') && !event.repeat) {
        event.preventDefault()
        fire()
      }
    },
  })
  const fx = new Fx(shell.reduce)
  const canvas = shell.get<HTMLCanvasElement>('canvas')
  const ctx = sharpCanvas(canvas, W, H)
  const sky = ctx.createLinearGradient(0, 0, 0, H)
  sky.addColorStop(0, '#1d2a6b')
  sky.addColorStop(1, '#5b3d8f')

  // The aim line sweeps side to side; launching locks in where it points.
  const aimAngle = () => Math.sin(clock * 1.5) * 0.95

  function fire() {
    if (!run.stuck || !shell.playing()) return
    run = launch(run, aimAngle())
    hint = ''
    sfx('hop')
    persist()
  }

  function hud() {
    shell.get('[data-score]').textContent = run.score.toLocaleString()
    shell.get('[data-level]').textContent = String(run.level)
    shell.hearts(run.lives)
    shell.get('.hint').textContent = hint || (run.stuck ? isBoss(run.level) ? 'Boss wall! Break the core to bring it all down.' : 'Drag to move. Tap to launch along the line.' : 'Catch falling pickups with the paddle')
  }

  function persist() {
    record = saveBounce(run).best
    hud()
  }

  function draw() {
    fx.begin(ctx)
    ctx.fillStyle = sky
    ctx.fillRect(-20, -20, W + 40, H + 40)
    ctx.fillStyle = '#ffffff22'
    for (let i = 0; i < 18; i++) ctx.fillRect((i * 47) % W, (i * 73) % 180, 2, 2)

    for (const brick of run.bricks) {
      if (brick.hp <= 0) continue
      const core = brick.kind === 'core'
      const cx = brick.x + brick.w / 2
      const cy = brick.y + brick.h / 2
      ctx.fillStyle = core ? '#e8456b' : brick.kind === 'bomb' ? '#4a3a5e' : brick.kind === 'gift' ? '#fff1b8' : COLORS[(brick.row + run.level) % COLORS.length]
      ctx.beginPath()
      ctx.roundRect(brick.x, brick.y, brick.w, brick.h, core ? 14 : 6)
      ctx.fill()
      ctx.fillStyle = '#ffffff55'
      ctx.beginPath()
      ctx.roundRect(brick.x + 4, brick.y + 3, brick.w - 8, 4, 3)
      ctx.fill()
      if (core) {
        // An angry face, and a bar for how much is left.
        ctx.fillStyle = '#fff'
        for (const side of [-1, 1]) {
          ctx.beginPath()
          ctx.ellipse(cx + side * 20, cy - 4, 8, 9, 0, 0, Math.PI * 2)
          ctx.fill()
        }
        const ball = run.balls[0]
        ctx.fillStyle = ctx.strokeStyle = '#3a1030'
        ctx.lineWidth = 4
        for (const side of [-1, 1]) {
          ctx.beginPath()
          ctx.arc(cx + side * 20 + Math.max(-3, Math.min(3, (ball.x - cx) / 30)), cy - 1, 4, 0, Math.PI * 2)
          ctx.fill()
          ctx.beginPath()
          ctx.moveTo(cx + side * 30, cy - 17)
          ctx.lineTo(cx + side * 12, cy - 10)
          ctx.stroke()
        }
        ctx.fillRect(brick.x + 14, brick.y + brick.h - 10, brick.w - 28, 5)
        ctx.fillStyle = '#ffe066'
        ctx.fillRect(brick.x + 14, brick.y + brick.h - 10, (brick.w - 28) * brick.hp / brick.max, 5)
      } else if (brick.kind === 'bomb') drawItem(ctx, atlas, 'ball5', cx, cy, 21)
      else if (brick.kind === 'gift') drawItem(ctx, atlas, 'road1', cx, cy, 16)
      else if (brick.max > 1) {
        ctx.fillStyle = '#ffffffdd'
        for (let i = 0; i < brick.hp; i++) {
          ctx.beginPath()
          ctx.arc(cx + (i - (brick.hp - 1) / 2) * 9, cy + 3, 2.8, 0, Math.PI * 2)
          ctx.fill()
        }
      }
    }
    for (const pickup of run.pickups) drawItem(ctx, atlas, PICKUPS[pickup.kind][0], pickup.x, pickup.y, 32, shell.reduce ? 0 : Math.sin(clock * 5) * 0.15)

    const half = paddleWidth(run) / 2
    ctx.fillStyle = run.wide > 0 && (run.wide > 2 || Math.sin(clock * 16) > 0) ? '#7ddea2' : '#ffe08a'
    ctx.beginPath()
    ctx.roundRect(run.paddle - half, PADDLE_Y, half * 2, 14, 8)
    ctx.fill()
    ctx.fillStyle = '#fff6cc'
    ctx.beginPath()
    ctx.roundRect(run.paddle - half + 8, PADDLE_Y + 3, half * 2 - 16, 4, 3)
    ctx.fill()

    if (run.stuck && !run.over) {
      const angle = aimAngle()
      const ball = run.balls[0]
      ctx.strokeStyle = '#ffffffaa'
      ctx.lineWidth = 3
      ctx.setLineDash([5, 8])
      ctx.beginPath()
      ctx.moveTo(ball.x + Math.sin(angle) * 16, ball.y - Math.cos(angle) * 16)
      ctx.lineTo(ball.x + Math.sin(angle) * 110, ball.y - Math.cos(angle) * 110)
      ctx.stroke()
      ctx.setLineDash([])
    }

    for (const ball of run.balls) {
      if (!run.stuck && !shell.reduce) {
        for (let i = 1; i < 6; i++) {
          ctx.fillStyle = run.fire > 0 ? `rgba(255, 130, 50, ${0.5 - i * 0.08})` : `rgba(255, 244, 210, ${0.28 - i * 0.05})`
          ctx.beginPath()
          ctx.arc(ball.x - ball.vx * i * 0.011, ball.y - ball.vy * i * 0.011, BALL * (1 - i * 0.12), 0, Math.PI * 2)
          ctx.fill()
        }
      }
      drawItem(ctx, atlas, run.fire > 0 ? 'ball3' : 'ball0', ball.x, ball.y, BALL * (run.fire > 0 ? 3.2 : 2.5), run.stuck || shell.reduce ? 0 : clock * 5)
    }
    if (run.combo >= 4) {
      ctx.font = '900 24px "Outfit Variable", sans-serif'
      ctx.textAlign = 'right'
      ctx.fillStyle = '#ffd23f'
      ctx.fillText(`×${comboMultiplier(run.combo)}`, W - 14, 34)
    }
    fx.end(ctx)
  }

  let downX = 0
  function aim(event: PointerEvent) {
    if (!shell.playing()) return
    const box = canvas.getBoundingClientRect()
    run = movePaddle(run, ((event.clientX - box.left) / box.width) * W)
  }
  canvas.onpointerdown = event => {
    if (!event.isPrimary) return
    canvas.setPointerCapture(event.pointerId)
    downX = event.clientX
    if (!run.stuck) aim(event)
  }
  canvas.onpointermove = event => {
    if (canvas.hasPointerCapture(event.pointerId) && (!run.stuck || Math.abs(event.clientX - downX) > 8)) aim(event)
  }
  canvas.onpointerup = event => {
    if (event.isPrimary && Math.abs(event.clientX - downX) <= 8) fire()
  }
  shell.listen('keyup', event => {
    if (['ArrowLeft', 'ArrowRight', 'a', 'd'].includes(event.key)) holding = 0
  })

  shell.loop((dt, now) => {
    clock += dt
    if (holding) run = movePaddle(run, run.paddle + holding * 380 * dt)
    const move = fx.step(dt)
    if (!move) return
    const before = run
    const result = step(run, move)
    run = result.run
    let bounced = false
    for (const event of result.events) {
      if (event.type === 'break') {
        comboNote(event.combo - 1)
        fx.burst(event.x, event.y, COLORS[(event.row + before.level) % COLORS.length], { count: 10 })
        if (event.gained >= 20) fx.float(event.x, event.y, `+${event.gained}`, '#fff', event.gained >= 200 ? 30 : 15)
      } else if (event.type === 'hit') {
        sfx('brick')
        if (event.core) fx.shake(0.2)
      } else if (event.type === 'boom') {
        sfx('boom')
        fx.shake(0.45)
        fx.ring(event.x, event.y, '#ffb14a', 80)
      } else if (event.type === 'pickup') {
        sfx('power')
        fx.float(event.x, PADDLE_Y - 24, PICKUPS[event.kind][1], '#a8e6ff', 20)
        fx.ring(event.x, PADDLE_Y, '#a8e6ff', 60)
      } else if (event.type === 'miss') {
        sfx('hurt')
        buzz(60)
        fx.shake(0.6)
        shell.say(`${run.lives} lives left.`)
      } else if (event.type === 'clear') {
        sfx('fanfare')
        if (isBoss(before.level)) {
          fx.shake(1)
          for (let i = 0; i < 5; i++) fx.burst(60 + i * 60, 90 + i % 2 * 50, COLORS, { count: 22, speed: 260 })
        }
        fx.float(W / 2, H / 2, isBoss(before.level) ? 'Boss down!' : `Level ${run.cleared} clear!`, '#ffe08a', 32)
        hint = isBoss(run.level) ? '' : `Level ${run.cleared} cleared. Tap to launch the next ball.`
        shell.say(`Level ${run.cleared} cleared. Score ${run.score}.`)
      } else if (event.type !== 'lost' && !bounced) {
        bounced = true
        sfx('bounce')
      }
    }
    if (run.over || run.level !== before.level || run.lives !== before.lives) persist()
    else if (result.events.length) {
      hud()
      if (now - savedAt > 800) {
        savedAt = now
        saveBounce(run)
      }
    }
    if (run.over) shell.showMenu()
  }, draw)
  hud()
  shell.start()
  return shell
}
