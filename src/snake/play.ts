import { icon } from '../icons.ts'
import { isMuted, setMuted, sfx } from '../game/audio.ts'
import { loadMuted, saveMuted } from '../storage.ts'
import { COLS, ROWS, pace, startRun, step, turn, type Dir } from './game.ts'
import { loadSnake, saveSnake } from './storage.ts'
import './play.css'

const W = 330
const H = 480

export function mountSnake(root: HTMLElement) {
  const loaded = loadSnake()
  let run = loaded.saved ?? startRun()
  let record = loaded.best
  let previousBest = loaded.best
  let frame = 0
  let last = performance.now()
  let wait = 0
  let startX = 0
  let startY = 0
  let tracking = false
  setMuted(loadMuted())

  root.innerHTML = `
    <main class="snake" aria-label="Garden Snake">
      <header>
        <a class="round" href="#/" aria-label="Save and return to games">${icon('back')}</a>
        <strong>Garden Snake</strong>
        <button class="round" data-pause aria-label="Pause">${icon('pause')}</button>
      </header>
      <div class="snake-stats">
        <span>${icon('trophy')} <b data-best></b></span>
        <strong data-score></strong>
        <span>Length <b data-length></b></span>
      </div>
      <canvas width="${W}" height="${H}" aria-label="Garden. Swipe or use the arrows to steer."></canvas>
      <div class="pad" aria-label="Steer">
        <span></span>
        <button data-dir="up" aria-label="Up">▲</button>
        <span></span>
        <button data-dir="left" aria-label="Left">◀</button>
        <button data-dir="down" aria-label="Down">▼</button>
        <button data-dir="right" aria-label="Right">▶</button>
      </div>
      <p class="hint"></p>
      <div class="sr-only" role="status"></div>
      <dialog class="snake-menu game-menu" aria-labelledby="snake-title">
        <h2 id="snake-title"></h2>
        <p></p>
        <button class="launch-btn" data-resume>Resume</button>
        <button class="launch-btn" data-again>Start over</button>
        <button data-audio></button>
        <a href="#/games/snake" data-help>How to play</a>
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
  const cell = W / COLS

  function hud() {
    get('[data-score]').textContent = run.score.toLocaleString()
    get('[data-best]').textContent = record.toLocaleString()
    get('[data-length]').textContent = String(run.snake.length)
    const waiting = !run.live && !run.over
    get('.hint').textContent = run.live ? 'Eat the berries. Avoid the wall and your tail.'
      : waiting && (run.eaten > 0 || run.snake[0].x !== 5 || run.snake[0].y !== 8) ? 'Swipe or tap an arrow to continue.'
      : 'Swipe or tap an arrow to start.'
  }

  function draw() {
    ctx.fillStyle = '#d7f0c4'
    ctx.fillRect(0, 0, W, H)
    for (let y = 0; y < ROWS; y++) {
      for (let x = 0; x < COLS; x++) {
        ctx.fillStyle = (x + y) % 2 ? '#c5e6ae' : '#d7f0c4'
        ctx.fillRect(x * cell, y * cell, cell, cell)
      }
    }
    const foodX = run.food.x * cell + cell / 2
    const foodY = run.food.y * cell + cell / 2
    ctx.fillStyle = '#e23d4a'
    ctx.beginPath()
    ctx.arc(foodX, foodY, cell * 0.28, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = '#3f8f46'
    ctx.fillRect(foodX - 2, foodY - cell * 0.38, 4, 8)

    run.snake.forEach((part, index) => {
      const x = part.x * cell + 3
      const y = part.y * cell + 3
      const size = cell - 6
      ctx.fillStyle = index === 0 ? '#2f7a45' : '#49a35c'
      ctx.beginPath()
      ctx.roundRect(x, y, size, size, 8)
      ctx.fill()
      if (index === 0) {
        ctx.fillStyle = '#16351f'
        const eye = run.dir === 'left' || run.dir === 'right' ? 0 : 1
        ctx.beginPath()
        ctx.arc(x + size * (eye ? 0.32 : run.dir === 'right' ? 0.68 : 0.32), y + size * 0.34, 2.2, 0, Math.PI * 2)
        ctx.arc(x + size * (eye ? 0.68 : run.dir === 'right' ? 0.68 : 0.32), y + size * (eye ? 0.34 : 0.66), 2.2, 0, Math.PI * 2)
        ctx.fill()
      }
    })
  }

  function persist() {
    record = saveSnake(run).best
    hud()
  }

  function tick(now: number) {
    const dt = now - last
    last = now
    if (!menu.open && !run.over && run.live) {
      wait += dt
      const gap = pace(run)
      while (wait >= gap && !run.over) {
        wait -= gap
        const result = step(run)
        run = result.run
        if (result.event === 'eat') sfx('eat')
        else if (result.event === 'crash') sfx('deny')
        if (result.event === 'eat' || result.event === 'crash') persist()
        else hud()
        if (result.event === 'crash') {
          get('[role=status]').textContent = `Run over. Length ${run.snake.length}.`
          showMenu()
        } else if (result.event === 'eat') {
          get('[role=status]').textContent = `Berry eaten. Length ${run.snake.length}.`
        }
      }
    }
    draw()
    if (!menu.open && !run.over) frame = requestAnimationFrame(tick)
  }

  function steer(dir: Dir) {
    if (menu.open || run.over) return
    const before = run.live
    run = turn(run, dir)
    if (!before && run.live) {
      wait = 0
      last = performance.now()
      sfx('slide')
    }
    hud()
  }

  function soundLabel() {
    get('[data-audio]').textContent = isMuted() ? 'Sound off' : 'Sound on'
  }

  function showMenu() {
    if (menu.open) return
    cancelAnimationFrame(frame)
    run = { ...run, live: false }
    persist()
    draw()
    const over = run.over
    get('h2').textContent = !over ? 'Paused' : run.score > previousBest ? 'New high score!' : 'Nice try!'
    get('.snake-menu p').textContent = `${run.score.toLocaleString()} points · Length ${run.snake.length} · Best ${record.toLocaleString()}`
    get('[data-resume]').hidden = over
    get('[data-again]').textContent = over ? 'Play again' : 'Start over'
    get('[data-again]').classList.toggle('secondary', !over)
    soundLabel()
    menu.showModal()
  }

  function resume() {
    if (run.over) return
    menu.close()
    last = performance.now()
    wait = 0
    frame = requestAnimationFrame(tick)
    hud()
  }

  function restart() {
    previousBest = record
    run = startRun()
    saveSnake(run)
    get('[role=status]').textContent = ''
    hud()
    resume()
  }

  canvas.onpointerdown = event => {
    if (!event.isPrimary || event.button !== 0 || menu.open) return
    tracking = true
    startX = event.clientX
    startY = event.clientY
    canvas.setPointerCapture(event.pointerId)
  }
  canvas.onpointerup = event => {
    if (!tracking) return
    tracking = false
    const dx = event.clientX - startX
    const dy = event.clientY - startY
    if (Math.hypot(dx, dy) < 18) return
    steer(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up'))
  }
  root.querySelector('.pad')!.addEventListener('click', event => {
    const button = (event.target as HTMLElement).closest<HTMLButtonElement>('[data-dir]')
    if (button) steer(button.dataset.dir as Dir)
  })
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
    if (event.key === 'Escape') {
      event.preventDefault()
      if (!menu.open) showMenu()
      return
    }
    if (menu.open || run.over) return
    const dir = ({ ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right', w: 'up', s: 'down', a: 'left', d: 'right' } as Record<string, Dir>)[event.key]
    if (!dir) return
    event.preventDefault()
    steer(dir)
  }
  function visibility() {
    if (document.hidden) showMenu()
  }
  function leave() {
    if (!run.over) saveSnake({ ...run, live: false })
  }
  document.addEventListener('keydown', key)
  document.addEventListener('visibilitychange', visibility)
  window.addEventListener('pagehide', leave)
  hud()
  draw()
  frame = requestAnimationFrame(tick)
  return {
    destroy() {
      cancelAnimationFrame(frame)
      if (!run.over) saveSnake({ ...run, live: false })
      document.removeEventListener('keydown', key)
      document.removeEventListener('visibilitychange', visibility)
      window.removeEventListener('pagehide', leave)
      menu.close()
    },
  }
}
