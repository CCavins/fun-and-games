import { icon } from '../icons.ts'
import { isMuted, setMuted, sfx } from '../game/audio.ts'
import { loadMuted, saveMuted } from '../storage.ts'
import { BALL, H, W, launch, movePaddle, paddleWidth, startRun, step } from './game.ts'
import { loadBounce, saveBounce } from './storage.ts'
import './play.css'

const COLORS = ['#ff6d6d', '#ffb14a', '#ffe066', '#7ddea2', '#6ec8ff', '#b28cff', '#ff8ec8']

export function mountBounce(root: HTMLElement) {
  const loaded = loadBounce()
  let run = loaded.saved ?? startRun()
  let record = loaded.best
  let previousBest = loaded.best
  let frame = 0
  let last = performance.now()
  let holding = 0
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches
  setMuted(loadMuted())

  root.innerHTML = `
    <main class="bounce" aria-label="Brick Bounce">
      <header>
        <a class="round" href="#/" aria-label="Save and return to games">${icon('back')}</a>
        <strong>Brick Bounce</strong>
        <button class="round" data-pause aria-label="Pause">${icon('pause')}</button>
      </header>
      <div class="bounce-stats">
        <span class="hearts"></span>
        <strong data-score></strong>
        <span>Level <b data-level></b></span>
      </div>
      <canvas width="${W}" height="${H}" aria-label="Brick field. Drag to move the paddle. Tap to launch."></canvas>
      <p class="hint"></p>
      <div class="sr-only" role="status"></div>
      <dialog class="bounce-menu game-menu" aria-labelledby="bounce-title">
        <h2 id="bounce-title"></h2>
        <p></p>
        <button class="launch-btn" data-resume>Resume</button>
        <button class="launch-btn" data-again>Start over</button>
        <button data-audio></button>
        <a href="#/games/bounce" data-help>How to play</a>
        <a href="#/">Back to games</a>
      </dialog>
    </main>`

  const get = (selector: string) => root.querySelector<HTMLElement>(selector)!
  const canvas = root.querySelector('canvas')!
  const ctx = canvas.getContext('2d')!
  const menu = root.querySelector('dialog')!
  const dpr = Math.min(2, window.devicePixelRatio || 1)
  canvas.width = W * dpr
  canvas.height = H * dpr
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)

  function hud() {
    get('[data-score]').textContent = run.score.toLocaleString()
    get('[data-level]').textContent = String(run.level)
    get('.hearts').innerHTML = [1, 2, 3].map(i => `<span class="${i > run.lives ? 'lost' : ''}">${icon('heart')}</span>`).join('')
    get('.hearts').ariaLabel = `${run.lives} lives left`
    get('.hint').textContent = run.stuck ? 'Drag to aim, then tap to launch' : 'Keep the ball in play'
  }

  function roundRect(x: number, y: number, w: number, h: number, r: number) {
    ctx.beginPath()
    ctx.roundRect(x, y, w, h, r)
  }

  function draw() {
    const sky = ctx.createLinearGradient(0, 0, 0, H)
    sky.addColorStop(0, '#1d2a6b')
    sky.addColorStop(1, '#5b3d8f')
    ctx.fillStyle = sky
    ctx.fillRect(0, 0, W, H)
    ctx.fillStyle = '#ffffff22'
    for (let i = 0; i < 18; i++) ctx.fillRect((i * 47) % W, (i * 73) % 180, 2, 2)

    for (const brick of run.bricks) {
      if (brick.hp <= 0) continue
      const color = COLORS[(brick.row + run.level) % COLORS.length]
      ctx.fillStyle = color
      roundRect(brick.x, brick.y, brick.w, brick.h, 6)
      ctx.fill()
      ctx.fillStyle = '#ffffff55'
      roundRect(brick.x + 4, brick.y + 3, brick.w - 8, 4, 3)
      ctx.fill()
      if (brick.hp < brick.max) {
        ctx.strokeStyle = '#3a2458'
        ctx.lineWidth = 2
        ctx.beginPath()
        ctx.moveTo(brick.x + 12, brick.y + 4)
        ctx.lineTo(brick.x + 22, brick.y + 14)
        ctx.stroke()
      }
    }

    const half = paddleWidth(run.level) / 2
    ctx.fillStyle = '#ffe08a'
    roundRect(run.paddle - half, H - 36, half * 2, 14, 8)
    ctx.fill()
    ctx.fillStyle = '#fff6cc'
    roundRect(run.paddle - half + 8, H - 33, half * 2 - 16, 4, 3)
    ctx.fill()

    if (run.stuck) {
      ctx.strokeStyle = '#ffffff88'
      ctx.setLineDash([4, 6])
      ctx.beginPath()
      ctx.moveTo(run.ball.x, run.ball.y - BALL)
      ctx.lineTo(run.ball.x + (run.level % 2 ? 28 : -28), run.ball.y - 70)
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
  }

  function persist() {
    record = saveBounce(run).best
    hud()
  }

  function tick(now: number) {
    const dt = Math.min(0.032, (now - last) / 1000)
    last = now
    if (!menu.open && !run.over) {
      if (holding) run = movePaddle(run, run.paddle + holding * 280 * dt)
      const result = step(run, reduce ? Math.min(dt, 0.02) : dt)
      if (result.event !== 'none') {
        run = result.run
        if (result.event === 'brick') sfx('brick')
        else if (result.event === 'paddle' || result.event === 'wall') sfx('bounce')
        else if (result.event === 'miss') sfx('deny')
        else if (result.event === 'clear') sfx('perfect')
        persist()
        if (result.event === 'clear') get('.hint').textContent = `Level ${run.cleared} cleared. Tap to launch the next ball.`
        get('[role=status]').textContent = result.event === 'clear'
          ? `Level ${run.cleared} cleared. Score ${run.score}.`
          : result.event === 'miss' ? `${run.lives} lives left.` : ''
        if (run.over) showMenu()
      } else run = result.run
    }
    draw()
    if (!menu.open && !run.over) frame = requestAnimationFrame(tick)
  }

  function aim(event: PointerEvent) {
    const box = canvas.getBoundingClientRect()
    const x = ((event.clientX - box.left) / box.width) * W
    run = movePaddle(run, x)
  }

  function soundLabel() {
    get('[data-audio]').textContent = isMuted() ? 'Sound off' : 'Sound on'
  }

  function showMenu() {
    if (menu.open) return
    cancelAnimationFrame(frame)
    persist()
    draw()
    const over = run.over
    get('h2').textContent = !over ? 'Paused' : run.score > previousBest ? 'New high score!' : 'Nice try!'
    get('.bounce-menu p').textContent = `${run.score.toLocaleString()} points · Level ${run.level} · Best ${record.toLocaleString()}`
    get('[data-resume]').hidden = over
    get('[data-again]').textContent = over ? 'Play again' : 'Start over'
    get('[data-again]').classList.toggle('secondary', !over)
    soundLabel()
    menu.showModal()
  }

  function resume() {
    menu.close()
    last = performance.now()
    frame = requestAnimationFrame(tick)
  }

  function restart() {
    previousBest = record
    run = startRun()
    saveBounce(run)
    hud()
    resume()
  }

  let downX = 0
  canvas.onpointerdown = event => {
    if (!event.isPrimary || menu.open || run.over) return
    canvas.setPointerCapture(event.pointerId)
    downX = event.clientX
    aim(event)
  }
  canvas.onpointermove = event => {
    if (canvas.hasPointerCapture(event.pointerId)) aim(event)
  }
  canvas.onpointerup = event => {
    if (!run.stuck || run.over || menu.open) return
    if (Math.abs(event.clientX - downX) > 14) return
    run = launch(run)
    sfx('hop')
    persist()
  }
  get('[data-pause]').onclick = showMenu
  get('[data-resume]').onclick = resume
  get('[data-again]').onclick = restart
  get('[data-audio]').onclick = () => {
    setMuted(!isMuted())
    saveMuted(isMuted())
    soundLabel()
    sfx('land')
  }
  menu.oncancel = event => {
    event.preventDefault()
    if (!run.over) resume()
  }
  function key(event: KeyboardEvent) {
    if (menu.open || run.over) return
    if (event.key === 'ArrowLeft' || event.key === 'a') {
      event.preventDefault()
      holding = -1
    } else if (event.key === 'ArrowRight' || event.key === 'd') {
      event.preventDefault()
      holding = 1
    } else if ((event.code === 'Space' || event.key === 'Enter') && !event.repeat) {
      event.preventDefault()
      if (run.stuck) {
        run = launch(run)
        sfx('hop')
        persist()
      }
    } else if (event.key === 'Escape') {
      event.preventDefault()
      showMenu()
    }
  }
  function keyup(event: KeyboardEvent) {
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight' || event.key === 'a' || event.key === 'd') holding = 0
  }
  function visibility() {
    if (document.hidden) showMenu()
  }
  function leave() {
    if (!run.over) saveBounce(run)
  }
  document.addEventListener('keydown', key)
  document.addEventListener('keyup', keyup)
  document.addEventListener('visibilitychange', visibility)
  window.addEventListener('pagehide', leave)
  hud()
  draw()
  frame = requestAnimationFrame(tick)
  return {
    destroy() {
      cancelAnimationFrame(frame)
      if (!run.over) saveBounce(run)
      document.removeEventListener('keydown', key)
      document.removeEventListener('keyup', keyup)
      document.removeEventListener('visibilitychange', visibility)
      window.removeEventListener('pagehide', leave)
      menu.close()
    },
  }
}
