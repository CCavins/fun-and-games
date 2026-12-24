import { icon } from '../icons.ts'
import { buzz, comboNote, sfx } from '../game/audio.ts'
import { Fx, ease } from '../fx.ts'
import { drawItem, loadItems } from '../art.ts'
import { mountShell, sharpCanvas } from '../shell.ts'
import { H, RIM, W, moveBasket, multiplier, startRun, step, type DropKind } from './game.ts'
import { loadCatch, saveCatch } from './storage.ts'
import './play.css'

const SPRITES: Record<Exclude<DropKind, 'wide'>, string> = { star: 'sky0', gold: 'sky1', meteor: 'sky2', magnet: 'sky3', slow: 'sky4', heart: 'sky5' }
const POWERS: Partial<Record<DropKind, string>> = { magnet: 'Magnet!', slow: 'Slow time!', wide: 'Wide basket!', heart: 'Extra life!' }

export async function mountCatch(root: HTMLElement) {
  const atlas = await loadItems()
  const loaded = loadCatch()
  let run = loaded.saved ?? startRun()
  let record = loaded.best
  let previousBest = loaded.best
  let clock = 0
  let lean = 0
  let shown = run.basket
  let holding = 0
  /** Stars on their way into the basket, measured from its middle. */
  let landing: { kind: DropKind; x: number; y: number; age: number }[] = []

  const shell = mountShell(root, {
    id: 'catch',
    name: 'Star Catch',
    countdown: true,
    body: `
      <div class="hud-row catch-stats">
        <span class="hearts"></span>
        <strong data-score></strong>
        <span>${icon('trophy')} <b data-best></b></span>
      </div>
      <div class="fit">
        <canvas aria-label="Night sky. Drag to catch the falling stars."></canvas>
      </div>
      <p class="hint">Catch the stars. Dodge the meteors.</p>`,
    isOver: () => run.over,
    score: () => run.score,
    previousBest: () => previousBest,
    summary: () => `${run.score.toLocaleString()} points · ${run.caught} caught · Best ${record.toLocaleString()}`,
    save: persist,
    onPause: () => { holding = 0 },
    restart() {
      previousBest = record
      run = startRun()
      landing = []
      fx.clear()
      persist()
    },
    onKey(event) {
      const dir = event.key === 'ArrowLeft' || event.key === 'a' ? -1 : event.key === 'ArrowRight' || event.key === 'd' ? 1 : 0
      if (!dir) return
      event.preventDefault()
      holding = dir
    },
  })
  const fx = new Fx(shell.reduce)
  const canvas = shell.get<HTMLCanvasElement>('canvas')
  const ctx = sharpCanvas(canvas, W, H)
  const sky = ctx.createLinearGradient(0, 0, 0, H)
  sky.addColorStop(0, '#17204f')
  sky.addColorStop(1, '#3b2d6e')

  function hud() {
    shell.get('[data-score]').textContent = run.score.toLocaleString()
    shell.get('[data-best]').textContent = record.toLocaleString()
    shell.hearts(run.lives)
  }

  function persist() {
    record = saveCatch(run).best
    hud()
  }

  /** The basket in three layers: the inside, what's in it, then its front wall. */
  function drawRaccoon() {
    const [fx0, fy0, w, h, middle] = atlas.frames.raccoon0
    const size = 142
    const width = w * size / h
    const left = -middle * size / h
    const sprite = () => ctx.drawImage(atlas.image, fx0, fy0, w, h, left, -size, width, size)
    // The opening, as it sits in the artwork.
    const mouth = { y: -size * 0.9, rx: width * 0.42, ry: size * 0.062 }
    ctx.save()
    ctx.translate(shown, H - 2)
    ctx.rotate(lean)
    ctx.scale(run.wide > 0 ? 1.45 : 1, 1)
    sprite()
    const squash = run.wide > 0 ? 1 / 1.45 : 1
    const item = (kind: DropKind, x: number, y: number, height: number, angle: number) => {
      if (kind === 'wide' || kind === 'meteor') return
      ctx.save()
      ctx.translate(x, y)
      ctx.scale(squash, 1)
      drawItem(ctx, atlas, SPRITES[kind], 0, 0, height, angle)
      ctx.restore()
    }
    // The basket fills as the streak grows.
    const pile = Math.min(7, Math.ceil(run.combo / 2))
    for (let i = 0; i < pile; i++) {
      const spread = ((i * 0.618 + 0.5) % 1 - 0.5) * 1.35 * mouth.rx
      item(i % 4 === 3 ? 'gold' : 'star', spread, mouth.y + 9 - i * 0.7, 21, i * 1.3)
    }
    for (const star of landing) {
      const t = star.age / 0.24
      item(star.kind, Math.max(-0.8, Math.min(0.8, star.x * squash / mouth.rx)) * mouth.rx * (1 - t * 0.4), star.y + (mouth.y + 22 - star.y) * t * t, 31 - t * 9, t * 1.6)
    }
    ctx.beginPath()
    ctx.moveTo(-mouth.rx, mouth.y)
    ctx.ellipse(0, mouth.y, mouth.rx, mouth.ry, 0, Math.PI, 0, true)
    ctx.lineTo(width, mouth.y)
    ctx.lineTo(width, 4)
    ctx.lineTo(-width, 4)
    ctx.lineTo(-width, mouth.y)
    ctx.clip()
    sprite()
    ctx.restore()
  }

  function draw() {
    fx.begin(ctx)
    ctx.fillStyle = sky
    ctx.fillRect(-20, -20, W + 40, H + 40)
    for (let i = 0; i < 34; i++) {
      ctx.fillStyle = `rgba(255, 255, 255, ${shell.reduce ? 0.3 : 0.2 + Math.sin(clock * 2 + i * 2.3) * 0.15})`
      ctx.fillRect((i * 53) % W, (i * 97) % (H - 80), 2.4, 2.4)
    }
    for (const [color, lift, size] of [['#2c2f73', 60, 130], ['#23265f', 34, 100]] as const) {
      ctx.fillStyle = color
      ctx.beginPath()
      for (let i = 0; i < 4; i++) ctx.ellipse(i * 125 - 10 + lift, H + 14, size, lift + 18, 0, 0, Math.PI * 2)
      ctx.fill()
    }
    drawRaccoon()
    for (const drop of run.drops) {
      if (!shell.reduce && drop.kind !== 'heart') {
        const length = drop.kind === 'meteor' ? 58 : 40
        const trail = ctx.createLinearGradient(0, drop.y - length, 0, drop.y)
        trail.addColorStop(0, '#ffffff00')
        trail.addColorStop(1, drop.kind === 'meteor' ? '#ff7a3aaa' : '#ffe9a088')
        ctx.fillStyle = trail
        ctx.fillRect(drop.x - 6, drop.y - length, 12, length)
      }
      const spin = shell.reduce ? 0 : Math.sin(drop.y / 45) * 0.35
      if (drop.kind === 'wide') {
        ctx.fillStyle = '#ffd9a0'
        ctx.beginPath()
        ctx.arc(drop.x, drop.y, 18, 0, Math.PI * 2)
        ctx.fill()
        ctx.fillStyle = '#7a4416'
        ctx.font = '900 22px "Outfit Variable", sans-serif'
        ctx.textAlign = 'center'
        ctx.fillText('↔', drop.x, drop.y + 7)
      } else drawItem(ctx, atlas, SPRITES[drop.kind], drop.x, drop.y, drop.kind === 'star' ? 31 : drop.kind === 'gold' ? 40 : 42, spin)
    }
    if (run.magnet > 0) {
      ctx.strokeStyle = `rgba(255, 120, 130, ${run.magnet < 2 ? 0.3 + Math.sin(clock * 16) * 0.25 : 0.5})`
      ctx.lineWidth = 3
      ctx.beginPath()
      ctx.arc(shown, RIM + 8, 70 + Math.sin(clock * 7) * 6, Math.PI, 0)
      ctx.stroke()
    }
    if (run.combo >= 10) {
      ctx.font = '900 24px "Outfit Variable", sans-serif'
      ctx.textAlign = 'right'
      ctx.fillStyle = '#ffd23f'
      ctx.fillText(`×${multiplier(run.combo)}`, W - 14, 32)
    }
    if (run.slow > 0) {
      ctx.fillStyle = '#6ec8ff1f'
      ctx.fillRect(-20, -20, W + 40, H + 40)
    }
    fx.end(ctx)
  }

  function aim(event: PointerEvent) {
    if (!shell.playing()) return
    const box = canvas.getBoundingClientRect()
    run = moveBasket(run, ((event.clientX - box.left) / box.width) * W)
  }
  canvas.onpointerdown = event => {
    if (!event.isPrimary) return
    canvas.setPointerCapture(event.pointerId)
    aim(event)
  }
  canvas.onpointermove = event => {
    if (canvas.hasPointerCapture(event.pointerId)) aim(event)
  }
  shell.listen('keyup', event => {
    if (['ArrowLeft', 'ArrowRight', 'a', 'd'].includes(event.key)) holding = 0
  })

  shell.loop(dt => {
    clock += dt
    if (holding) run = moveBasket(run, run.basket + holding * 440 * dt)
    const before = shown
    shown = shell.reduce ? run.basket : ease(shown, run.basket, dt, 32)
    lean = shell.reduce ? 0 : ease(lean, Math.max(-0.16, Math.min(0.16, (shown - before) * 0.03)), dt, 12)
    for (const star of landing) star.age += dt
    landing = landing.filter(star => star.age < 0.24)
    const move = fx.step(dt)
    if (!move) return
    const combo = run.combo
    const result = step(run, move)
    run = result.run
    for (const event of result.events) {
      if (event.type === 'catch') {
        if (!shell.reduce) landing.push({ kind: event.kind, x: event.x - shown, y: event.y - (H - 2), age: 0 })
        if (event.gained) {
          comboNote(run.combo / 2)
          const gold = event.kind === 'gold'
          fx.burst(event.x, event.y, gold ? ['#ffcf4a', '#fff'] : '#fff4c8', { count: gold ? 20 : 9 })
          fx.float(event.x, event.y - 20, `+${event.gained}`, gold ? '#ffcf4a' : '#fff')
          if (multiplier(run.combo) > multiplier(combo)) {
            fx.float(W / 2, 190, `Combo ×${multiplier(run.combo)}`, '#ffd23f', 34)
            sfx('power')
          }
        } else {
          sfx('power')
          fx.ring(event.x, event.y, '#a8e6ff', 70)
          fx.float(event.x, event.y - 24, POWERS[event.kind] ?? '', '#a8e6ff', 21)
        }
      } else if (event.type === 'shower') {
        fx.float(W / 2, 190, 'Star shower!', '#ffd23f', 34)
        sfx('fanfare')
      } else if (event.type === 'miss') {
        // A missed star stings a little, but only a meteor costs a life.
        sfx('deny')
        fx.burst(event.x, H - 12, ['#8f8ac8', '#ffe9a0'], { count: 7, speed: 80 })
        fx.float(Math.max(34, Math.min(W - 34, event.x)), H - 26, event.lost ? `−${event.lost}` : 'Missed', '#c9c4ee', 18)
      } else {
        sfx('boom')
        buzz(50)
        fx.shake(0.8)
        fx.burst(event.x, RIM + 10, ['#ff7a3a', '#ffd23f', '#5a3a4a'], { count: 26, speed: 260 })
        shell.say(`${run.lives} lives left.`)
      }
    }
    if (result.events.length) {
      persist()
      if (run.over) shell.showMenu()
    }
  }, draw)
  hud()
  shell.start()
  return shell
}
