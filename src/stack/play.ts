import { icon } from '../icons.ts'
import { isMuted, setMuted, sfx } from '../game/audio.ts'
import { loadMuted, saveMuted } from '../storage.ts'
import { BLOCK_H, H, W, drop, height, startRun, stepMove } from './game.ts'
import { loadStack, saveStack } from './storage.ts'
import './play.css'

const TONES = ['#f4e4b3', '#f0d48a', '#e7c56e', '#f7edd0', '#ead7a0', '#dcc27a']

export function mountStack(root: HTMLElement) {
  const loaded = loadStack()
  let run = loaded.saved ?? startRun()
  let record = loaded.best
  let previousBest = loaded.best
  let frame = 0
  let last = performance.now()
  let ending = 0
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches
  setMuted(loadMuted())

  root.innerHTML = `
    <main class="stack" aria-label="Moon Stack">
      <header>
        <a class="round" href="#/" aria-label="Save and return to games">${icon('back')}</a>
        <strong>Moon Stack</strong>
        <button class="round" data-pause aria-label="Pause">${icon('pause')}</button>
      </header>
      <div class="stack-stats">
        <span>${icon('trophy')} <b data-best></b></span>
        <strong data-score></strong>
        <span class="stack-meta"><b data-height></b><small data-combo></small></span>
      </div>
      <canvas width="${W}" height="${H}" aria-label="Moon tower. Tap or press Space to drop the moving block."></canvas>
      <p class="hint">Tap when the block lines up. A perfect drop can grow the tower again.</p>
      <div class="sr-only" role="status"></div>
      <dialog class="stack-menu game-menu" aria-labelledby="stack-title">
        <h2 id="stack-title"></h2>
        <p></p>
        <button class="launch-btn" data-resume>Resume</button>
        <button class="launch-btn" data-again>Start over</button>
        <button data-audio></button>
        <a href="#/games/stack" data-help>How to play</a>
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
    get('[data-height]').textContent = `Height ${height(run)}`
    get('[data-combo]').textContent = run.combo ? `Combo ${run.combo}` : 'No combo'
  }

  function slabY(index: number, lift: number): number {
    return H - 28 - (index + 1) * BLOCK_H + lift
  }

  function draw() {
    const sky = ctx.createLinearGradient(0, 0, 0, H)
    sky.addColorStop(0, '#1b2458')
    sky.addColorStop(1, '#3d2f6e')
    ctx.fillStyle = sky
    ctx.fillRect(0, 0, W, H)
    ctx.fillStyle = '#ffffff33'
    for (let i = 0; i < 22; i++) ctx.fillRect((i * 53) % W, (i * 37) % 220, 2, 2)

    const lift = Math.max(0, (run.slabs.length + 2) * BLOCK_H - (H - 90))
    for (let i = 0; i < run.slabs.length; i++) {
      const slab = run.slabs[i]
      const y = slabY(i, lift)
      if (y > H || y + BLOCK_H < 0) continue
      ctx.fillStyle = TONES[slab.tone % TONES.length]
      ctx.beginPath()
      ctx.roundRect(slab.x, y, slab.w, BLOCK_H - 3, 8)
      ctx.fill()
      ctx.fillStyle = '#ffffff66'
      ctx.beginPath()
      ctx.roundRect(slab.x + 6, y + 4, Math.max(8, slab.w - 12), 4, 3)
      ctx.fill()
    }

    if (!run.over) {
      const y = slabY(run.slabs.length, lift)
      ctx.fillStyle = '#fff4c8'
      ctx.beginPath()
      ctx.roundRect(run.moverX, y, run.moverW, BLOCK_H - 3, 8)
      ctx.fill()
      ctx.strokeStyle = run.combo > 0 ? '#ffe08a' : '#ffffff55'
      ctx.lineWidth = 2
      ctx.stroke()
    }

    ctx.fillStyle = '#c9b48a'
    ctx.fillRect(0, H - 18, W, 18)
  }

  function persist() {
    record = saveStack(run).best
    hud()
  }

  function tick(now: number) {
    const dt = Math.min(0.032, (now - last) / 1000)
    last = now
    if (!menu.open && !run.over) run = stepMove(run, reduce ? Math.min(dt, 0.02) : dt)
    draw()
    if (!menu.open && !run.over) frame = requestAnimationFrame(tick)
  }

  function place() {
    if (menu.open || run.over) return
    const result = drop(run)
    run = result.run
    if (result.event === 'miss') sfx('deny')
    else if (result.event === 'perfect') sfx('perfect')
    else sfx('drop')
    persist()
    get('[role=status]').textContent = result.event === 'miss'
      ? 'The block missed the tower.'
      : `${result.event === 'perfect' ? 'Perfect drop. ' : ''}+${result.gained}. Height ${height(run)}.`
    draw()
    if (run.over) finishSoon()
  }

  function finishSoon() {
    if (ending) return
    const reveal = (event: Event) => {
      event.preventDefault()
      event.stopPropagation()
      finish()
    }
    const finish = () => {
      window.clearTimeout(ending)
      ending = 0
      window.removeEventListener('click', reveal, true)
      showMenu()
    }
    window.addEventListener('click', reveal, true)
    ending = window.setTimeout(finish, 400)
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
    get('h2').textContent = !over ? 'Paused' : run.score > previousBest ? 'New high score!' : 'Tower toppled'
    get('.stack-menu p').textContent = `${run.score.toLocaleString()} points · Height ${height(run)} · Best ${record.toLocaleString()}`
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
    saveStack(run)
    hud()
    resume()
  }

  canvas.onpointerup = event => {
    if (!event.isPrimary || event.button !== 0) return
    place()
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
      return
    }
    if (menu.open || run.over || event.repeat) return
    if (event.code === 'Space' || event.key === 'Enter') {
      event.preventDefault()
      place()
    }
  }
  function visibility() {
    if (document.hidden) showMenu()
  }
  function leave() {
    if (!run.over) saveStack(run)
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
      window.clearTimeout(ending)
      if (!run.over) saveStack(run)
      document.removeEventListener('keydown', key)
      document.removeEventListener('visibilitychange', visibility)
      window.removeEventListener('pagehide', leave)
      menu.close()
    },
  }
}
