import { icon } from '../icons.ts'
import { buzz, comboNote, sfx } from '../game/audio.ts'
import { Fx } from '../fx.ts'
import { mountShell, sharpCanvas } from '../shell.ts'
import { COLS, ROWS, pace, startRun, step, turn, type Cell, type Dir } from './game.ts'
import { loadSnake, saveSnake } from './storage.ts'
import './play.css'

const W = 330
const H = 480
const CELL = W / COLS
const KEYS: Record<string, Dir> = {
  ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right',
  w: 'up', s: 'down', a: 'left', d: 'right',
}

export function mountSnake(root: HTMLElement) {
  const loaded = loadSnake()
  let run = loaded.saved ?? startRun()
  let record = loaded.best
  let previousBest = loaded.best
  let wait = 0
  let previous: Cell[] = run.snake

  const shell = mountShell(root, {
    id: 'snake',
    name: 'Garden Snake',
    body: `
      <div class="snake-stats">
        <span>${icon('trophy')} <b data-best></b></span>
        <strong data-score></strong>
        <span>Length <b data-length></b></span>
      </div>
      <canvas aria-label="Garden. Swipe or use the arrows to steer."></canvas>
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
    shell.get('.hint').textContent = run.live ? 'Eat the berries. Avoid the wall and your tail.'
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
    for (let y = 0; y < ROWS; y++) {
      for (let x = 0; x < COLS; x++) {
        ctx.fillStyle = (x + y) % 2 ? '#c5e6ae' : '#d7f0c4'
        ctx.fillRect(x * CELL, y * CELL, CELL + 0.5, CELL + 0.5)
      }
    }
    const foodX = (run.food.x + 0.5) * CELL
    const foodY = (run.food.y + 0.5) * CELL
    ctx.fillStyle = '#e23d4a'
    ctx.beginPath()
    ctx.arc(foodX, foodY + 1, CELL * 0.3, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = '#ff9aa2'
    ctx.beginPath()
    ctx.arc(foodX - 3, foodY - 2, 2.4, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = '#3f8f46'
    ctx.fillRect(foodX - 2, foodY - CELL * 0.4, 4, 7)

    // Slide each segment from where it was so the snake glides between steps.
    const t = run.live && !shell.reduce ? Math.min(1, wait / pace(run)) : 1
    const points = run.snake.map((part, i) => {
      const from = previous[i] ?? previous[previous.length - 1] ?? part
      return { x: (from.x + (part.x - from.x) * t + 0.5) * CELL, y: (from.y + (part.y - from.y) * t + 0.5) * CELL }
    })
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
    for (const [color, width] of [['#2f7a45', CELL - 5], ['#49a35c', CELL - 10]] as const) {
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
    ctx.fillStyle = '#2f7a45'
    ctx.beginPath()
    ctx.arc(1, 0, CELL / 2 - 1, 0, Math.PI * 2)
    ctx.fill()
    for (const side of [-1, 1]) {
      ctx.fillStyle = '#fff'
      ctx.beginPath()
      ctx.arc(5, side * 5.5, 3.8, 0, Math.PI * 2)
      ctx.fill()
      ctx.fillStyle = '#16351f'
      ctx.beginPath()
      ctx.arc(6.2, side * 5.5, 1.9, 0, Math.PI * 2)
      ctx.fill()
    }
    ctx.restore()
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
