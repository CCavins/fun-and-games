import { icon } from '../icons.ts'
import { buzz, comboNote, sfx } from '../game/audio.ts'
import { Fx } from '../fx.ts'
import { mountShell, sharpCanvas } from '../shell.ts'
import { H, W, moveBasket, startRun, step } from './game.ts'
import { loadCatch, saveCatch } from './storage.ts'
import './play.css'

export function mountCatch(root: HTMLElement) {
  const loaded = loadCatch()
  let run = loaded.saved ?? startRun()
  let record = loaded.best
  let previousBest = loaded.best
  let streak = 0
  let holding = 0

  const shell = mountShell(root, {
    id: 'catch',
    name: 'Star Catch',
    countdown: true,
    body: `
      <div class="catch-stats">
        <span class="hearts"></span>
        <strong data-score></strong>
        <span>${icon('trophy')} <b data-best></b></span>
      </div>
      <canvas aria-label="Night sky. Drag to catch the falling stars."></canvas>
      <p class="hint">Drag the basket and catch the stars.</p>`,
    isOver: () => run.over,
    score: () => run.score,
    previousBest: () => previousBest,
    summary: () => `${run.score.toLocaleString()} points · Best ${record.toLocaleString()}`,
    save: persist,
    onPause: () => { holding = 0 },
    restart() {
      previousBest = record
      run = startRun()
      streak = 0
      fx.clear()
      persist()
    },
    onKey(event) {
      const dir = event.key === 'ArrowLeft' || event.key === 'a' ? -1 : event.key === 'ArrowRight' || event.key === 'd' ? 1 : 0
      if (!dir) return
      event.preventDefault()
      holding = dir
    },
  })
  const fx = new Fx(shell.reduce)
  const canvas = shell.get<HTMLCanvasElement>('canvas')
  const ctx = sharpCanvas(canvas, W, H)
  const sky = ctx.createLinearGradient(0, 0, 0, H)
  sky.addColorStop(0, '#17204f')
  sky.addColorStop(1, '#3b2d6e')

  function hud() {
    shell.get('[data-score]').textContent = run.score.toLocaleString()
    shell.get('[data-best]').textContent = record.toLocaleString()
    shell.hearts(run.lives)
  }

  function persist() {
    record = saveCatch(run).best
    hud()
  }

  function star(x: number, y: number, radius: number, color: string, spin: number) {
    ctx.save()
    ctx.translate(x, y)
    ctx.rotate(spin)
    ctx.beginPath()
    for (let i = 0; i < 10; i++) {
      const r = i % 2 ? radius * 0.48 : radius
      const angle = (i / 10) * Math.PI * 2 - Math.PI / 2
      ctx.lineTo(Math.cos(angle) * r, Math.sin(angle) * r)
    }
    ctx.closePath()
    ctx.lineJoin = 'round'
    ctx.lineWidth = 4
    ctx.strokeStyle = color
    ctx.stroke()
    ctx.fillStyle = color
    ctx.fill()
    ctx.restore()
  }

  function draw() {
    fx.begin(ctx)
    ctx.fillStyle = sky
    ctx.fillRect(-20, -20, W + 40, H + 40)
    ctx.fillStyle = '#ffffff33'
    for (let i = 0; i < 26; i++) ctx.fillRect((i * 53) % W, (i * 97) % (H - 80), 2, 2)
    for (const drop of run.drops) {
      star(drop.x, drop.y, drop.gold ? 14 : 10, drop.gold ? '#ffcf4a' : '#fff4c8', shell.reduce ? 0 : drop.y / 60)
    }
    ctx.fillStyle = '#a9713a'
    ctx.beginPath()
    ctx.roundRect(run.basket - 32, H - 34, 64, 24, [4, 4, 14, 14])
    ctx.fill()
    ctx.fillStyle = '#f0c27a'
    ctx.beginPath()
    ctx.roundRect(run.basket - 38, H - 42, 76, 14, 7)
    ctx.fill()
    fx.end(ctx)
  }

  function aim(event: PointerEvent) {
    if (!shell.playing()) return
    const box = canvas.getBoundingClientRect()
    run = moveBasket(run, ((event.clientX - box.left) / box.width) * W)
  }
  canvas.onpointerdown = event => {
    if (!event.isPrimary) return
    canvas.setPointerCapture(event.pointerId)
    aim(event)
  }
  canvas.onpointermove = event => {
    if (canvas.hasPointerCapture(event.pointerId)) aim(event)
  }
  shell.listen('keyup', event => {
    if (['ArrowLeft', 'ArrowRight', 'a', 'd'].includes(event.key)) holding = 0
  })

  shell.loop(dt => {
    if (holding) run = moveBasket(run, run.basket + holding * 420 * dt)
    const move = fx.step(dt)
    if (!move) return
    const before = run
    const result = step(run, move)
    run = result.run
    const gained = run.score - before.score
    if (gained) {
      comboNote(streak++)
      fx.burst(run.basket, H - 44, gained >= 25 ? ['#ffcf4a', '#fff'] : '#fff4c8', { count: gained >= 25 ? 20 : 9 })
      fx.float(run.basket, H - 62, `+${gained}`, gained >= 25 ? '#ffcf4a' : '#fff')
    }
    if (run.lives < before.lives) {
      streak = 0
      sfx('hurt')
      buzz(50)
      fx.shake(0.45)
    }
    if (result.event !== 'none') {
      persist()
      shell.say(result.event === 'catch' ? `Caught. Score ${run.score}.` : `${run.lives} lives left.`)
      if (run.over) shell.showMenu()
    }
  }, draw)
  hud()
  shell.start()
  return shell
}
