import { icon } from '../icons.ts'
import { isMuted, setMuted, sfx } from '../game/audio.ts'
import { loadMuted, saveMuted } from '../storage.ts'
import { H, W, moveBasket, startRun, step } from './game.ts'
import { loadCatch, saveCatch } from './storage.ts'
import './play.css'

export function mountCatch(root: HTMLElement) {
  const loaded = loadCatch()
  let run = loaded.saved ?? startRun()
  let record = loaded.best
  let previousBest = loaded.best
  let frame = 0
  let last = performance.now()
  setMuted(loadMuted())

  root.innerHTML = `
    <main class="catch" aria-label="Star Catch">
      <header>
        <a class="round" href="#/" aria-label="Save and return to games">${icon('back')}</a>
        <strong>Star Catch</strong>
        <button class="round" data-pause aria-label="Pause">${icon('pause')}</button>
      </header>
      <div class="catch-stats">
        <span class="hearts"></span>
        <strong data-score></strong>
        <span>${icon('trophy')} <b data-best></b></span>
      </div>
      <canvas width="${W}" height="${H}" aria-label="Night sky. Drag to catch the falling stars."></canvas>
      <p class="hint">Drag the basket and catch the stars.</p>
      <div class="sr-only" role="status"></div>
      <dialog class="catch-menu game-menu" aria-labelledby="catch-title">
        <h2 id="catch-title"></h2>
        <p></p>
        <button class="launch-btn" data-resume>Resume</button>
        <button class="launch-btn" data-again>Start over</button>
        <button data-audio></button>
        <a href="#/games/catch" data-help>How to play</a>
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
    get('[data-best]').textContent = record.toLocaleString()
    get('.hearts').innerHTML = [1, 2, 3].map(i => `<span class="${i > run.lives ? 'lost' : ''}">${icon('heart')}</span>`).join('')
    get('.hearts').ariaLabel = `${run.lives} lives left`
  }

  function draw() {
    const sky = ctx.createLinearGradient(0, 0, 0, H)
    sky.addColorStop(0, '#17204f')
    sky.addColorStop(1, '#3b2d6e')
    ctx.fillStyle = sky
    ctx.fillRect(0, 0, W, H)
    for (const drop of run.drops) {
      ctx.fillStyle = drop.gold ? '#ffe08a' : '#fff4c8'
      ctx.beginPath()
      ctx.arc(drop.x, drop.y, drop.gold ? 11 : 8, 0, Math.PI * 2)
      ctx.fill()
    }
    ctx.fillStyle = '#f0c27a'
    ctx.beginPath()
    ctx.roundRect(run.basket - 36, H - 42, 72, 18, 9)
    ctx.fill()
  }

  function persist() {
    record = saveCatch(run).best
    hud()
  }

  function tick(now: number) {
    const dt = Math.min(0.032, (now - last) / 1000)
    last = now
    if (!menu.open && !run.over) {
      const result = step(run, dt)
      run = result.run
      if (result.event === 'catch') sfx('eat')
      else if (result.event === 'miss') sfx('deny')
      if (result.event !== 'none') {
        persist()
        get('[role=status]').textContent = result.event === 'catch' ? `Caught. Score ${run.score}.` : `${run.lives} lives left.`
        if (run.over) showMenu()
      } else hud()
    }
    draw()
    if (!menu.open && !run.over) frame = requestAnimationFrame(tick)
  }

  function aim(event: PointerEvent) {
    const box = canvas.getBoundingClientRect()
    run = moveBasket(run, ((event.clientX - box.left) / box.width) * W)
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
    get('.catch-menu p').textContent = `${run.score.toLocaleString()} points · Best ${record.toLocaleString()}`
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
    frame = requestAnimationFrame(tick)
  }

  function restart() {
    previousBest = record
    run = startRun()
    saveCatch(run)
    hud()
    resume()
  }

  canvas.onpointerdown = event => {
    if (!event.isPrimary || menu.open || run.over) return
    canvas.setPointerCapture(event.pointerId)
    aim(event)
  }
  canvas.onpointermove = event => {
    if (canvas.hasPointerCapture(event.pointerId)) aim(event)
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
    if (event.key === 'Escape') {
      event.preventDefault()
      if (!menu.open) showMenu()
    } else if (!menu.open && !run.over && (event.key === 'ArrowLeft' || event.key === 'a')) {
      event.preventDefault()
      run = moveBasket(run, run.basket - 24)
    } else if (!menu.open && !run.over && (event.key === 'ArrowRight' || event.key === 'd')) {
      event.preventDefault()
      run = moveBasket(run, run.basket + 24)
    }
  }
  function visibility() { if (document.hidden) showMenu() }
  function leave() { if (!run.over) saveCatch(run) }
  document.addEventListener('keydown', key)
  document.addEventListener('visibilitychange', visibility)
  window.addEventListener('pagehide', leave)
  hud()
  draw()
  frame = requestAnimationFrame(tick)
  return {
    destroy() {
      cancelAnimationFrame(frame)
      if (!run.over) saveCatch(run)
      document.removeEventListener('keydown', key)
      document.removeEventListener('visibilitychange', visibility)
      window.removeEventListener('pagehide', leave)
      menu.close()
    },
  }
}
