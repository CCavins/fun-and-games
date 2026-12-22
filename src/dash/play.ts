import { icon } from '../icons.ts'
import { isMuted, setMuted, sfx } from '../game/audio.ts'
import { loadMuted, saveMuted } from '../storage.ts'
import { startRun, steer, step } from './game.ts'
import { loadDash, saveDash } from './storage.ts'
import './play.css'

const W = 360
const H = 520

export function mountDash(root: HTMLElement) {
  const loaded = loadDash()
  let run = loaded.saved ?? startRun()
  let record = loaded.best
  let previousBest = loaded.best
  let frame = 0
  let last = performance.now()
  let savedAt = 0
  setMuted(loadMuted())

  root.innerHTML = `
    <main class="dash" aria-label="Lane Dash">
      <header>
        <a class="round" href="#/" aria-label="Save and return to games">${icon('back')}</a>
        <strong>Lane Dash</strong>
        <button class="round" data-pause aria-label="Pause">${icon('pause')}</button>
      </header>
      <div class="dash-stats">
        <span class="hearts"></span>
        <strong data-score></strong>
        <span>${icon('trophy')} <b data-best></b></span>
      </div>
      <canvas width="${W}" height="${H}" aria-label="Three lanes. Tap a side or use the arrows to dodge."></canvas>
      <p class="hint">Tap left or right to change lanes.</p>
      <div class="sr-only" role="status"></div>
      <dialog class="dash-menu game-menu" aria-labelledby="dash-title">
        <h2 id="dash-title"></h2>
        <p></p>
        <button class="launch-btn" data-resume>Resume</button>
        <button class="launch-btn" data-again>Start over</button>
        <button data-audio></button>
        <a href="#/games/dash" data-help>How to play</a>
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
  }

  function draw() {
    ctx.fillStyle = '#243018'
    ctx.fillRect(0, 0, W, H)
    for (let lane = 0; lane < 3; lane++) {
      ctx.fillStyle = lane === 1 ? '#314422' : '#2b3c1d'
      ctx.fillRect(lane * 120, 0, 120, H)
      ctx.fillStyle = '#d7e7b0'
      ctx.fillRect(lane * 120 + 58, 0, 4, H)
    }
    for (const rock of run.rocks) {
      ctx.fillStyle = '#c9844f'
      ctx.beginPath()
      ctx.roundRect(rock.lane * 120 + 28, rock.y, 64, 36, 10)
      ctx.fill()
    }
    ctx.fillStyle = '#ffe08a'
    ctx.beginPath()
    ctx.roundRect(run.lane * 120 + 36, 448, 48, 48, 14)
    ctx.fill()
  }

  function persist() {
    record = saveDash(run).best
    hud()
  }

  function tick(now: number) {
    const dt = Math.min(0.032, (now - last) / 1000)
    last = now
    if (!menu.open && !run.over) {
      const result = step(run, dt)
      run = result.run
      if (result.event === 'hit') {
        sfx('deny')
        persist()
        get('[role=status]').textContent = `${run.lives} lives left.`
        if (run.over) showMenu()
      } else {
        hud()
        if (now - savedAt > 800) {
          saveDash(run)
          savedAt = now
        }
      }
    }
    draw()
    if (!menu.open && !run.over) frame = requestAnimationFrame(tick)
  }

  function turn(dir: -1 | 1) {
    if (menu.open || run.over) return
    run = steer(run, dir)
    sfx('slide')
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
    get('.dash-menu p').textContent = `${run.score.toLocaleString()} points · Best ${record.toLocaleString()}`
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
    saveDash(run)
    hud()
    resume()
  }

  canvas.onpointerup = event => {
    if (!event.isPrimary || menu.open || run.over) return
    const box = canvas.getBoundingClientRect()
    turn(event.clientX < box.left + box.width / 2 ? -1 : 1)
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
    } else if (event.key === 'ArrowLeft' || event.key === 'a') {
      event.preventDefault()
      turn(-1)
    } else if (event.key === 'ArrowRight' || event.key === 'd') {
      event.preventDefault()
      turn(1)
    }
  }
  function visibility() { if (document.hidden) showMenu() }
  function leave() { if (!run.over) saveDash(run) }
  document.addEventListener('keydown', key)
  document.addEventListener('visibilitychange', visibility)
  window.addEventListener('pagehide', leave)
  hud()
  draw()
  frame = requestAnimationFrame(tick)
  return {
    destroy() {
      cancelAnimationFrame(frame)
      if (!run.over) saveDash(run)
      document.removeEventListener('keydown', key)
      document.removeEventListener('visibilitychange', visibility)
      window.removeEventListener('pagehide', leave)
      menu.close()
    },
  }
}
