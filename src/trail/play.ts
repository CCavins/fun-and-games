import { icon } from '../icons.ts'
import { buzz, comboNote, sfx } from '../game/audio.ts'
import { Fx, ease } from '../fx.ts'
import { mountShell } from '../shell.ts'
import { loadAtlas, loadImage } from '../sprites.ts'
import frames from './atlas.json'
import atlasUrl from './atlas.webp'
import meadow from './hills-meadow.webp'
import maple from './hills-maple.webp'
import frost from './hills-frost.webp'
import dunes from './hills-dunes.webp'
import hollow from './hills-hollow.webp'
import crystal from './hills-crystal.webp'
import foeFrames from './foes.json'
import foesUrl from './foes.webp'
import { HEIGHT, TILE, TREAT, levelOf, startRun, step, type Event } from './game.ts'
import { drawSky, drawWorld, themeOf, useArt, type View } from './render.ts'
import { loadTrail, saveTrail } from './storage.ts'
import './play.css'

const GIFTS = { coin: '+20', shield: 'Acorn cap!', star: 'Starlight!', heart: 'Heart!', gold: '' }

export async function mountTrail(root: HTMLElement) {
  const [atlas, foes, hills] = await Promise.all([
    loadAtlas(atlasUrl, frames), loadAtlas(foesUrl, foeFrames), Promise.all([meadow, maple, frost, dunes, hollow, crystal].map(loadImage)),
  ])
  useArt(atlas, hills, foes)
  const loaded = loadTrail()
  let run = loaded.saved ?? startRun()
  let record = loaded.best
  let previousBest = loaded.best
  let savedAt = 0
  let clock = 0
  let ending = 0
  let pressed = false
  let squash = 0
  // First-time players are coached through the first course, one move at a time.
  const lesson = { on: !loaded.saved && loaded.best < 600, from: run.x, moved: false, jumped: false, stomped: false, bumped: false }
  let camera = -1
  let view: View = { camera: 0, width: 360, height: HEIGHT }
  let ratio = 1
  const bumps = new Map<number, number>()
  /** Everything currently pushing each control, so two fingers never cancel each other. */
  const holds = { left: new Set<string>(), right: new Set<string>(), jump: new Set<string>() }

  const shell = mountShell(root, {
    id: 'trail',
    name: 'Fox Trail',
    countdown: true,
    body: `
      <div class="hud-row trail-stats">
        <span class="hearts"></span>
        <strong data-score></strong>
        <span data-course></span>
      </div>
      <div class="field">
        <canvas aria-label="The course. Tap to jump."></canvas>
        <span class="acorns" aria-label="Acorns toward the next treat"><i></i><b data-acorns></b></span>
        <span class="golds" data-golds role="img"><i></i><i></i><i></i></span>
        <p class="banner-note" data-banner hidden></p>
        <p class="coach" data-coach hidden></p>
      </div>
      <div class="trail-pad" role="group" aria-label="Controls">
        <div class="arrows">
          <button data-way="left" aria-label="Run left">${icon('left')}</button>
          <button data-way="right" aria-label="Run right">${icon('right')}</button>
        </div>
        <button class="jump">Jump</button>
      </div>`,
    isOver: () => run.over,
    score: () => run.score,
    previousBest: () => previousBest,
    summary: () => `${run.score.toLocaleString()} points · Course ${run.level} · ${run.acorns} acorns · Best ${record.toLocaleString()}`,
    save: persist,
    onPause() {
      window.clearTimeout(ending)
      release()
    },
    restart() {
      previousBest = record
      run = startRun()
      camera = -1
      bumps.clear()
      fx.clear()
      persist()
    },
    onKey(event) {
      const control = keyControl(event)
      if (!control) return
      event.preventDefault()
      if (!event.repeat) hold(control, `key:${event.code}`)
    },
  })
  const fx = new Fx(shell.reduce)
  const canvas = shell.get<HTMLCanvasElement>('canvas')
  const ctx = canvas.getContext('2d')!

  function keyControl(event: KeyboardEvent): keyof typeof holds | null {
    const key = event.key.toLowerCase()
    if (key === 'arrowleft' || key === 'a') return 'left'
    if (key === 'arrowright' || key === 'd') return 'right'
    return key === ' ' || key === 'arrowup' || key === 'w' || key === 'k' ? 'jump' : null
  }

  function hold(control: keyof typeof holds, source: string) {
    if (!shell.playing()) return
    if (control === 'jump' && !holds.jump.size) pressed = true
    holds[control].add(source)
    light()
  }

  function lift(source: string) {
    for (const set of Object.values(holds)) set.delete(source)
    light()
  }

  function release() {
    for (const set of Object.values(holds)) set.clear()
    pressed = false
    light()
  }

  function light() {
    shell.get('[data-way="left"]').classList.toggle('held', holds.left.size > 0)
    shell.get('[data-way="right"]').classList.toggle('held', holds.right.size > 0)
    shell.get('.jump').classList.toggle('held', holds.jump.size > 0)
  }

  shell.listen('keyup', event => lift(`key:${event.code}`))

  for (const target of [shell.get('.jump'), canvas]) {
    target.onpointerdown = event => {
      event.preventDefault()
      target.setPointerCapture(event.pointerId)
      hold('jump', `pointer:${event.pointerId}`)
    }
  }
  // One thumb can slide between the two arrows without lifting.
  const arrows = shell.get('.arrows')
  const steer = (event: PointerEvent) => {
    const box = arrows.getBoundingClientRect()
    const source = `pointer:${event.pointerId}`
    const way = event.clientX < box.left + box.width / 2 ? 'left' : 'right'
    if (holds[way].has(source)) return
    lift(source)
    hold(way, source)
  }
  arrows.onpointerdown = event => {
    event.preventDefault()
    arrows.setPointerCapture(event.pointerId)
    steer(event)
  }
  arrows.onpointermove = event => { if (arrows.hasPointerCapture(event.pointerId)) steer(event) }
  for (const target of [shell.get('.jump'), canvas, arrows]) {
    target.onpointerup = target.onpointercancel = target.onlostpointercapture = event => lift(`pointer:${event.pointerId}`)
    target.oncontextmenu = event => event.preventDefault()
  }

  function resize() {
    const box = canvas.getBoundingClientRect()
    if (!box.width || !box.height) return
    ratio = Math.min(2, window.devicePixelRatio || 1)
    // Narrow screens zoom in a little: a bigger fox matters more than seeing the far side of the next pit.
    const scale = Math.min(box.width / (box.width < 500 ? 285 : 340), box.height / 390)
    view = { camera: view.camera, width: box.width / scale, height: box.height / scale }
    canvas.width = box.width * ratio
    canvas.height = box.height * ratio
    draw()
  }

  function hud() {
    const text = (selector: string, value: string) => {
      const element = shell.get(selector)
      if (element.textContent !== value) element.textContent = value
    }
    text('[data-score]', run.score.toLocaleString())
    text('[data-course]', `${levelOf(run).arena ? 'Boss' : `Course ${run.level}`} · ${Math.max(0, Math.ceil(run.time))}s`)
    const golds = shell.get('[data-golds]')
    golds.setAttribute('aria-label', `${run.golds.length} of 3 golden acorns`)
    golds.querySelectorAll('i').forEach((slot, i) => slot.classList.toggle('found', i < run.golds.length))
    shell.get('[data-course]').classList.toggle('low', run.time < 10)
    text('[data-acorns]', `${run.acorns % TREAT}/${TREAT}`)
    coach()
    shell.hearts(run.lives)
  }

  function coach() {
    const element = shell.get('[data-coach]')
    let message = run.over ? '' : bossTip()
    if (lesson.on && run.level === 1 && !run.over) {
      const near = (x: number, reach: number) => x > run.x - 20 && x < run.x + reach
      if (Math.abs(run.x - lesson.from) > 30) lesson.moved = true
      if (!lesson.moved) message = 'Hold ▶ to run'
      else if (!lesson.jumped) message = 'Tap Jump. Hold it to jump higher'
      else if (!lesson.stomped && run.foes.some(foe => !foe.gone && near(foe.x, 190))) message = 'Land on critters to stomp them'
      else if (!lesson.bumped && levelOf(run).blocks.some((block, i) => block.gift && !run.used.includes(i) && near((block.col + 0.5) * TILE, 130))) message = 'Jump up into golden blocks'
    }
    if (element.textContent !== message) {
      element.textContent = message
      if (message) shell.say(message)
    }
    element.hidden = !message
  }

  /** The boss course explains itself whenever the Badger King is close. */
  function bossTip(): string {
    const boss = run.boss
    if (!boss || boss.state === 'gone' || Math.abs(boss.x - run.x) > 260) return ''
    return boss.state === 'dizzy' ? 'He’s dizzy. Stomp him!' : 'Jump over his charge'
  }

  function persist() {
    record = saveTrail(run).best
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

  function react(events: Event[]) {
    for (const event of events) {
      if (event.type === 'jump') {
        lesson.jumped = true
        sfx('hop')
      }
      else if (event.type === 'spring') {
        sfx('power')
        fx.ring(run.x, run.y, '#ff9aa4', 40)
      } else if (event.type === 'coin') {
        sfx('coin')
        fx.burst(event.x, event.y, ['#ffd23f', '#fff'], { count: 5, speed: 90 })
      } else if (event.type === 'treat') {
        sfx('perfect')
        fx.ring(run.x, run.y - 14, '#ffd23f', 60)
        banner(event.heart ? `${TREAT} acorns! A heart back` : `${TREAT} acorns! +250`)
      } else if (event.type === 'stomp') {
        lesson.stomped = true
        comboNote(event.combo)
        buzz(20)
        fx.burst(event.x, event.y, ['#fff', '#ffd23f', '#c99bd6'], { count: 14, speed: 180 })
        fx.float(event.x, event.y - 20, event.combo > 1 ? `+${event.gained} x${event.combo}` : `+${event.gained}`, '#fff', 17)
        fx.hitStop(0.05)
      } else if (event.type === 'bump') {
        if (event.gift) lesson.bumped = true
        bumps.set(levelOf(run).blocks.findIndex(block => block.col === Math.floor(event.x / TILE) && block.row === event.y / TILE), clock)
        sfx(event.gift && event.gift !== 'coin' ? 'power' : event.gift ? 'coin' : 'brick')
        if (event.gift && GIFTS[event.gift]) fx.float(event.x, event.y - 8, GIFTS[event.gift], '#ffe36a', event.gift === 'coin' ? 15 : 20)
      } else if (event.type === 'gold') {
        sfx('perfect')
        buzz(20)
        fx.burst(event.x, event.y, ['#ffd23f', '#fff3a6', '#fff'], { count: 24, speed: 200 })
        fx.float(event.x, event.y - 16, `Golden acorn ${event.found}/3`, '#ffe36a', 17)
      } else if (event.type === 'secrets') {
        sfx('fanfare')
        banner('All 3 golden acorns! +1,000')
      } else if (event.type === 'charge') {
        sfx('wave')
        fx.shake(0.2)
      } else if (event.type === 'bossHit') {
        sfx('boom')
        buzz(30)
        fx.shake(0.45)
        fx.hitStop(0.08)
        fx.burst(event.x, event.y, ['#fff', '#ffd23f'], { count: 18, speed: 220 })
        fx.float(event.x, event.y - 34, event.hp ? `${event.hp} to go` : 'Got him!', '#fff', 18)
      } else if (event.type === 'bossDown') {
        sfx('fanfare')
        fx.burst(event.x, event.y, ['#ffd23f', '#ff5a68', '#21cdb9', '#fff'], { count: 60, speed: 300 })
        banner(`The Badger King flees! +${event.bonus.toLocaleString()}`)
        persist()
      } else if (event.type === 'block') {
        sfx('boom')
        fx.shake(0.35)
        fx.float(run.x, run.y - 50, 'Cap lost!', '#ffd9a0', 18)
      } else if (event.type === 'hurt') {
        sfx('hurt')
        buzz(60)
        fx.shake(0.6)
        fx.hitStop(0.08)
        fx.burst(run.x, run.y - 16, ['#ff8a2b', '#fff'], { count: 16, speed: 200 })
      } else if (event.type === 'fall') {
        sfx('leak')
        buzz(60)
        camera = -1
        // Let go of the controls, so a held arrow cannot run the fox straight back in.
        release()
        banner('Down the pit! Jump over it')
      } else if (event.type === 'late') {
        buzz(60)
        sfx('deny')
        banner('Out of time! 30 more seconds')
      } else if (event.type === 'check') {
        sfx('perfect')
        fx.float(run.x, run.y - 66, 'Checkpoint', '#ffe36a', 20)
      } else if (event.type === 'clear') {
        sfx('fanfare')
        fx.burst(run.x, run.y - 60, ['#ffd23f', '#ff5a68', '#21cdb9', '#fff'], { count: 60, speed: 300 })
        banner(`Course ${event.level} clear! +${event.bonus}`)
        persist()
      } else if (event.type === 'level') {
        camera = -1
        bumps.clear()
        fx.clear()
        banner(levelOf(run).arena ? 'Boss course! The Badger King waits' : `Course ${event.level}: ${themeOf(event.level).name}`)
        persist()
      } else if (event.type === 'over') {
        sfx('boom')
        fx.shake(0.9)
        persist()
        ending = window.setTimeout(shell.showMenu, shell.reduce ? 200 : 900)
      }
    }
  }

  function dust(count: number) {
    if (!shell.reduce) fx.burst(run.x, run.y - 2, ['#fff8', '#e9d8b4'], { count, speed: 70 })
  }

  function draw() {
    const level = levelOf(run)
    const wanted = Math.max(0, Math.min(level.cols * TILE - view.width, run.x - view.width * 0.3))
    if (camera < 0) camera = wanted
    view.camera = camera
    const scale = canvas.width / view.width
    ctx.setTransform(scale, 0, 0, scale, 0, 0)
    fx.begin(ctx)
    // The course sits at the foot of the canvas, with any spare room as sky.
    ctx.translate(0, view.height - HEIGHT)
    drawSky(ctx, view, run.level, shell.reduce ? 0 : clock)
    ctx.translate(-camera, 0)
    drawWorld(ctx, run, view, clock, shell.reduce, bumps, squash)
    fx.end(ctx)
  }

  const watcher = new ResizeObserver(resize)
  watcher.observe(canvas)
  shell.onDestroy(() => {
    watcher.disconnect()
    window.clearTimeout(ending)
    window.clearTimeout(bannerTimer)
  })

  shell.loop((dt, now) => {
    clock += dt
    const move = fx.step(dt)
    const wanted = Math.max(0, Math.min(levelOf(run).cols * TILE - view.width, run.x - view.width * 0.3 + run.facing * 14))
    camera = camera < 0 || shell.reduce ? wanted : ease(camera, wanted, dt, 8)
    if (!move || run.over) return
    const was = { grounded: run.grounded, vy: run.vy }
    const events = step(run, { left: holds.left.size > 0, right: holds.right.size > 0, jump: holds.jump.size > 0, press: pressed }, move)
    pressed = false
    // Squash on landing, stretch on take-off, with a puff of dust for each.
    squash += -squash * Math.min(1, move * 12)
    if (run.grounded && !was.grounded && was.vy > 250) {
      squash = Math.min(0.2, was.vy / 3000)
      dust(8)
    } else if (!run.grounded && was.grounded && run.vy < 0) {
      squash = -0.12
      dust(5)
    }
    react(events)
    hud()
    if (!run.over && now - savedAt > 800) {
      savedAt = now
      saveTrail(run)
    }
  }, draw)
  resize()
  hud()
  shell.start()
  return shell
}
