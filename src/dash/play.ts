import { icon } from '../icons.ts'
import { buzz, comboNote, sfx } from '../game/audio.ts'
import { Fx, ease } from '../fx.ts'
import { drawItem, loadImage, loadItems } from '../art.ts'
import { mountShell, sharpCanvas } from '../shell.ts'
import { AIR_TIME, LANES, jump, speed, startRun, steer, step, zoneOf } from './game.ts'
import { loadDash, saveDash } from './storage.ts'
import forestUrl from '../art/forest.webp'
import './play.css'

const W = 360
const H = 520
const LANE_W = W / LANES
const RIDER_Y = 462
const SPRITES = { rock: 'road0', coin: 'road1', shield: 'road2', magnet: 'road3', log: 'log0' } as const
const ZONES = [
  { name: 'Forest', tint: '' },
  { name: 'Sunset', tint: '#ff6a2b38' },
  { name: 'Midnight', tint: '#0a1450a6' },
  { name: 'Snowfall', tint: '#e4f3ff8c' },
]

export async function mountDash(root: HTMLElement) {
  const [atlas, forest] = await Promise.all([loadItems(), loadImage(forestUrl)])
  const loaded = loadDash()
  let run = loaded.saved ?? startRun()
  let record = loaded.best
  let previousBest = loaded.best
  let savedAt = 0
  let clock = 0
  let shownX = (run.lane + 0.5) * LANE_W

  const shell = mountShell(root, {
    id: 'dash',
    name: 'Lane Dash',
    countdown: true,
    body: `
      <div class="hud-row dash-stats">
        <span class="hearts"></span>
        <strong data-score></strong>
        <span>${icon('trophy')} <b data-best></b></span>
      </div>
      <div class="fit">
        <canvas aria-label="Three-lane road. Swipe or use the arrows to change lanes, and swipe up to jump."></canvas>
      </div>
      <p class="hint">Tap a side or swipe to steer. Swipe up to jump logs.</p>`,
    isOver: () => run.over,
    score: () => run.score,
    previousBest: () => previousBest,
    summary: () => `${run.score.toLocaleString()} points · ${run.coins} coins · Best ${record.toLocaleString()}`,
    save: persist,
    restart() {
      previousBest = record
      run = startRun()
      shownX = (run.lane + 0.5) * LANE_W
      fx.clear()
      persist()
    },
    onKey(event) {
      const dir = event.key === 'ArrowLeft' || event.key === 'a' ? -1 : event.key === 'ArrowRight' || event.key === 'd' ? 1 : 0
      if (dir) turn(dir)
      else if (event.key === 'ArrowUp' || event.key === 'w' || event.key === ' ') leap()
      else return
      event.preventDefault()
    },
  })
  const fx = new Fx(shell.reduce)
  const canvas = shell.get<HTMLCanvasElement>('canvas')
  const ctx = sharpCanvas(canvas, W, H)

  function hud() {
    shell.get('[data-score]').textContent = run.score.toLocaleString()
    shell.get('[data-best]').textContent = Math.max(record, run.score).toLocaleString()
    shell.hearts(run.lives)
  }

  function persist() {
    record = saveDash(run).best
    hud()
  }

  function turn(dir: -1 | 1) {
    if (!shell.playing()) return
    const before = run.lane
    run = steer(run, dir)
    if (run.lane !== before) sfx('slide')
  }

  function leap() {
    if (!shell.playing() || run.air > 0) return
    run = jump(run)
    sfx('hop')
  }

  function draw() {
    fx.begin(ctx)
    const tall = W * forest.naturalHeight / forest.naturalWidth
    const scroll = run.distance % (tall * 2)
    for (let i = -2; i < 2; i++) {
      const y = scroll + i * tall
      if (y > H || y + tall < -20) continue
      ctx.save()
      ctx.translate(0, y)
      // Mirror every other tile so the road joins without a seam.
      if (i % 2) {
        ctx.translate(0, tall)
        ctx.scale(1, -1)
      }
      ctx.drawImage(forest, -14, 0, W + 28, tall + 1)
      ctx.restore()
    }
    ctx.fillStyle = '#fff4d088'
    for (let edge = 1; edge < LANES; edge++) {
      for (let y = (run.distance % 64) - 64; y < H; y += 64) {
        ctx.beginPath()
        ctx.roundRect(edge * LANE_W - 2.5, y, 5, 32, 3)
        ctx.fill()
      }
    }
    const zone = ZONES[zoneOf(run.distance) % ZONES.length]
    if (zone.tint) {
      ctx.fillStyle = zone.tint
      ctx.fillRect(-20, -20, W + 40, H + 40)
    }
    for (const item of [...run.items].sort((a, b) => a.y - b.y)) {
      const x = item.kind === 'log' ? W / 2 : (item.lane + 0.5) * LANE_W
      if (item.kind === 'rock' || item.kind === 'log') {
        ctx.fillStyle = '#20140a44'
        ctx.beginPath()
        ctx.ellipse(x, item.y + (item.kind === 'log' ? 18 : 28), item.kind === 'log' ? 158 : 34, 9, 0, 0, Math.PI * 2)
        ctx.fill()
      }
      if (item.kind === 'log') {
        const [fx0, fy0, w, h] = atlas.frames.log0
        ctx.drawImage(atlas.image, fx0, fy0, w, h, 14, item.y - 26, W - 28, 52)
      } else {
        const float = shell.reduce || item.kind === 'rock' ? 0 : Math.sin(clock * 5 + item.y / 60) * 3
        drawItem(ctx, atlas, SPRITES[item.kind], x, item.y + float, item.kind === 'rock' ? 70 : item.kind === 'coin' ? 34 : 46)
      }
    }
    if (zoneOf(run.distance) % ZONES.length === 3 && !shell.reduce) {
      ctx.fillStyle = '#fff'
      for (let i = 0; i < 40; i++) {
        ctx.beginPath()
        ctx.arc((i * 61 + Math.sin(clock + i) * 18) % W, (i * 43 + clock * 150) % H, 1.5 + i % 3 * 0.7, 0, Math.PI * 2)
        ctx.fill()
      }
    }

    const height = run.air > 0 ? Math.sin((1 - run.air / AIR_TIME) * Math.PI) : 0
    ctx.fillStyle = '#20140a55'
    ctx.beginPath()
    ctx.ellipse(shownX, RIDER_Y + 34, 34 - height * 8, 9 - height * 3, 0, 0, Math.PI * 2)
    ctx.fill()
    if (run.magnet > 0) {
      ctx.strokeStyle = `rgba(255, 110, 120, ${run.magnet < 2 ? 0.35 + Math.sin(clock * 16) * 0.3 : 0.6})`
      ctx.lineWidth = 3
      ctx.beginPath()
      ctx.arc(shownX, RIDER_Y - height * 34, 50 + Math.sin(clock * 8) * 4, 0, Math.PI * 2)
      ctx.stroke()
    }
    // Blink during the safe moment after a crash.
    if (run.grace <= 0 || shell.reduce || Math.floor(clock * 14) % 2) {
      drawItem(ctx, atlas, 'kart0', shownX, RIDER_Y - height * 36 + (shell.reduce ? 0 : Math.sin(clock * 34) * 0.8), 82 + height * 14, ((run.lane + 0.5) * LANE_W - shownX) / LANE_W * 0.4)
    }
    if (run.shield) {
      ctx.fillStyle = '#5cc8ff33'
      ctx.strokeStyle = '#a8e6ff'
      ctx.lineWidth = 3
      ctx.beginPath()
      ctx.arc(shownX, RIDER_Y - height * 34, 46, 0, Math.PI * 2)
      ctx.fill()
      ctx.stroke()
    }
    if (!shell.reduce && speed(run.distance) > 330) {
      ctx.strokeStyle = '#ffffff30'
      ctx.lineWidth = 2
      for (let i = 0; i < 9; i++) {
        const x = i % 2 ? 6 + i * 3 : W - 6 - i * 3
        const y = (i * 137 + run.distance * 1.8) % (H + 120) - 100
        ctx.beginPath()
        ctx.moveTo(x, y)
        ctx.lineTo(x, y + 70)
        ctx.stroke()
      }
    }
    fx.end(ctx)
  }

  // Swipes act as soon as they're clear; a still tap steers toward its side.
  let from: { x: number; y: number; used: boolean } | null = null
  canvas.onpointerdown = event => {
    if (!event.isPrimary) return
    canvas.setPointerCapture(event.pointerId)
    from = { x: event.clientX, y: event.clientY, used: false }
  }
  canvas.onpointermove = event => {
    if (!from) return
    const dx = event.clientX - from.x
    const dy = event.clientY - from.y
    if (Math.max(Math.abs(dx), Math.abs(dy)) < 24) return
    if (Math.abs(dx) > Math.abs(dy)) turn(dx < 0 ? -1 : 1)
    else if (dy < 0 && !from.used) leap()
    from = { x: event.clientX, y: event.clientY, used: true }
  }
  canvas.onpointerup = event => {
    if (from && !from.used) {
      const box = canvas.getBoundingClientRect()
      turn(event.clientX < box.left + box.width / 2 ? -1 : 1)
    }
    from = null
  }
  canvas.onpointercancel = () => { from = null }

  shell.loop((dt, now) => {
    clock += dt
    const target = (run.lane + 0.5) * LANE_W
    shownX = shell.reduce ? target : ease(shownX, target, dt, 20)
    const move = fx.step(dt)
    if (!move) return
    const result = step(run, move)
    run = result.run
    for (const event of result.events) {
      if (event.type === 'hit') {
        sfx('hurt')
        buzz(60)
        fx.shake(0.7)
        fx.burst(shownX, RIDER_Y - 20, ['#9a9aa8', '#ffe08a'], { count: 20, speed: 230 })
        fx.hitStop(0.09)
        shell.say(`${run.lives} lives left.`)
      } else if (event.type === 'block') {
        sfx('boom')
        fx.shake(0.4)
        fx.ring(shownX, RIDER_Y, '#a8e6ff', 90)
        fx.float(shownX, RIDER_Y - 60, 'Blocked!', '#a8e6ff')
      } else if (event.type === 'coin') {
        comboNote(Math.floor(run.streak / 3))
        const x = (event.lane + 0.5) * LANE_W
        fx.burst(x, RIDER_Y - 14, '#ffd23f', { count: 6, speed: 120 })
        if (event.gained > 5) fx.float(x, RIDER_Y - 50, `+${event.gained}`, '#ffd23f', 15)
      } else if (event.type === 'close' || event.type === 'clear') {
        fx.float(shownX, RIDER_Y - 62, event.type === 'close' ? 'Close! +10' : 'Jump +10', '#fff')
        sfx('perfect')
      } else if (event.type === 'zone') {
        fx.float(W / 2, 170, ZONES[event.zone % ZONES.length].name, '#fff', 36)
        sfx('fanfare')
      } else {
        sfx('power')
        fx.float(shownX, RIDER_Y - 62, event.type === 'shield' ? 'Shield!' : 'Magnet!', '#a8e6ff', 22)
      }
    }
    hud()
    if (run.over) {
      persist()
      shell.showMenu()
    } else if (now - savedAt > 800) {
      savedAt = now
      saveDash(run)
    }
  }, draw)
  hud()
  shell.start()
  return shell
}
