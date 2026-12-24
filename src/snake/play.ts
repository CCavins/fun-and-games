import { icon } from '../icons.ts'
import { buzz, comboNote, sfx } from '../game/audio.ts'
import { Fx } from '../fx.ts'
import { drawItem, loadItems } from '../art.ts'
import { mountShell, sharpCanvas } from '../shell.ts'
import { CHAIN_STEPS, COLS, ROWS, chainMultiplier, gardenOf, pace, startRun, step, turn, type Cell, type Dir } from './game.ts'
import { loadSnake, saveSnake } from './storage.ts'
import './play.css'

const W = 330
const H = 480
const CELL = W / COLS
const KEYS: Record<string, Dir> = {
  ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right',
  w: 'up', s: 'down', a: 'left', d: 'right',
}

const GROUND = [['#c5e6ae', '#d7f0c4'], ['#f0dfae', '#f8ecc8'], ['#bfe3e0', '#d5f1ee'], ['#e9c9df', '#f6dfef'], ['#c9cdf0', '#dee1fa']]
const TREATS = { gold: ['snake2', 'Golden!'], slow: ['snake3', 'Slow down'], shrink: ['snake4', 'Shorter!'] } as const

export async function mountSnake(root: HTMLElement) {
  const atlas = await loadItems()
  const loaded = loadSnake()
  let run = loaded.saved ?? startRun()
  let record = loaded.best
  let previousBest = loaded.best
  let wait = 0
  let clock = 0
  let previous: Cell[] = run.snake

  const shell = mountShell(root, {
    id: 'snake',
    name: 'Garden Snake',
    body: `
      <div class="hud-row snake-stats">
        <span>${icon('trophy')} <b data-best></b></span>
        <strong data-score></strong>
        <span>Length <b data-length></b></span>
      </div>
      <div class="fit">
        <canvas aria-label="Garden. Swipe or use the arrows to steer."></canvas>
      </div>
      <div class="steer" aria-label="Steer">
        <button data-dir="up" aria-label="Up">▲</button>
        <button data-dir="left" aria-label="Left">◀</button>
        <button data-dir="down" aria-label="Down">▼</button>
        <button data-dir="right" aria-label="Right">▶</button>
      </div>
      <p class="hint"></p>`,
    isOver: () => run.over,
    score: () => run.score,
    previousBest: () => previousBest,
    summary: () => `${run.score.toLocaleString()} points · Length ${run.snake.length} · Best ${record.toLocaleString()}`,
    onPause() {
      run = { ...run, nextDir: run.dir, queued: undefined, live: false }
      previous = run.snake
      wait = 0
    },
    save: persist,
    restart() {
      previousBest = record
      run = startRun()
      previous = run.snake
      wait = 0
      fx.clear()
      persist()
    },
    onKey(event) {
      const dir = KEYS[event.key]
      if (!dir) return
      event.preventDefault()
      steer(dir)
    },
  })
  const fx = new Fx(shell.reduce)
  const canvas = shell.get<HTMLCanvasElement>('canvas')
  const ctx = sharpCanvas(canvas, W, H)

  function hud() {
    shell.get('[data-score]').textContent = run.score.toLocaleString()
    shell.get('[data-best]').textContent = record.toLocaleString()
    shell.get('[data-length]').textContent = String(run.snake.length)
    shell.get('.hint').textContent = run.live ? 'Eat quickly to build a chain'
      : `Swipe or tap an arrow to ${run.eaten ? 'continue' : 'start'}.`
  }

  function persist() {
    record = saveSnake(run).best
    hud()
  }

  function steer(dir: Dir) {
    if (!shell.playing()) return
    const before = run
    run = turn(run, dir)
    if (!before.live && run.live) {
      wait = 0
      previous = run.snake
      sfx('slide')
      hud()
    }
  }

  function draw() {
    fx.begin(ctx)
    const ground = GROUND[gardenOf(run.eaten) % GROUND.length]
    for (let y = 0; y < ROWS; y++) {
      for (let x = 0; x < COLS; x++) {
        ctx.fillStyle = ground[(x + y) % 2]
        ctx.fillRect(x * CELL, y * CELL, CELL + 0.5, CELL + 0.5)
      }
    }
    const bob = shell.reduce ? 0 : Math.sin(clock * 5) * 1.5
    for (const stone of run.stones) drawItem(ctx, atlas, 'snake5', (stone.x + 0.5) * CELL, (stone.y + 0.5) * CELL, CELL - 3)
    drawItem(ctx, atlas, 'snake1', (run.food.x + 0.5) * CELL, (run.food.y + 0.5) * CELL + bob, CELL - 4)
    // A treat blinks just before it goes.
    if (run.treat && (run.treat.left > 9 || run.treat.left % 2)) {
      const x = (run.treat.x + 0.5) * CELL
      const y = (run.treat.y + 0.5) * CELL
      ctx.fillStyle = '#ffffff77'
      ctx.beginPath()
      ctx.arc(x, y, CELL * 0.52 + bob, 0, Math.PI * 2)
      ctx.fill()
      drawItem(ctx, atlas, TREATS[run.treat.kind][0], x, y, CELL - 3)
    }

    // Slide each segment from where it was so the snake glides between steps.
    const t = run.live && !shell.reduce ? Math.min(1, wait / pace(run)) : 1
    const points = run.snake.map((part, i) => {
      const from = previous[i] ?? previous[previous.length - 1] ?? part
      return { x: (from.x + (part.x - from.x) * t + 0.5) * CELL, y: (from.y + (part.y - from.y) * t + 0.5) * CELL }
    })
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
    for (const [color, width] of [['#2f7a45', CELL - 6], [run.slow ? '#5cb8d8' : '#5fbe5a', CELL - 11]] as const) {
      ctx.strokeStyle = color
      ctx.lineWidth = width
      ctx.beginPath()
      points.forEach((p, i) => i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y))
      ctx.stroke()
    }
    const head = points[0]
    ctx.save()
    ctx.translate(head.x, head.y)
    ctx.rotate({ right: 0, down: Math.PI / 2, left: Math.PI, up: -Math.PI / 2 }[run.dir])
    // Flip rather than turn upside down when heading left.
    if (run.dir === 'left') ctx.scale(1, -1)
    drawItem(ctx, atlas, 'snake0', 2, 0, CELL + 3)
    ctx.restore()
    if (run.chain >= 3 && run.live) {
      ctx.font = '900 20px "Outfit Variable", sans-serif'
      ctx.textAlign = 'right'
      ctx.fillStyle = '#b4531a'
      ctx.fillText(`×${chainMultiplier(run.chain)}`, W - 10, 24)
      ctx.fillStyle = '#b4531a55'
      ctx.fillRect(W - 50, 30, 40 * Math.max(0, 1 - run.since / CHAIN_STEPS), 4)
    }
    fx.end(ctx)
  }

  // Turn as soon as the swipe is clear, then track the next one from there.
  let from: { x: number; y: number } | null = null
  canvas.onpointerdown = event => {
    if (!event.isPrimary) return
    canvas.setPointerCapture(event.pointerId)
    from = { x: event.clientX, y: event.clientY }
  }
  canvas.onpointermove = event => {
    if (!from) return
    const dx = event.clientX - from.x
    const dy = event.clientY - from.y
    if (Math.hypot(dx, dy) < 22) return
    from = { x: event.clientX, y: event.clientY }
    steer(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up'))
  }
  canvas.onpointerup = canvas.onpointercancel = () => { from = null }
  for (const button of shell.main.querySelectorAll<HTMLButtonElement>('[data-dir]')) {
    button.onpointerdown = () => steer(button.dataset.dir as Dir)
    button.onclick = event => { if (event.detail === 0) steer(button.dataset.dir as Dir) }
  }

  shell.loop(dt => {
    clock += dt
    fx.step(dt)
    if (!run.live) return
    wait += dt * 1000
    while (run.live && wait >= pace(run)) {
      wait -= pace(run)
      const before = run
      const result = step(run)
      previous = before.snake
      run = result.run
      if (result.event === 'eat') {
        const x = (before.food.x + 0.5) * CELL
        const y = (before.food.y + 0.5) * CELL
        comboNote(run.eaten % 10)
        buzz(10)
        fx.burst(x, y, ['#e23d4a', '#ff9aa2'], { count: 10, speed: 110 })
        fx.float(x, y - 10, `+${run.score - before.score}`, '#fff')
        shell.say(`Berry eaten. Length ${run.snake.length}.`)
        if (result.garden) {
          sfx('fanfare')
          fx.float(W / 2, H / 2, `Garden ${gardenOf(run.eaten) + 1}`, '#fff', 34)
        }
        persist()
      } else if (result.event === 'gold' || result.event === 'slow' || result.event === 'shrink') {
        const head = { x: (run.snake[0].x + 0.5) * CELL, y: (run.snake[0].y + 0.5) * CELL }
        sfx(result.event === 'gold' ? 'coin' : 'power')
        fx.ring(head.x, head.y, '#ffd23f', 46)
        fx.burst(head.x, head.y, ['#ffd23f', '#fff'], { count: 16 })
        fx.float(Math.max(50, Math.min(W - 50, head.x)), head.y - 14, `${TREATS[result.event][1]} +${run.score - before.score}`, '#fff', 18)
        persist()
      } else if (result.event === 'crash') {
        sfx('hurt')
        buzz(80)
        shell.say(`Run over. Length ${run.snake.length}.`)
      }
      if (run.over) shell.showMenu()
    }
  }, draw)
  hud()
  shell.start()
  return shell
}
