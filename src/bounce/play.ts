import { buzz, comboNote, sfx } from '../game/audio.ts'
import { Fx } from '../fx.ts'
import { mountShell, sharpCanvas } from '../shell.ts'
import { BALL, H, W, launch, movePaddle, paddleWidth, startRun, step } from './game.ts'
import { loadBounce, saveBounce } from './storage.ts'
import './play.css'

const COLORS = ['#ff6d6d', '#ffb14a', '#ffe066', '#7ddea2', '#6ec8ff', '#b28cff', '#ff8ec8']

export function mountBounce(root: HTMLElement) {
  const loaded = loadBounce()
  let run = loaded.saved ?? startRun()
  let record = loaded.best
  let previousBest = loaded.best
  let holding = 0
  let clock = 0
  let streak = 0
  let hint = ''

  const shell = mountShell(root, {
    id: 'bounce',
    name: 'Brick Bounce',
    // A held ball already waits for the player, so only a live ball counts down.
    countdown: () => !run.stuck,
    body: `
      <div class="bounce-stats">
        <span class="hearts"></span>
        <strong data-score></strong>
        <span>Level <b data-level></b></span>
      </div>
      <canvas aria-label="Brick field. Drag to move the paddle. Tap to launch."></canvas>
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
      streak = 0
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
    shell.get('.hint').textContent = hint || (run.stuck ? 'Drag to move. Tap to launch along the line.' : 'Keep the ball in play')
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
      ctx.fillStyle = COLORS[(brick.row + run.level) % COLORS.length]
      ctx.beginPath()
      ctx.roundRect(brick.x, brick.y, brick.w, brick.h, 6)
      ctx.fill()
      ctx.fillStyle = '#ffffff55'
      ctx.beginPath()
      ctx.roundRect(brick.x + 4, brick.y + 3, brick.w - 8, 4, 3)
      ctx.fill()
      if (brick.max > 1) {
        ctx.strokeStyle = brick.hp < brick.max ? '#3a2458' : '#ffffffcc'
        ctx.lineWidth = 2
        ctx.beginPath()
        if (brick.hp < brick.max) {
          ctx.moveTo(brick.x + 12, brick.y + 3)
          ctx.lineTo(brick.x + 22, brick.y + 11)
          ctx.lineTo(brick.x + 18, brick.y + 17)
        } else ctx.roundRect(brick.x + 1, brick.y + 1, brick.w - 2, brick.h - 2, 5)
        ctx.stroke()
      }
    }

    const half = paddleWidth(run.level) / 2
    ctx.fillStyle = '#ffe08a'
    ctx.beginPath()
    ctx.roundRect(run.paddle - half, H - 36, half * 2, 14, 8)
    ctx.fill()
    ctx.fillStyle = '#fff6cc'
    ctx.beginPath()
    ctx.roundRect(run.paddle - half + 8, H - 33, half * 2 - 16, 4, 3)
    ctx.fill()

    if (run.stuck && !run.over) {
      const angle = aimAngle()
      ctx.strokeStyle = '#ffffffaa'
      ctx.lineWidth = 3
      ctx.setLineDash([5, 8])
      ctx.beginPath()
      ctx.moveTo(run.ball.x + Math.sin(angle) * 16, run.ball.y - Math.cos(angle) * 16)
      ctx.lineTo(run.ball.x + Math.sin(angle) * 110, run.ball.y - Math.cos(angle) * 110)
      ctx.stroke()
      ctx.setLineDash([])
    }

    ctx.fillStyle = '#fff4d2'
    ctx.beginPath()
    ctx.arc(run.ball.x, run.ball.y, BALL, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = '#3a2a48'
    ctx.beginPath()
    ctx.arc(run.ball.x - 3, run.ball.y - 1, 1.5, 0, Math.PI * 2)
    ctx.arc(run.ball.x + 3, run.ball.y - 1, 1.5, 0, Math.PI * 2)
    ctx.fill()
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

  shell.loop(dt => {
    clock += dt
    if (holding) run = movePaddle(run, run.paddle + holding * 380 * dt)
    const move = fx.step(dt)
    if (!move) return
    const before = run
    const result = step(run, move)
    run = result.run
    if (result.event === 'none') return
    if (run.score > before.score) {
      const broken = before.bricks.filter((brick, i) => brick.hp > 0 && (result.event === 'clear' || run.bricks[i]?.hp !== brick.hp))
      for (const brick of broken.slice(0, 4)) {
        fx.burst(brick.x + brick.w / 2, brick.y + brick.h / 2, COLORS[(brick.row + before.level) % COLORS.length], { count: 10 })
      }
      comboNote(streak++)
    }
    if (result.event === 'paddle') streak = 0
    if (result.event === 'paddle' || result.event === 'wall') sfx('bounce')
    else if (result.event === 'miss') {
      streak = 0
      sfx('hurt')
      buzz(60)
      fx.shake(0.6)
      shell.say(`${run.lives} lives left.`)
    } else if (result.event === 'clear') {
      sfx('fanfare')
      fx.float(W / 2, H / 2, `Level ${run.cleared} clear!`, '#ffe08a', 28)
      hint = `Level ${run.cleared} cleared. Tap to launch the next ball.`
      shell.say(`Level ${run.cleared} cleared. Score ${run.score}.`)
    }
    persist()
    if (run.over) shell.showMenu()
  }, draw)
  hud()
  shell.start()
  return shell
}
