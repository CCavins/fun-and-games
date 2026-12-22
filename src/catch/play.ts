import { icon } from '../icons.ts'
import { buzz, comboNote, sfx } from '../game/audio.ts'
import { Fx, ease } from '../fx.ts'
import { drawItem, loadItems } from '../art.ts'
import { mountShell, sharpCanvas } from '../shell.ts'
import { H, W, moveBasket, multiplier, startRun, step, type DropKind } from './game.ts'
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

  const shell = mountShell(root, {
    id: 'catch',
    name: 'Star Catch',
    countdown: true,
    body: `
      <div class="catch-stats">
        <span class="hearts"></span>
        <strong data-score></strong>
        <span>${icon('trophy')} <b data-best></b></span>
      </div>
      <canvas aria-label="Night sky. Drag to catch the falling stars."></canvas>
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
      ctx.arc(shown, H - 70, 70 + Math.sin(clock * 7) * 6, Math.PI, 0)
      ctx.stroke()
    }
    // The basket is the top of the sprite; widening stretches only the drawing.
    const [fx0, fy0, w, h] = atlas.frames.raccoon0
    const scale = 128 / h
    ctx.save()
    ctx.translate(shown, H - 2)
    ctx.rotate(lean)
    ctx.scale(run.wide > 0 ? 1.45 : 1, 1)
    ctx.drawImage(atlas.image, fx0, fy0, w, h, -w * scale / 2, -128, w * scale, 128)
    ctx.restore()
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
    const move = fx.step(dt)
    if (!move) return
    const combo = run.combo
    const result = step(run, move)
    run = result.run
    for (const event of result.events) {
      if (event.type === 'catch') {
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
      } else {
        sfx(event.type === 'burn' ? 'boom' : 'hurt')
        buzz(50)
        fx.shake(event.type === 'burn' ? 0.8 : 0.4)
        if (event.type === 'burn') fx.burst(event.x, H - 70, ['#ff7a3a', '#ffd23f', '#5a3a4a'], { count: 26, speed: 260 })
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
