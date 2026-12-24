import { buzz, comboNote, sfx } from '../game/audio.ts'
import { Fx } from '../fx.ts'
import { mountShell, sharpCanvas } from '../shell.ts'
import { loadAtlas } from '../sprites.ts'
import frames from './atlas.json'
import atlasUrl from './atlas.webp'
import { EXTRA_LIFE, TREATS, startRun, step, type Dir, type Event } from './game.ts'
import { H, TILE, W, drawBoard, frightLeft, themeOf } from './render.ts'
import { loadPantry, savePantry } from './storage.ts'
import './play.css'

const KEYS: Record<string, Dir> = {
  arrowup: 'up', w: 'up', arrowdown: 'down', s: 'down', arrowleft: 'left', a: 'left', arrowright: 'right', d: 'right',
}

export async function mountPantry(root: HTMLElement) {
  const atlas = await loadAtlas(atlasUrl, frames)
  const loaded = loadPantry()
  let run = loaded.saved ?? startRun()
  let record = loaded.best
  let previousBest = loaded.best
  let savedAt = 0
  let clock = 0
  let ending = 0
  let crunch = 0

  const shell = mountShell(root, {
    id: 'pantry',
    name: 'Pantry Panic',
    countdown: true,
    body: `
      <div class="hud-row pantry-stats">
        <span class="hearts"></span>
        <strong data-score></strong>
        <span data-level></span>
      </div>
      <div class="field fit">
        <canvas aria-label="The pantry maze. Swipe or use the arrow keys to steer the mouse."></canvas>
        <i class="fright" hidden><b></b></i>
        <p class="banner-note" data-banner hidden></p>
      </div>
      <div class="pantry-pad" role="group" aria-label="Steer">
        <button data-dir="up" aria-label="Up"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4.5 21 19H3z" fill="currentColor"/></svg></button>
        <button data-dir="left" aria-label="Left"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4.5 21 19H3z" fill="currentColor"/></svg></button>
        <button data-dir="down" aria-label="Down"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4.5 21 19H3z" fill="currentColor"/></svg></button>
        <button data-dir="right" aria-label="Right"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4.5 21 19H3z" fill="currentColor"/></svg></button>
      </div>`,
    isOver: () => run.over,
    score: () => run.score,
    previousBest: () => previousBest,
    overTitle: () => 'Caught!',
    summary: () => `${run.score.toLocaleString()} points · Level ${run.level} · Best ${record.toLocaleString()}`,
    save: persist,
    onPause() {
      window.clearTimeout(ending)
      swipe = null
    },
    restart() {
      previousBest = record
      run = startRun()
      fx.clear()
      persist()
    },
    onKey(event) {
      const dir = KEYS[event.key.toLowerCase()]
      if (!dir) return
      event.preventDefault()
      steer(dir)
    },
  })
  const fx = new Fx(shell.reduce)
  const canvas = shell.get<HTMLCanvasElement>('canvas')
  const ctx = sharpCanvas(canvas, W, H)

  function steer(dir: Dir) {
    if (!shell.playing()) return
    run.want = dir
    for (const button of shell.main.querySelectorAll<HTMLElement>('[data-dir]')) button.classList.toggle('held', button.dataset.dir === dir)
  }

  // Swipe anywhere below the title bar. Each clear stroke turns, and the next is measured from there.
  let swipe: { id: number; x: number; y: number } | null = null
  shell.main.onpointerdown = event => {
    if ((event.target as Element).closest('button, a, dialog, header')) return
    swipe = { id: event.pointerId, x: event.clientX, y: event.clientY }
    try { shell.main.setPointerCapture(event.pointerId) } catch { /* A synthetic pointer cannot be captured. */ }
  }
  shell.main.onpointermove = event => {
    if (!swipe || swipe.id !== event.pointerId) return
    const dx = event.clientX - swipe.x
    const dy = event.clientY - swipe.y
    // Wait until the stroke clearly favours one way, so a slanted swipe does not turn twice.
    const long = Math.max(Math.abs(dx), Math.abs(dy))
    if (long < 14 || long < Math.min(Math.abs(dx), Math.abs(dy)) * 1.25) return
    swipe = { id: swipe.id, x: event.clientX, y: event.clientY }
    steer(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up'))
  }
  shell.main.onpointerup = shell.main.onpointercancel = event => { if (swipe?.id === event.pointerId) swipe = null }
  for (const button of shell.main.querySelectorAll<HTMLButtonElement>('[data-dir]')) {
    button.onpointerdown = event => {
      event.preventDefault()
      steer(button.dataset.dir as Dir)
    }
    button.onclick = event => { if (!event.detail) steer(button.dataset.dir as Dir) }
    button.oncontextmenu = event => event.preventDefault()
  }

  function hud() {
    const text = (selector: string, value: string) => {
      const element = shell.get(selector)
      if (element.textContent !== value) element.textContent = value
    }
    text('[data-score]', run.score.toLocaleString())
    text('[data-level]', `Level ${run.level}`)
    shell.hearts(run.lives, Math.max(3, run.lives))
    const bar = shell.get('.fright')
    bar.hidden = run.fright <= 0
    if (run.fright > 0) bar.querySelector('b')!.style.scale = `${frightLeft(run)} 1`
  }

  function persist() {
    record = savePantry(run).best
    hud()
  }

  let bannerTimer = 0
  function banner(message: string) {
    const element = shell.get('[data-banner]')
    element.textContent = message
    element.hidden = false
    shell.say(message)
    window.clearTimeout(bannerTimer)
    bannerTimer = window.setTimeout(() => { element.hidden = true }, 1800)
  }

  const spot = (x: number) => (x + 0.5) * TILE
  function react(events: Event[]) {
    for (const event of events) {
      if (event.type === 'crumb') {
        // A steady nibble rather than a sound per crumb.
        if (clock - crunch > 0.09) {
          crunch = clock
          sfx('flip')
          if (!shell.reduce) fx.burst(spot(run.x), spot(run.y), ['#ffe3a3'], { count: 2, speed: 45 })
        }
      } else if (event.type === 'cheese') {
        sfx('power')
        buzz(20)
        fx.ring(spot(run.x), spot(run.y), '#ffd23f', 70)
        shell.say('Cheese! The cats are scared.')
      } else if (event.type === 'cat') {
        sfx('kill')
        comboNote(run.combo)
        buzz(25)
        fx.hitStop(0.12)
        fx.burst(spot(event.x), spot(event.y), ['#fff', '#9cc8ff'], { count: 14, speed: 140 })
        fx.float(spot(event.x), spot(event.y) - 8, `+${event.points}`, '#7dfcff', 16)
      } else if (event.type === 'treat-in') {
        sfx('coin')
      } else if (event.type === 'treat') {
        sfx('perfect')
        fx.burst(spot(event.x), spot(event.y), ['#ffd23f', '#ff8fc2', '#fff'], { count: 16 })
        fx.float(spot(event.x), spot(event.y) - 10, `+${event.points}`, '#ffd23f', 17)
      } else if (event.type === 'die') {
        sfx('hurt')
        buzz(90)
        fx.shake(0.5)
      } else if (event.type === 'ready') {
        shell.say(`${run.lives} lives left.`)
        persist()
      } else if (event.type === 'extra') {
        sfx('fanfare')
        banner(`${EXTRA_LIFE.toLocaleString()} points! Extra life`)
      } else if (event.type === 'clear') {
        sfx('fanfare')
        fx.burst(W / 2, H / 2, ['#ffd23f', '#ff8fc2', '#7dfcff', '#fff'], { count: 50, speed: 260 })
        banner(`Level ${event.level} clear!`)
        persist()
      } else if (event.type === 'level') {
        fx.clear()
        const next = TREATS[Math.min(TREATS.length - 1, run.level - 1)]!.name
        banner(`Level ${event.level}: ${themeOf(event.level).name}. Look out for the ${next}!`)
        persist()
      } else if (event.type === 'over') {
        sfx('boom')
        persist()
        ending = window.setTimeout(shell.showMenu, shell.reduce ? 200 : 700)
      }
    }
  }

  function draw() {
    fx.begin(ctx)
    drawBoard(ctx, atlas, run, clock, shell.reduce)
    fx.end(ctx)
  }

  shell.onDestroy(() => {
    window.clearTimeout(ending)
    window.clearTimeout(bannerTimer)
  })

  shell.loop((dt, now) => {
    clock += dt
    const move = fx.step(dt)
    if (!move || run.over) return
    react(step(run, {}, move))
    hud()
    if (!run.over && now - savedAt > 800) {
      savedAt = now
      savePantry(run)
    }
  }, draw)
  hud()
  shell.start()
  return shell
}
