import { icon } from '../icons.ts'
import { buzz, comboNote, sfx } from '../game/audio.ts'
import { Fx, ease } from '../fx.ts'
import { mountShell, sharpCanvas } from '../shell.ts'
import { drawStrip, loadImage } from '../sprites.ts'
import toys from './toys.webp'
import far from './far.webp'
import near from './near.webp'
import { BRANCH, VIEW_H, VIEW_W, WATER, metres, score, startSwing, step, target, type Event } from './game.ts'
import { loadSwinging, saveSwinging } from './storage.ts'
import './play.css'

const KEYS = [' ', 'arrowup', 'w', 'enter']
/** Where the gripping fist is in the hanging picture, as a share of its square. */
const HAND = { x: 85 / 192, y: 13 / 192 }

export async function mountSwing(root: HTMLElement) {
  const [art, jungle, ferns] = await Promise.all([toys, far, near].map(loadImage))
  let run = startSwing()
  let record = loadSwinging()
  let previousBest = record.best
  let camX = run.x - 120
  let clock = 0
  let overAt = 0
  let combo = 0
  const pointers = new Set<number>()
  const keys = new Set<string>()

  const shell = mountShell(root, {
    id: 'swing',
    name: 'Vine Swing',
    countdown: () => run.started && !run.over,
    body: `
      <div class="hud-row swing-stats">
        <span><i class="banana" aria-hidden="true"></i><b data-bananas></b></span>
        <strong data-score></strong>
        <span>${icon('trophy')} <b data-best></b></span>
      </div>
      <div class="field fit">
        <canvas aria-label="Jungle river. Hold to swing from a vine, let go to fly."></canvas>
        <div class="swing-over" data-over hidden></div>
        <p class="banner-note" data-banner hidden></p>
      </div>
      <p class="hint" data-hint></p>`,
    isOver: () => run.over,
    score: () => score(run),
    previousBest: () => previousBest,
    summary: () => `${metres(run)} m · ${run.bananas} bananas · Best ${record.best.toLocaleString()}`,
    save: persist,
    onPause: release,
    restart: again,
    onKey(event) {
      const key = event.key.toLowerCase()
      if (!KEYS.includes(key)) return
      event.preventDefault()
      if (run.over && !event.repeat) return retry()
      keys.add(key)
    },
  })
  const fx = new Fx(shell.reduce)
  const canvas = shell.get<HTMLCanvasElement>('canvas')
  const ctx = sharpCanvas(canvas, VIEW_W, VIEW_H)
  shell.listen('keyup', event => keys.delete(event.key.toLowerCase()))

  function release() {
    pointers.clear()
    keys.clear()
  }

  // The whole screen is the one button.
  const surface = shell.main
  surface.onpointerdown = event => {
    if ((event.target as Element).closest('button, a, dialog, header')) return
    event.preventDefault()
    // A finished run: the next press starts again, ready to hold.
    if (run.over) retry()
    pointers.add(event.pointerId)
    try { surface.setPointerCapture(event.pointerId) } catch { /* A synthetic pointer cannot be captured. */ }
  }
  surface.onpointerup = surface.onpointercancel = surface.onlostpointercapture = event => { pointers.delete(event.pointerId) }

  function retry() {
    // A beat first, so a late tap from the last swing doesn't skip the result.
    if (!run.over || performance.now() - overAt < 450) return
    shell.renew()
    again()
  }

  function again() {
    previousBest = record.best
    run = startSwing()
    camX = run.x - 120
    combo = 0
    fx.clear()
    release()
    shell.get('[data-over]').hidden = true
    hud()
  }

  let bannerTimer = 0
  function banner(message: string) {
    const element = shell.get('[data-banner]')
    element.textContent = message
    element.hidden = false
    shell.say(message)
    window.clearTimeout(bannerTimer)
    bannerTimer = window.setTimeout(() => { element.hidden = true }, 1500)
  }

  function finish() {
    overAt = performance.now()
    const beat = score(run) > previousBest
    persist()
    const rewards = shell.conclude()
    const panel = shell.get('[data-over]')
    panel.innerHTML = `
      <strong>${beat && previousBest ? 'New record!' : 'Splash!'}</strong>
      <b>${metres(run)} m</b>
      <span>${run.bananas} bananas · score ${score(run).toLocaleString()}</span>
      ${rewards ? `<ul class="rewards">${rewards}</ul>` : ''}
      <em>Tap to swing again</em>`
    panel.hidden = false
    shell.say(`Splash. ${metres(run)} metres. Tap to swing again.`)
  }

  function react(events: Event[]) {
    for (const event of events) {
      if (event.type === 'grab') {
        sfx('hop')
        fx.burst(event.x, event.y, '#9be15d', { count: 6, speed: 80, size: 3, life: 0.35 })
      } else if (event.type === 'release') sfx('slide')
      else if (event.type === 'banana') {
        comboNote(combo++ % 10)
        fx.float(event.x, event.y - 12, '+5', '#ffe066', 17)
        fx.burst(event.x, event.y, '#ffe066', { count: 8, speed: 100, size: 3 })
      } else if (event.type === 'bird') {
        sfx('perfect')
        buzz(30)
        banner('Toucan boost!')
        fx.burst(event.x, event.y, ['#222', '#fff', '#ff8a3d'], { count: 18, speed: 180 })
      } else if (event.type === 'mark') {
        sfx('fanfare')
        banner(`${event.metres} metres!`)
      } else {
        sfx('leak')
        buzz(60)
        fx.shake(0.5)
        fx.burst(event.x, event.y, ['#bfefff', '#5cc8e8', '#fff'], { count: 36, speed: 260, gravity: 420 })
        finish()
      }
    }
  }

  function sprite(cell: number, x: number, y: number, size: number, turn = 0) {
    const side = art!.naturalWidth / 4
    ctx.save()
    ctx.translate(x, y)
    if (turn) ctx.rotate(turn)
    ctx.drawImage(art!, cell % 4 * side, Math.floor(cell / 4) * side, side, side, -size / 2, -size / 2, size, size)
    ctx.restore()
  }

  function draw() {
    const sky = ctx.createLinearGradient(0, 0, 0, VIEW_H)
    sky.addColorStop(0, '#2f8f88')
    sky.addColorStop(1, '#bfe6c8')
    ctx.fillStyle = sky
    ctx.fillRect(0, 0, VIEW_W, VIEW_H)
    drawStrip(ctx, jungle!, camX * 0.22, WATER + 14, 440, VIEW_W)
    // A haze over the far trees keeps the vines and the monkey easy to pick out.
    ctx.fillStyle = 'rgba(176, 228, 214, .5)'
    ctx.fillRect(0, 0, VIEW_W, VIEW_H)
    // Melt the top of the trees into the sky, matching its colour at that height.
    const fade = ctx.createLinearGradient(0, 94, 0, 200)
    fade.addColorStop(0, '#489e93')
    fade.addColorStop(1, '#489e9300')
    ctx.fillStyle = fade
    ctx.fillRect(0, 94, VIEW_W, 106)
    drawStrip(ctx, ferns!, camX * 0.6, WATER + 16, 82, VIEW_W)

    ctx.save()
    ctx.translate(-camX, 0)
    fx.begin(ctx)
    const seen = (x: number, pad = 80) => x > camX - pad && x < camX + VIEW_W + pad
    // The branch the monkey sets off from.
    if (seen(BRANCH.x, 140)) {
      ctx.strokeStyle = '#5a3a1e'
      ctx.lineCap = 'round'
      ctx.lineWidth = 17
      ctx.beginPath()
      ctx.moveTo(-80, BRANCH.y + 34)
      ctx.quadraticCurveTo(10, BRANCH.y + 26, BRANCH.x + 30, BRANCH.y + 28)
      ctx.stroke()
      ctx.strokeStyle = '#8a5d30'
      ctx.lineWidth = 8
      ctx.stroke()
    }
    const next = run.held < 0 && !run.over ? target(run) : -1
    run.anchors.forEach((anchor, i) => {
      if (!seen(anchor.x)) return
      ctx.strokeStyle = '#2f5d2a'
      ctx.lineWidth = 5
      ctx.beginPath()
      ctx.moveTo(anchor.x, -12)
      ctx.quadraticCurveTo(anchor.x + Math.sin(i * 2.3) * 22, anchor.y * 0.5, anchor.x, anchor.y)
      ctx.stroke()
      sprite(5, anchor.x, anchor.y, 46)
      if (i !== next) return
      ctx.strokeStyle = '#fff6a8'
      ctx.lineWidth = 3
      ctx.setLineDash([8, 7])
      ctx.lineDashOffset = -clock * 30
      ctx.beginPath()
      ctx.arc(anchor.x, anchor.y, 29, 0, Math.PI * 2)
      ctx.stroke()
      ctx.setLineDash([])
    })
    for (const fruit of run.fruit) if (!fruit.got && seen(fruit.x)) sprite(4, fruit.x, fruit.y + Math.sin(clock * 3 + fruit.x) * 3, 38)
    for (const bird of run.birds) if (!bird.got && seen(bird.x)) sprite(6, bird.x, bird.y + Math.sin(clock * 5 + bird.x) * 6, 62)

    const size = 100
    if (run.held >= 0) {
      const anchor = run.anchors[run.held]!
      const dx = run.x - anchor.x
      const dy = run.y - anchor.y
      const gap = Math.hypot(dx, dy) || 1
      const reach = Math.max(10, gap - 38)
      const hx = anchor.x + dx / gap * reach
      const hy = anchor.y + dy / gap * reach
      ctx.strokeStyle = '#4f8a32'
      ctx.lineWidth = 6
      ctx.beginPath()
      ctx.moveTo(anchor.x, anchor.y)
      ctx.lineTo(hx, hy)
      ctx.stroke()
      const side = art!.naturalWidth / 4
      ctx.save()
      ctx.translate(hx, hy)
      ctx.rotate(-Math.atan2(dx, dy))
      ctx.drawImage(art!, 0, 0, side, side, -HAND.x * size, -HAND.y * size, size, size)
      ctx.restore()
    } else if (!run.over) {
      if (!run.started) sprite(3, run.x, run.y - 8, size - 8)
      else if (run.vy > 420) sprite(2, run.x, run.y, size - 8, clock * 5)
      else sprite(1, run.x, run.y, size, Math.atan2(run.vy, Math.abs(run.vx) + 120) * 0.6)
    }

    // The river, with a crocodile every so often.
    ctx.fillStyle = '#1f7f93'
    ctx.beginPath()
    ctx.moveTo(camX - 20, VIEW_H)
    for (let x = camX - 20; x <= camX + VIEW_W + 20; x += 12) ctx.lineTo(x, WATER + Math.sin(x * 0.05 + clock * 2.5) * 4)
    ctx.lineTo(camX + VIEW_W + 20, VIEW_H)
    ctx.closePath()
    ctx.fill()
    for (let x = Math.floor((camX - 100) / 430) * 430 + 310; x < camX + VIEW_W + 60; x += 430) {
      if (x > 0) sprite(7, x, WATER - 4 + Math.sin(clock * 2 + x) * 4, 74)
    }
    ctx.fillStyle = '#ffffff55'
    for (let x = Math.floor(camX / 70) * 70; x < camX + VIEW_W + 70; x += 70) ctx.fillRect(x + Math.sin(clock + x) * 8, WATER + 18, 28, 3)
    fx.end(ctx)
    ctx.restore()

    // Above the view, an arrow keeps track of the monkey until it drops back in.
    if (run.y < -30 && !run.over) {
      const x = Math.max(20, Math.min(VIEW_W - 20, run.x - camX))
      ctx.fillStyle = '#fff6a8'
      ctx.strokeStyle = '#2f5d2a'
      ctx.lineWidth = 3
      ctx.lineJoin = 'round'
      ctx.beginPath()
      ctx.moveTo(x, 10)
      ctx.lineTo(x + 13, 32)
      ctx.lineTo(x - 13, 32)
      ctx.closePath()
      ctx.stroke()
      ctx.fill()
    }
  }

  function hud() {
    const text = (selector: string, value: string) => {
      const element = shell.get(selector)
      if (element.textContent !== value) element.textContent = value
    }
    text('[data-score]', `${metres(run)} m`)
    text('[data-bananas]', String(run.bananas))
    text('[data-best]', Math.max(record.best, score(run)).toLocaleString())
    const touch = !matchMedia('(pointer: fine)').matches
    text('[data-hint]', run.over ? '' : !run.started ? (touch ? 'Hold anywhere to leap and grab' : 'Hold Space to leap and grab') : run.held >= 0 ? 'Let go on the way up' : 'Hold to grab the circled vine')
  }

  function persist() {
    record = saveSwinging(score(run), metres(run))
  }

  shell.onDestroy(() => window.clearTimeout(bannerTimer))

  shell.loop(dt => {
    clock += dt
    const move = fx.step(dt)
    if (!move) return
    react(step(run, pointers.size > 0 || keys.size > 0, move))
    if (!run.over) camX = ease(camX, run.x - 120, move, 10)
    hud()
  }, draw)
  hud()
  shell.start()
  return shell
}
