import { icon } from '../icons.ts'
import { buzz, comboNote, sfx } from '../game/audio.ts'
import { Fx } from '../fx.ts'
import { drawFrame, loadAtlas } from '../sprites.ts'
import { mountShell, sharpCanvas } from '../shell.ts'
import {
  BALL, CUP, H, HOLES, MAX_PULL, W, fly, holeFor, launch, maxStrokes, planetAt, scoreName, settleShot, startRun,
  type Flight, type Hole, type Vec,
} from './game.ts'
import { loadComet, saveComet } from './storage.ts'
import frames from './atlas.json'
import atlasUrl from './atlas.webp'
import './play.css'

/** The dotted line shows only the start of the flight. The rest is judgment. */
const PREVIEW_SECONDS = 0.75
const TICK = 1 / 60

export async function mountComet(root: HTMLElement) {
  const atlas = await loadAtlas(atlasUrl, frames)
  const loaded = loadComet()
  let run = loaded.saved ?? startRun()
  let record = loaded.best
  let previousBest = loaded.best
  let hole: Hole = holeFor(run.seed, run.hole)
  let clock = 0
  let bank = 0
  let flight: Flight | null = null
  let trail: Vec[] = []
  let pull: Vec | null = null
  let grab: { id: number; x: number; y: number } | null = null
  // Keyboard players turn and stretch the shot, then press Space.
  let angle = Math.PI / 2
  let power = 80
  let keys = false
  /** The finished hole stays on screen for a moment before the next one. */
  let holding = 0
  let sunk = false

  const shell = mountShell(root, {
    id: 'comet',
    name: 'Comet Golf',
    body: `
      <div class="hud-row comet-stats">
        <span data-hole></span>
        <strong data-score></strong>
        <span>${icon('trophy')} <b data-best></b></span>
      </div>
      <ol class="comet-card" data-card></ol>
      <div class="fit">
        <canvas tabindex="0" aria-label="Space golf hole. Drag back and let go to launch the comet, or use the arrow keys and Space."></canvas>
      </div>
      <p class="hint" data-hint></p>`,
    isOver: () => run.over && !holding,
    score: () => run.score,
    previousBest: () => previousBest,
    overTitle: () => 'Course complete!',
    summary() {
      const strokes = run.card.reduce((sum, line) => sum + line.strokes, 0)
      const par = run.card.reduce((sum, line) => sum + line.par, 0)
      const gap = strokes - par
      return `${run.score.toLocaleString()} points · ${strokes} strokes${run.over ? `, ${gap === 0 ? 'even par' : `${Math.abs(gap)} ${gap < 0 ? 'under' : 'over'} par`}` : ` after ${run.card.length} holes`} · Best ${record.toLocaleString()}`
    },
    save: persist,
    onPause: () => { grab = null; pull = null },
    restart() {
      previousBest = record
      run = startRun()
      flight = null
      holding = 0
      fx.clear()
      nextHole()
      persist()
    },
    onKey(event) {
      if (flight || holding) return
      const turn = { ArrowLeft: -1, ArrowRight: 1 }[event.key]
      const stretch = { ArrowUp: 1, ArrowDown: -1 }[event.key]
      if (turn) angle += turn * (event.shiftKey ? 0.01 : 0.045)
      else if (stretch) power = Math.max(20, Math.min(MAX_PULL, power + stretch * 4))
      else if (event.key === ' ' || event.key === 'Enter') {
        event.preventDefault()
        if (keys) shoot(keyPull())
        else keys = true
        return
      } else return
      event.preventDefault()
      keys = true
    },
  })
  const fx = new Fx(shell.reduce)
  const canvas = shell.get<HTMLCanvasElement>('canvas')
  const ctx = sharpCanvas(canvas, W, H)
  const sky = ctx.createLinearGradient(0, 0, W, H)
  sky.addColorStop(0, '#2b1a5e')
  sky.addColorStop(0.55, '#231650')
  sky.addColorStop(1, '#141040')

  const keyPull = (): Vec => ({ x: Math.cos(angle) * power, y: Math.sin(angle) * power })

  function hud() {
    const at = Math.min(run.hole, HOLES - 1)
    shell.get('[data-hole]').textContent = `Hole ${at + 1} · Par ${holeFor(run.seed, at).par}`
    shell.get('[data-score]').textContent = run.score.toLocaleString()
    shell.get('[data-best]').textContent = record.toLocaleString()
    shell.get('[data-card]').innerHTML = Array.from({ length: HOLES }, (_, i) => {
      const line = run.card[i]
      const now = !line && i === run.hole
      const kind = line ? line.strokes < line.par ? 'under' : line.strokes === line.par ? 'even' : 'above' : now ? 'now' : ''
      return `<li class="${kind}" aria-label="Hole ${i + 1}${line ? `, ${line.strokes} strokes, par ${line.par}` : ''}">${line ? line.strokes : now ? run.strokes || '·' : ''}</li>`
    }).join('')
  }

  function hint() {
    const left = maxStrokes(hole) - run.strokes
    shell.get('[data-hint]').textContent = left <= 2 ? `${left} ${left === 1 ? 'stroke' : 'strokes'} left on this hole` : run.hole === 0 && !run.strokes ? 'Pull back anywhere, then let go to launch.' : 'Planets pull you in. Land on one to rest.'
  }

  function persist() {
    // A shot in the air counts, so leaving can't undo a bad one.
    let copy = run
    if (flight) {
      copy = structuredClone(run)
      const rest = { ...flight, stars: [...flight.stars] }
      while (!rest.end) fly(hole, rest)
      settleShot(copy, hole, rest)
    }
    record = saveComet(copy).best
    hud()
  }

  function nextHole() {
    hole = holeFor(run.seed, run.hole)
    trail = []
    keys = false
    sunk = false
    angle = Math.atan2(run.ball.y - hole.cup.y, run.ball.x - hole.cup.x)
    hud()
    hint()
  }

  function shoot(by: Vec) {
    if (Math.hypot(by.x, by.y) < 12) return
    flight = launch(run, by)
    trail = []
    keys = false
    bank = 0
    sfx('hop')
    fx.burst(run.ball.x, run.ball.y, ['#7fe8e0', '#fff'], { count: 10, gravity: 0 })
  }

  function finish(ball: Flight) {
    flight = null
    const [par, strokes, before] = [hole.par, run.strokes + 1, run.score]
    const result = settleShot(run, hole, ball)
    if (result === 'sunk') {
      sunk = true
      holding = 1.7
      const name = scoreName(par, strokes)
      fx.burst(hole.cup.x, hole.cup.y, ['#ffd23f', '#7fe8e0', '#ff8ad0', '#fff'], { count: strokes === 1 ? 60 : 34, speed: 230, gravity: 120, life: 0.9 })
      fx.ring(hole.cup.x, hole.cup.y, '#ffd23f', 80)
      fx.float(W / 2, H / 2 - 20, name, '#ffd23f', 40)
      fx.float(W / 2, H / 2 + 22, `+${run.score - before}`, '#fff', 28)
      sfx(strokes < par ? 'fanfare' : 'perfect')
      buzz(strokes < par ? [30, 40, 60] : 30)
      shell.say(`${name} ${run.score - before} points.`)
    } else if (result === 'gave up') {
      holding = 1.5
      fx.float(W / 2, H / 2, 'Out of strokes', '#ff9b8a', 30)
      sfx('hurt')
    } else if (result === 'landed') {
      sfx('land')
      fx.burst(ball.x, ball.y, '#ffffffaa', { count: 8, speed: 70, gravity: 0 })
      if (ball.end === 'drift') fx.float(ball.x, ball.y - 24, 'Came to rest', '#c9d4ff', 17)
    } else {
      sfx(result === 'swallowed' ? 'boom' : 'deny')
      buzz(50)
      if (result === 'swallowed') fx.shake(0.6)
      const at = { x: Math.max(80, Math.min(W - 80, ball.x)), y: Math.max(40, Math.min(H - 30, ball.y)) }
      fx.float(at.x, at.y, result === 'swallowed' ? 'Swallowed!' : 'Lost in space!', '#ff9b8a', 24)
    }
    trail = []
    persist()
    if (!holding) hint()
  }

  function draw() {
    const time = flight ? flight.clock : run.clock
    // While the finished hole is held, the run has already moved on.
    const planetClock = holding ? heldClock : time
    fx.begin(ctx)
    ctx.fillStyle = sky
    ctx.fillRect(-20, -20, W + 40, H + 40)
    for (let i = 0; i < 70; i++) {
      ctx.fillStyle = `rgba(255,255,255,${shell.reduce ? 0.35 : 0.25 + Math.sin(clock * 1.7 + i * 1.9) * 0.18})`
      const size = 1 + i % 3 * 0.6
      ctx.fillRect((i * 83.7) % W, (i * 131.3) % H, size, size)
    }
    for (const planet of hole.planets) {
      const at = planetAt(planet, planetClock)
      if (planet.swing) {
        ctx.setLineDash([3, 7])
        ctx.strokeStyle = '#ffffff40'
        ctx.lineWidth = 2
        ctx.beginPath()
        ctx.ellipse(planet.swing.cx, planet.swing.cy, planet.swing.rx, planet.swing.ry, 0, 0, Math.PI * 2)
        ctx.stroke()
        ctx.setLineDash([])
      }
      // A soft halo shows how far each planet reaches.
      const reach = planet.r * 2.5
      const halo = ctx.createRadialGradient(at.x, at.y, planet.r, at.x, at.y, reach)
      halo.addColorStop(0, ['#ffb46a55', '#6ac8ff55', '#ff8ac855'][planet.art])
      halo.addColorStop(1, '#ffffff00')
      ctx.fillStyle = halo
      ctx.beginPath()
      ctx.arc(at.x, at.y, reach, 0, Math.PI * 2)
      ctx.fill()
      middle(`planet${planet.art}`, at.x, at.y, planet.r * 2)
    }
    for (const pit of hole.holes) {
      ctx.save()
      ctx.translate(pit.x, pit.y)
      if (!shell.reduce) ctx.rotate(-clock * 0.8)
      middle('planet3', 0, 0, pit.r * 3.6)
      ctx.restore()
    }
    for (const pad of hole.pads) middle('item3', pad.x, pad.y, pad.r * 2.1)
    const taken = flight?.stars ?? (holding ? heldStars : run.stars)
    hole.stars.forEach((star, i) => {
      if (!taken[i]) middle('item1', star.x, star.y + (shell.reduce ? 0 : Math.sin(clock * 3 + i * 2) * 2), 29)
    })
    ctx.strokeStyle = '#9ff5ff66'
    ctx.lineWidth = 2
    ctx.beginPath()
    ctx.arc(hole.cup.x, hole.cup.y, CUP + 5 + (shell.reduce ? 0 : Math.sin(clock * 3) * 2), 0, Math.PI * 2)
    ctx.stroke()
    middle('item2', hole.cup.x + 2, hole.cup.y - 8, 46)

    const aim = pull ?? (keys ? keyPull() : null)
    const ball = flight ?? run.ball
    if (aim && !flight && !holding && Math.hypot(aim.x, aim.y) >= 12) {
      const guide = launch(run, aim)
      const strength = Math.min(1, Math.hypot(aim.x, aim.y) / MAX_PULL)
      ctx.fillStyle = '#fff'
      for (let i = 1; guide.time < PREVIEW_SECONDS && !guide.end; i++) {
        fly(hole, guide)
        if (i % 4) continue
        ctx.globalAlpha = 1 - guide.time / PREVIEW_SECONDS * 0.8
        ctx.beginPath()
        ctx.arc(guide.x, guide.y, 3.4 - guide.time * 1.6, 0, Math.PI * 2)
        ctx.fill()
      }
      ctx.globalAlpha = 1
      const length = Math.hypot(aim.x, aim.y)
      const reach = Math.min(length, MAX_PULL) * 0.5
      ctx.strokeStyle = strength > 0.85 ? '#ff7a6a' : strength > 0.5 ? '#ffd23f' : '#7fe8a0'
      ctx.lineCap = 'round'
      ctx.lineWidth = 6
      ctx.beginPath()
      ctx.moveTo(ball.x + aim.x / length * 15, ball.y + aim.y / length * 15)
      ctx.lineTo(ball.x + aim.x / length * (15 + reach), ball.y + aim.y / length * (15 + reach))
      ctx.stroke()
    }
    for (const [i, spot] of trail.entries()) {
      const t = i / trail.length
      ctx.globalAlpha = t * 0.7
      ctx.fillStyle = i % 3 ? '#5fe0d8' : '#ffe28a'
      ctx.beginPath()
      ctx.arc(spot.x, spot.y, BALL * (0.2 + t * 0.7), 0, Math.PI * 2)
      ctx.fill()
    }
    ctx.globalAlpha = 1
    if (!holding) {
      if (!flight && !aim) {
        ctx.strokeStyle = '#ffffff88'
        ctx.lineWidth = 2
        ctx.beginPath()
        ctx.arc(ball.x, ball.y, BALL + 7 + (shell.reduce ? 0 : Math.sin(clock * 4) * 2), 0, Math.PI * 2)
        ctx.stroke()
      }
      middle('item0', ball.x, ball.y, BALL * 2.5)
    } else if (sunk && holding > 1.45) middle('item0', hole.cup.x, hole.cup.y, BALL * 2.5 * (holding - 1.45) * 4)
    fx.end(ctx)
  }

  function middle(name: string, x: number, y: number, size: number) {
    const [, , , h, , ay] = atlas.frames[name]
    const scale = size / h
    // Draw by the middle of the picture, whatever its anchor.
    drawFrame(ctx, atlas, name, x, y + (ay - h / 2) * scale, { scale })
  }

  let heldClock = 0
  let heldStars: boolean[] = []

  const spot = (event: PointerEvent): Vec => {
    const box = canvas.getBoundingClientRect()
    return { x: (event.clientX - box.left) / box.width * W, y: (event.clientY - box.top) / box.height * H }
  }
  canvas.onpointerdown = event => {
    if (!event.isPrimary || !shell.playing() || flight || holding) return
    canvas.setPointerCapture(event.pointerId)
    grab = { id: event.pointerId, ...spot(event) }
    keys = false
  }
  canvas.onpointermove = event => {
    if (grab?.id !== event.pointerId) return
    const now = spot(event)
    pull = { x: now.x - grab.x, y: now.y - grab.y }
  }
  canvas.onpointerup = event => {
    if (grab?.id !== event.pointerId) return
    grab = null
    const by = pull
    pull = null
    if (by && shell.playing()) shoot(by)
  }
  canvas.onpointercancel = () => { grab = null; pull = null }

  shell.loop(dt => {
    clock += dt
    fx.step(dt)
    if (holding > 0) {
      holding -= dt
      if (holding > 0) return
      holding = 0
      if (run.over) {
        persist()
        shell.showMenu()
      } else nextHole()
      return
    }
    if (!flight) return
    // Fixed ticks keep the flight identical to the dotted line and the solver.
    bank += dt
    while (bank >= TICK && flight && !flight.end) {
      bank -= TICK
      const touched = fly(hole, flight)
      if (touched === 'star') {
        comboNote(flight.stars.filter(Boolean).length * 3)
        fx.burst(flight.x, flight.y, ['#ffd23f', '#fff'], { count: 16, gravity: 0 })
        fx.float(flight.x, flight.y - 18, '+100', '#ffd23f', 20)
      } else if (touched === 'bounce') {
        sfx('bounce')
        fx.ring(flight.x, flight.y, '#7fe8a0', 34)
      }
      trail.push({ x: flight.x, y: flight.y })
      if (trail.length > 26) trail.shift()
    }
    if (flight.end) {
      heldClock = flight.clock
      heldStars = flight.stars
      finish(flight)
    }
  }, draw)
  nextHole()
  shell.start()
  return shell
}
