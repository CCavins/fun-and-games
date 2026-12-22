import { icon } from '../icons.ts'
import { buzz, comboNote, sfx } from '../game/audio.ts'
import { Fx, ease } from '../fx.ts'
import { mountShell, sharpCanvas } from '../shell.ts'
import { BLOCK_H, H, W, drop, height, startRun, stepMove } from './game.ts'
import { loadStack, saveStack } from './storage.ts'
import './play.css'

const TONES = ['#f4e4b3', '#f0d48a', '#e7c56e', '#f7edd0', '#ead7a0', '#dcc27a']

interface Scrap { x: number; y: number; w: number; vx: number; vy: number; spin: number; angle: number; color: string }

export function mountStack(root: HTMLElement) {
  const loaded = loadStack()
  let run = loaded.saved ?? startRun()
  let record = loaded.best
  let previousBest = loaded.best
  let ending = 0
  let scraps: Scrap[] = []

  const targetLift = () => Math.max(0, (run.slabs.length + 2) * BLOCK_H - (H - 90))
  let lift = targetLift()

  const shell = mountShell(root, {
    id: 'stack',
    name: 'Moon Stack',
    body: `
      <div class="stack-stats">
        <span>${icon('trophy')} <b data-best></b></span>
        <strong data-score></strong>
        <span class="stack-meta"><b data-height></b><small data-combo></small></span>
      </div>
      <canvas aria-label="Moon tower. Tap or press Space to drop the moving block."></canvas>
      <p class="hint">Tap when the block lines up. A perfect drop can grow the tower again.</p>`,
    isOver: () => run.over,
    score: () => run.score,
    previousBest: () => previousBest,
    summary: () => `${run.score.toLocaleString()} points · Height ${height(run)} · Best ${record.toLocaleString()}`,
    overTitle: () => 'Tower toppled',
    save: persist,
    onPause: () => window.clearTimeout(ending),
    restart() {
      previousBest = record
      run = startRun()
      scraps = []
      lift = targetLift()
      fx.clear()
      persist()
    },
    onKey(event) {
      if (event.repeat || (event.code !== 'Space' && event.key !== 'Enter')) return
      event.preventDefault()
      place()
    },
  })
  const fx = new Fx(shell.reduce)
  const canvas = shell.get<HTMLCanvasElement>('canvas')
  const ctx = sharpCanvas(canvas, W, H)
  const sky = ctx.createLinearGradient(0, 0, 0, H)
  sky.addColorStop(0, '#1b2458')
  sky.addColorStop(1, '#3d2f6e')
  const slabY = (index: number) => H - 28 - (index + 1) * BLOCK_H + lift

  function hud() {
    shell.get('[data-score]').textContent = run.score.toLocaleString()
    shell.get('[data-best]').textContent = record.toLocaleString()
    shell.get('[data-height]').textContent = `Height ${height(run)}`
    shell.get('[data-combo]').textContent = run.combo ? `Combo ${run.combo}` : 'No combo'
  }

  function persist() {
    record = saveStack(run).best
    hud()
  }

  function scrap(x: number, w: number, y: number, side: number) {
    if (w < 1 || shell.reduce) return
    scraps.push({ x, y, w, vx: side * 50, vy: -30, spin: side * 2.4, angle: 0, color: '#fff4c8' })
  }

  function place() {
    if (!shell.playing()) return
    const before = run
    const y = slabY(before.slabs.length)
    const result = drop(run)
    run = result.run
    const placed = run.slabs[run.slabs.length - 1]
    if (result.event === 'miss') {
      scrap(before.moverX, before.moverW, y, before.dir)
      sfx('hurt')
      buzz(80)
      fx.shake(0.5)
      ending = window.setTimeout(shell.showMenu, shell.reduce ? 150 : 750)
    } else if (result.event === 'perfect') {
      comboNote(run.combo - 1)
      buzz(12)
      fx.ring(placed.x + placed.w / 2, y + BLOCK_H / 2, '#ffe08a', placed.w * 0.7)
      fx.float(placed.x + placed.w / 2, y - 12, `Perfect +${result.gained}`, '#ffe08a')
    } else {
      sfx('drop')
      scrap(before.moverX, placed.x - before.moverX, y, -1)
      const right = placed.x + placed.w
      scrap(right, before.moverX + before.moverW - right, y, 1)
      fx.float(placed.x + placed.w / 2, y - 12, `+${result.gained}`)
    }
    persist()
    shell.say(result.event === 'miss'
      ? 'The block missed the tower.'
      : `${result.event === 'perfect' ? 'Perfect drop. ' : ''}+${result.gained}. Height ${height(run)}.`)
  }

  function slabShape(x: number, y: number, w: number, color: string) {
    ctx.fillStyle = color
    ctx.beginPath()
    ctx.roundRect(x, y, w, BLOCK_H - 3, Math.min(8, w / 2))
    ctx.fill()
    if (w < 20) return
    ctx.fillStyle = '#ffffff66'
    ctx.beginPath()
    ctx.roundRect(x + 6, y + 4, w - 12, 4, 3)
    ctx.fill()
  }

  let drawnAt = performance.now()
  function draw() {
    // Falling scraps keep moving after the run ends, so they use their own clock.
    const now = performance.now()
    const dt = Math.min(0.032, (now - drawnAt) / 1000)
    drawnAt = now
    if (run.over) fx.step(dt)
    lift = shell.reduce ? targetLift() : ease(lift, targetLift(), dt, 9)
    for (const s of scraps) {
      s.vy += 900 * dt
      s.x += s.vx * dt
      s.y += s.vy * dt
      s.angle += s.spin * dt
    }
    scraps = scraps.filter(s => s.y < H + 60)

    fx.begin(ctx)
    ctx.fillStyle = sky
    ctx.fillRect(-20, -20, W + 40, H + 40)
    ctx.fillStyle = '#ffffff44'
    for (let i = 0; i < 30; i++) ctx.fillRect((i * 53) % W, ((i * 71) + lift * 0.25) % H, 2, 2)
    run.slabs.forEach((slab, i) => {
      const y = slabY(i)
      if (y < H && y + BLOCK_H > 0) slabShape(slab.x, y, slab.w, TONES[slab.tone % TONES.length])
    })
    if (!run.over) {
      const y = slabY(run.slabs.length)
      slabShape(run.moverX, y, run.moverW, '#fff4c8')
      if (run.combo) {
        ctx.strokeStyle = '#ffe08a'
        ctx.lineWidth = 2
        ctx.beginPath()
        ctx.roundRect(run.moverX, y, run.moverW, BLOCK_H - 3, 8)
        ctx.stroke()
      }
    }
    for (const s of scraps) {
      ctx.save()
      ctx.translate(s.x + s.w / 2, s.y + BLOCK_H / 2)
      ctx.rotate(s.angle)
      slabShape(-s.w / 2, -BLOCK_H / 2, s.w, s.color)
      ctx.restore()
    }
    ctx.fillStyle = '#c9b48a'
    ctx.fillRect(-20, H - 18 + lift, W + 40, 40)
    fx.end(ctx)
  }

  canvas.onpointerdown = event => {
    if (event.isPrimary && event.button === 0) place()
  }
  shell.onDestroy(() => window.clearTimeout(ending))
  shell.loop(dt => {
    fx.step(dt)
    run = stepMove(run, dt)
  }, draw)
  hud()
  shell.start()
  return shell
}
