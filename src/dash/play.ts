import { icon } from '../icons.ts'
import { buzz, sfx } from '../game/audio.ts'
import { Fx, ease } from '../fx.ts'
import { mountShell, sharpCanvas } from '../shell.ts'
import { LANES, startRun, steer, step } from './game.ts'
import { loadDash, saveDash } from './storage.ts'
import './play.css'

const W = 360
const H = 520
const LANE_W = W / LANES
const RIDER_Y = 448

export function mountDash(root: HTMLElement) {
  const loaded = loadDash()
  let run = loaded.saved ?? startRun()
  let record = loaded.best
  let previousBest = loaded.best
  let savedAt = 0
  let shownX = (run.lane + 0.5) * LANE_W

  const shell = mountShell(root, {
    id: 'dash',
    name: 'Lane Dash',
    countdown: true,
    body: `
      <div class="dash-stats">
        <span class="hearts"></span>
        <strong data-score></strong>
        <span>${icon('trophy')} <b data-best></b></span>
      </div>
      <canvas aria-label="Three lanes. Tap a side or use the arrows to dodge."></canvas>
      <p class="hint">Tap left or right to change lanes.</p>`,
    isOver: () => run.over,
    score: () => run.score,
    previousBest: () => previousBest,
    summary: () => `${run.score.toLocaleString()} points · Best ${record.toLocaleString()}`,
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
      if (!dir) return
      event.preventDefault()
      turn(dir)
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

  function draw() {
    fx.begin(ctx)
    ctx.fillStyle = '#243018'
    ctx.fillRect(-20, -20, W + 40, H + 40)
    for (let lane = 0; lane < LANES; lane++) {
      ctx.fillStyle = lane % 2 ? '#314422' : '#2b3c1d'
      ctx.fillRect(lane * LANE_W, -20, LANE_W, H + 40)
    }
    // Dashes sit between lanes and scroll with the road.
    ctx.fillStyle = '#d7e7b0'
    for (let edge = 1; edge < LANES; edge++) {
      for (let y = (run.distance % 64) - 64; y < H; y += 64) ctx.fillRect(edge * LANE_W - 2, y, 4, 34)
    }
    for (const rock of run.rocks) {
      const x = rock.lane * LANE_W + 28
      ctx.fillStyle = '#8f5a33'
      ctx.beginPath()
      ctx.roundRect(x, rock.y + 4, 64, 36, 12)
      ctx.fill()
      ctx.fillStyle = '#c9844f'
      ctx.beginPath()
      ctx.roundRect(x, rock.y, 64, 34, 12)
      ctx.fill()
      ctx.fillStyle = '#e3a673'
      ctx.beginPath()
      ctx.roundRect(x + 9, rock.y + 6, 24, 7, 4)
      ctx.fill()
    }
    ctx.save()
    ctx.translate(shownX, RIDER_Y + 24)
    ctx.rotate(((run.lane + 0.5) * LANE_W - shownX) / LANE_W * 0.4)
    ctx.fillStyle = '#ffe08a'
    ctx.beginPath()
    ctx.roundRect(-24, -24, 48, 48, 14)
    ctx.fill()
    ctx.fillStyle = '#3a2a48'
    ctx.beginPath()
    ctx.arc(-8, -6, 3, 0, Math.PI * 2)
    ctx.arc(8, -6, 3, 0, Math.PI * 2)
    ctx.fill()
    ctx.restore()
    fx.end(ctx)
  }

  canvas.onpointerdown = event => {
    if (!event.isPrimary) return
    const box = canvas.getBoundingClientRect()
    turn(event.clientX < box.left + box.width / 2 ? -1 : 1)
  }

  shell.loop((dt, now) => {
    const target = (run.lane + 0.5) * LANE_W
    shownX = shell.reduce ? target : ease(shownX, target, dt, 20)
    const move = fx.step(dt)
    if (!move) return
    const result = step(run, move)
    run = result.run
    if (result.event === 'hit') {
      sfx('hurt')
      buzz(60)
      fx.shake(0.7)
      fx.burst(shownX, RIDER_Y, ['#c9844f', '#ffe08a'], { count: 18, speed: 220 })
      fx.hitStop(0.08)
      persist()
      shell.say(`${run.lives} lives left.`)
      if (run.over) shell.showMenu()
    } else {
      hud()
      if (now - savedAt > 800) {
        savedAt = now
        saveDash(run)
      }
    }
  }, draw)
  hud()
  shell.start()
  return shell
}
