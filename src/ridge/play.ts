import { Fx } from '../fx.ts'
import { buzz, comboNote, sfx } from '../game/audio.ts'
import { mountShell } from '../shell.ts'
import { loadAtlas, loadImage } from '../sprites.ts'
import { useArt } from './art.ts'
import frames from './atlas.json'
import atlasUrl from './atlas.webp'
import mesasUrl from './mesas.webp'
import scrubUrl from './scrub.webp'
import { meters, road, startRun, step, type Event } from './game.ts'
import { drawWorld, useScenery, type View } from './render.ts'
import { loadRidge, saveRidge } from './storage.ts'
import './play.css'

export async function mountRidge(root: HTMLElement) {
  const [atlas, mesas, scrub] = await Promise.all([loadAtlas(atlasUrl, frames), loadImage(mesasUrl), loadImage(scrubUrl)])
  useArt(atlas)
  useScenery(mesas, scrub)
  const loaded = loadRidge()
  let run = loaded.saved ?? startRun()
  let record = loaded.best
  let previousBest = record
  let savedAt = 0
  let ending = 0
  let jump = false
  let lift = 0
  /** How far the body sinks onto its springs after a landing. */
  let squash = 0
  /** A press only acts where it began: gas held into a ramp never turns into a surprise frontflip. */
  const held = new Map<string, { dir: number; air: boolean }>()
  const shell = mountShell(root, {
    id: 'ridge', name: 'Rumble Ridge', countdown: true,
    body: `
      <div class="hud-row ridge-stats">
        <span class="hearts"></span>
        <strong data-score></strong>
        <span data-distance></span>
      </div>
      <div class="ridge-field">
        <canvas aria-label="Monster truck track. Tap to jump."></canvas>
        <div class="tank">Fuel <span class="gauge" role="meter" aria-label="Fuel remaining" aria-valuemin="0" aria-valuemax="100"><i></i></span></div>
        <span class="speed" data-speed></span>
        <span class="streak" data-streak hidden></span>
        <p class="tip" data-tip></p>
      </div>
      <div class="ridge-pad" role="group" aria-label="Truck controls">
        <button data-tilt="-1" aria-label="Brake. In the air, backflip."><span aria-hidden="true"></span><b></b></button>
        <button data-jump>Jump</button>
        <button data-tilt="1" aria-label="Gas. In the air, frontflip."><span aria-hidden="true"></span><b></b></button>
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
      held.clear()
      fx.clear()
      persist()
    },
    onKey(event) {
      const key = event.key.toLowerCase()
      if (key === 'arrowleft' || key === 'a') press(event.code, -1)
      else if (key === 'arrowright' || key === 'd') press(event.code, 1)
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
  const tank = shell.get('.gauge')
  const tip = shell.get('[data-tip]')
  const holding = (dir: number) => [...held.values()].some(hold => hold.dir === dir && hold.air !== run.grounded)
  const press = (source: string, dir: number) => {
    if (!held.has(source)) held.set(source, { dir, air: !run.grounded })
  }
  let labelled: boolean | null = null
  function light() {
    for (const button of buttons) button.classList.toggle('held', holding(Number(button.dataset.tilt)))
    if (labelled === run.grounded) return
    labelled = run.grounded
    const names = run.grounded ? ['◀', 'Brake', '▶', 'Gas'] : ['↶', 'Backflip', '↷', 'Frontflip']
    buttons.forEach((button, i) => {
      button.children[0]!.textContent = names[i * 2]!
      button.children[1]!.textContent = names[i * 2 + 1]!
    })
    shell.get('.ridge-pad').classList.toggle('air', !run.grounded)
  }
  shell.listen('keyup', event => { held.delete(event.code); light() })
  for (const button of buttons) {
    button.onpointerdown = event => {
      if (!shell.playing()) return
      press(String(event.pointerId), Number(button.dataset.tilt))
      button.setPointerCapture(event.pointerId)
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
    const fuel = Math.ceil(run.fuel)
    if (tank.ariaValueNow !== String(fuel)) {
      tank.ariaValueNow = String(fuel)
      tank.querySelector('i')!.style.scale = `${fuel / 100} 1`
      tank.classList.toggle('low', fuel < 25)
    }
    const streak = shell.get('[data-streak]')
    streak.hidden = run.streak < 2
    text(streak, `Flip streak x${Math.min(5, run.streak)}`)
    const message = run.over ? (run.lives ? 'Out of fuel!' : 'Wrecked!')
      : run.safe ? 'Bad landing! −1 heart' : run.fuel < 20 ? 'Low fuel! Flip off ramps to refill'
      : run.boost ? 'Nitro!'
      : run.flips ? (run.flips < 4 && run.grounded ? 'More speed, more air, more flips' : '')
      : run.grounded ? 'Hold Gas and hit the ramp' : 'Hold a flip, let go to land on your wheels'
    light()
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
      if (kind !== 'star') fx.float(Math.max(x + 24, run.x + 50), y - 63, kind === 'fuel' ? '+Fuel' : `Smash! +${event.points}`, '#ffed98')
    } else if (event.type === 'spin') {
      comboNote(event.count)
      fx.float(run.x, -run.y - 58, event.count > 1 ? `${event.count} flips!` : '1 flip', '#ffe779', 17)
    } else if (event.type === 'land') {
      squash = 1
      sfx(event.flips ? 'perfect' : 'land')
      fx.burst(run.x, -run.y + 10, '#ffb861', { count: event.flips ? 22 : 10, speed: event.flips ? 150 : 86, life: 0.3 })
      if (event.flips) {
        buzz(25)
        fx.shake(0.25)
        fx.ring(run.x, -run.y, '#ffe779', 60)
      }
      const name = ['Smooth!', 'Flip!', 'Double flip!', 'Triple flip!'][event.flips] ?? `${event.flips} flips!`
      const streak = event.flips && event.streak > 1 ? ` x${Math.min(5, event.streak)}` : ''
      if (event.points) fx.float(run.x + (event.flips ? 70 : 18), -run.y - 62, `${name} +${event.points.toLocaleString()}${streak}`, event.flips ? '#ffe779' : '#fff', event.flips ? 20 : 15)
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
    // Follow a high flight upwards so the truck never leaves the top of the picture.
    view.base = view.height * 0.76 + lift
    fx.begin(ctx)
    drawWorld(ctx, run, view, shell.reduce, shell.reduce ? 0 : Math.sin(Math.min(1, squash) * Math.PI))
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
    squash = Math.max(0, squash - dt * 4)
    const wanted = Math.max(0, run.y - road(run.x) - view.height * 0.76 + 130)
    lift = shell.reduce ? wanted : lift + (wanted - lift) * Math.min(1, dt * 7)
    if (!move) return
    const lean = Number(holding(1)) - Number(holding(-1))
    step(run, { jump, lean }, move).forEach(react)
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
