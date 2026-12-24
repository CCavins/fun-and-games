import { Fx } from '../fx.ts'
import { buzz, sfx } from '../game/audio.ts'
import { mountShell } from '../shell.ts'
import { meters, road, startRun, step, type Event } from './game.ts'
import { drawWorld, type View } from './render.ts'
import { loadRidge, saveRidge } from './storage.ts'
import './play.css'

export function mountRidge(root: HTMLElement) {
  const loaded = loadRidge()
  let run = loaded.saved ?? startRun()
  let record = loaded.best
  let previousBest = record
  let savedAt = 0
  let ending = 0
  let jump = false
  const held = new Map<string, number>()
  const shell = mountShell(root, {
    id: 'ridge', name: 'Rumble Ridge', countdown: true,
    body: `
      <div class="ridge-stats">
        <span class="hearts"></span>
        <strong data-score></strong>
        <span data-distance></span>
      </div>
      <div class="ridge-field">
        <canvas aria-label="Monster truck track. Tap to jump."></canvas>
        <div class="tank">Fuel <meter min="0" max="100" low="25" optimum="100" aria-label="Fuel remaining"></meter></div>
        <span class="speed" data-speed></span>
        <p class="tip" data-tip></p>
      </div>
      <div class="ridge-pad" role="group" aria-label="Truck controls">
        <button data-tilt="-1"><span aria-hidden="true">↶</span> Backflip</button>
        <button data-jump>Jump</button>
        <button data-tilt="1"><span aria-hidden="true">↷</span> Frontflip</button>
      </div>`,
    isOver: () => run.over,
    score: () => run.score,
    previousBest: () => previousBest,
    overTitle: () => run.lives ? 'Out of fuel!' : 'Wrecked!',
    summary: () => `${run.score.toLocaleString()} points · ${meters(run)} m · ${run.flips} flips · ${run.smashed} smashed · Best ${record.toLocaleString()}`,
    save: persist,
    onPause() {
      window.clearTimeout(ending)
      held.clear()
      jump = false
      light()
    },
    restart() {
      previousBest = record
      run = startRun()
      fx.clear()
      persist()
    },
    onKey(event) {
      const key = event.key.toLowerCase()
      if (key === 'arrowleft' || key === 'a') held.set(event.code, -1)
      else if (key === 'arrowright' || key === 'd') held.set(event.code, 1)
      else if (key === ' ' || key === 'arrowup' || key === 'w') {
        if (!event.repeat) jump = true
      } else return
      light()
      event.preventDefault()
    },
  })
  const fx = new Fx(shell.reduce)
  const canvas = shell.get<HTMLCanvasElement>('canvas')
  const ctx = canvas.getContext('2d')!
  const buttons = [...shell.main.querySelectorAll<HTMLButtonElement>('[data-tilt]')]
  const tank = shell.get<HTMLMeterElement>('meter')
  const tip = shell.get('[data-tip]')
  const holding = (dir: number) => [...held.values()].includes(dir)
  function light() {
    for (const button of buttons) button.classList.toggle('held', holding(Number(button.dataset.tilt)))
  }
  shell.listen('keyup', event => { held.delete(event.code); light() })
  for (const button of buttons) {
    button.onpointerdown = event => {
      if (!shell.playing()) return
      button.setPointerCapture(event.pointerId)
      held.set(String(event.pointerId), Number(button.dataset.tilt))
      light()
    }
    button.onlostpointercapture = button.onpointercancel = button.onpointerup = event => {
      held.delete(String(event.pointerId))
      light()
    }
    button.oncontextmenu = event => event.preventDefault()
  }
  const leap = () => { if (shell.playing()) jump = true }
  canvas.onpointerdown = leap
  shell.get('[data-jump]').onpointerdown = leap
  shell.get('[data-jump]').onclick = event => { if (!event.detail) leap() }

  function hud() {
    const text = (element: HTMLElement, value: string) => {
      if (element.textContent !== value) element.textContent = value
    }
    shell.hearts(run.lives)
    text(shell.get('[data-score]'), run.score.toLocaleString())
    text(shell.get('[data-distance]'), `${meters(run)} m`)
    text(shell.get('[data-speed]'), `${Math.round(run.speed * 0.36)} km/h`)
    tank.value = Math.ceil(run.fuel)
    const message = run.over ? (run.lives ? 'Out of fuel!' : 'Wrecked!')
      : run.safe ? 'Ouch! −1 heart' : run.boost ? 'Nitro!' : run.fuel < 20 ? 'Low fuel!'
      : run.x < 430 ? 'Auto-drive · Tap to jump'
      : run.x < 790 ? 'Hold a flip in the air'
      : run.x < 1030 ? 'Jump over mines!' : ''
    if (tip.textContent !== message) {
      text(tip, message)
      shell.say(message)
    }
    tip.hidden = !message
  }

  function persist() {
    record = saveRidge(run)
    hud()
  }

  function react(event: Event) {
    if (event.type === 'jump' || event.type === 'launch') {
      sfx(event.type === 'jump' ? 'hop' : 'power')
    } else if (event.type === 'pickup') {
      const { x, kind, height } = event.prop
      const y = -road(x) - height
      const smash = kind === 'car' || kind === 'crate'
      sfx(smash ? 'brick' : kind === 'fuel' ? 'power' : 'coin')
      if (smash) {
        fx.shake(0.32)
        buzz(18)
      }
      fx.burst(x, y - 10, smash ? ['#ffab50', '#ad4736', '#453052'] : ['#ffe779', '#fff'], { count: smash ? 20 : 6 })
      if (kind !== 'star') fx.float(x + 24, y - 63, kind === 'fuel' ? '+Fuel' : `Smash! +${event.points}`, '#ffed98')
    } else if (event.type === 'land') {
      sfx(event.flips ? 'perfect' : 'land')
      fx.burst(run.x, -run.y + 10, '#ffb861', { speed: 86, life: 0.3 })
      if (event.points) fx.float(run.x + 18, -run.y - 62, `${event.flips ? 'Flip!' : 'Smooth!'} +${event.points}`, '#fff')
    } else if (event.type === 'crash') {
      buzz(80)
      sfx('boom')
      fx.shake(0.8)
      fx.burst(run.x, -run.y, ['#ff592a', '#ffd579', '#fff'], { count: 30, speed: 220 })
    } else {
      sfx('leak')
      persist()
      ending = window.setTimeout(shell.showMenu, 850)
    }
  }

  let view: View = { width: 420, height: 400, camera: 0, base: 300 }
  function draw() {
    const scale = canvas.width / view.width
    ctx.setTransform(scale, 0, 0, scale, 0, 0)
    view.camera = run.x - view.width * 0.28
    fx.begin(ctx)
    drawWorld(ctx, run, view, shell.reduce)
    fx.end(ctx)
  }
  function resize() {
    const box = canvas.getBoundingClientRect()
    if (!box.width || !box.height) return
    const ratio = Math.min(2, window.devicePixelRatio || 1)
    canvas.width = box.width * ratio
    canvas.height = box.height * ratio
    const scale = Math.min(canvas.width / 420, canvas.height / 370)
    const height = canvas.height / scale
    view = { width: canvas.width / scale, height, base: height * 0.76, camera: 0 }
    draw()
  }
  const observer = new ResizeObserver(resize)
  observer.observe(canvas)
  shell.onDestroy(() => { observer.disconnect(); window.clearTimeout(ending) })
  shell.loop((dt, now) => {
    const move = fx.step(dt)
    if (!move) return
    const tilt = Number(holding(1)) - Number(holding(-1))
    step(run, { jump, tilt }, move).forEach(react)
    jump = false
    hud()
    if (!run.over && now - savedAt > 800) {
      savedAt = now
      saveRidge(run)
    }
  }, draw)
  resize()
  hud()
  shell.start()
  return shell
}
