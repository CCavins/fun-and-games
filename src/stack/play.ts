import { icon } from '../icons.ts'
import { buzz, comboNote, sfx } from '../game/audio.ts'
import { Fx, ease } from '../fx.ts'
import { mountShell, sharpCanvas } from '../shell.ts'
import { BLOCK_H, GLOW_AT, H, W, drop, glowing, height, startRun, stepMove } from './game.ts'
import { loadStack, saveStack } from './storage.ts'
import './play.css'

const TONES = ['#f4e4b3', '#f0d48a', '#e7c56e', '#f7edd0', '#ead7a0', '#dcc27a']

// The climb runs from a meadow at dawn out into deep space.
const SKIES = [
  { at: 0, name: 'The meadow', top: [98, 176, 240], low: [255, 224, 178] },
  { at: 12, name: 'Above the clouds', top: [58, 124, 214], low: [168, 218, 255] },
  { at: 26, name: 'Edge of the sky', top: [24, 34, 104], low: [104, 122, 214] },
  { at: 42, name: 'Orbit', top: [10, 12, 44], low: [44, 38, 104] },
  { at: 65, name: 'Deep space', top: [28, 8, 52], low: [98, 32, 104] },
]
const zoneAt = (level: number) => SKIES.findLastIndex(sky => level >= sky.at)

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
      <div class="hud-row stack-stats">
        <span>${icon('trophy')} <b data-best></b></span>
        <strong data-score></strong>
        <span class="stack-meta"><b data-height></b><small data-combo></small></span>
      </div>
      <div class="fit">
        <canvas aria-label="Moon tower. Tap or press Space to drop the moving block."></canvas>
      </div>
      <p class="hint">Tap when the block lines up</p>`,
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
  const slabY = (index: number) => H - 28 - (index + 1) * BLOCK_H + lift

  function hud() {
    shell.get('[data-score]').textContent = run.score.toLocaleString()
    shell.get('[data-best]').textContent = record.toLocaleString()
    shell.get('[data-height]').textContent = `Height ${height(run)}`
    shell.get('[data-combo]').textContent = glowing(run) ? 'Moonglow ×2' : run.combo ? `${run.combo} of ${GLOW_AT} perfect` : ''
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
    if (result.event !== 'miss') {
      const zone = zoneAt(height(run))
      if (run.combo === GLOW_AT) {
        fx.float(W / 2, 150, 'Moonglow! Points ×2', '#ffe08a', 28)
        fx.shake(0.3)
        sfx('power')
      } else if (zone > zoneAt(height(before))) {
        fx.float(W / 2, 150, SKIES[zone].name, '#fff', 30)
        sfx('fanfare')
      }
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
    const climbed = lift / BLOCK_H + (lift ? 13 : run.slabs.length - 1)
    const zone = zoneAt(climbed)
    const here = SKIES[zone]
    const next = SKIES[zone + 1] ?? here
    const t = next === here ? 0 : (climbed - here.at) / (next.at - here.at)
    const mix = (a: number[], b: number[]) => `rgb(${a.map((value, i) => Math.round(value + (b[i] - value) * t)).join()})`
    const sky = ctx.createLinearGradient(0, 0, 0, H)
    sky.addColorStop(0, mix(here.top, next.top))
    sky.addColorStop(1, mix(here.low, next.low))
    ctx.fillStyle = sky
    ctx.fillRect(-20, -20, W + 40, H + 40)
    const night = Math.max(0, Math.min(1, (climbed - 16) / 16))
    if (night) {
      ctx.fillStyle = `rgba(255, 255, 255, ${night * 0.7})`
      for (let i = 0; i < 50; i++) ctx.fillRect((i * 53) % W, (i * 71 + lift * 0.12) % H, 1.5 + i % 3 * 0.6, 1.5 + i % 3 * 0.6)
      // Two planets drift past at different depths.
      for (const [x, start, size, color, shade] of [[72, 1100, 34, '#ffb27a', '#e2824f'], [290, 1900, 52, '#8fd0ff', '#5d9ae0']] as const) {
        const y = lift * 0.45 - start * 0.45 + 60
        ctx.fillStyle = color
        ctx.beginPath()
        ctx.arc(x, y, size, 0, Math.PI * 2)
        ctx.fill()
        ctx.fillStyle = shade
        ctx.beginPath()
        ctx.ellipse(x, y + size * 0.2, size * 0.96, size * 0.18, 0, 0, Math.PI * 2)
        ctx.fill()
      }
    }
    const cloud = Math.max(0, 0.75 - night)
    if (cloud) {
      ctx.fillStyle = `rgba(255, 255, 255, ${cloud})`
      for (let i = 0; i < 6; i++) {
        const x = (i * 137 + (shell.reduce ? 0 : now * 0.006 * (1 + i % 3))) % (W + 160) - 80
        const y = (i * 103 + lift * 0.5) % (H + 80) - 40
        ctx.beginPath()
        ctx.ellipse(x, y, 44, 12, 0, 0, Math.PI * 2)
        ctx.ellipse(x - 12, y - 9, 19, 15, 0, 0, Math.PI * 2)
        ctx.ellipse(x + 14, y - 7, 15, 12, 0, 0, Math.PI * 2)
        ctx.fill()
      }
    }
    if (glowing(run) && !shell.reduce) {
      const glow = ctx.createRadialGradient(W / 2, slabY(run.slabs.length), 10, W / 2, slabY(run.slabs.length), 260)
      glow.addColorStop(0, `rgba(255, 224, 138, ${0.4 + Math.sin(now / 180) * 0.1})`)
      glow.addColorStop(1, 'rgba(255, 224, 138, 0)')
      ctx.fillStyle = glow
      ctx.fillRect(-20, -20, W + 40, H + 40)
    }
    run.slabs.forEach((slab, i) => {
      const y = slabY(i)
      if (y < H && y + BLOCK_H > 0) slabShape(slab.x, y, slab.w, TONES[slab.tone % TONES.length])
    })
    if (!run.over) {
      const y = slabY(run.slabs.length)
      slabShape(run.moverX, y, run.moverW, run.kind === 'dash' ? '#ff9f7a' : run.kind === 'pulse' ? '#b9a2ff' : '#fff4c8')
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
    ctx.fillStyle = '#6fb765'
    ctx.beginPath()
    ctx.ellipse(W / 2, H + 32 + lift, W * 0.8, 62, 0, 0, Math.PI * 2)
    ctx.fill()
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
