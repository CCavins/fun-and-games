import { buzz, sfx } from '../game/audio.ts'
import { Fx } from '../fx.ts'
import { mountShell, sharpCanvas } from '../shell.ts'
import { loadAtlas } from '../sprites.ts'
import frames from './atlas.json'
import atlasUrl from './atlas.webp'
import meadowUrl from './meadow.webp'
import { isDaily } from '../slot.ts'
import {
  DIFFICULTIES, DIFFICULTY_IDS, SIZES, SIZE_IDS, chord, dig, flag, hint, left, neighbors, setupName, startRun, tick,
  type DifficultyId, type Event, type SizeId,
} from './game.ts'
import { drawBoard, viewOf } from './render.ts'
import { loadSweep, recordTime, saveFair, saveSweep, timeKey, type Setup } from './storage.ts'
import './play.css'

/** How long a finger rests before it plants a flag. */
const HOLD_MS = 350
const MAX_CELL = 60

const clock = (seconds: number) => {
  const whole = Math.floor(seconds)
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`
}

export async function mountSweep(root: HTMLElement) {
  const atlas = await loadAtlas(atlasUrl, frames)
  const loaded = loadSweep()
  let setup: Setup = isDaily()
    ? { size: 'medium', difficulty: 'normal' }
    : { size: loaded.saved?.size ?? loaded.size, difficulty: loaded.saved?.difficulty ?? loaded.difficulty }
  let fair = isDaily() || loaded.fair
  let run = loaded.saved ?? startRun(setup.size, setup.difficulty, fair)
  let record = loaded.best
  let previousBest = loaded.best
  let flagging = false
  let cursor = -1
  let hinted = -1
  let cell = 36
  /** A size chosen by pinching, or zero to let the screen decide. */
  let zoom = 0
  let panX = 0
  let panY = 0
  let ending = 0
  let savedAt = 0
  let newTime = false
  const born = new Map<number, number>()

  const shell = mountShell(root, {
    id: 'sweep',
    name: 'Burrow Sweep',
    body: `
      <div class="hud-row sweep-stats">
        <span data-left></span>
        <strong data-score></strong>
        <span data-time></span>
      </div>
      <div class="field">
        <canvas aria-label="The meadow. Tap to dig, hold or use Flag to mark a bomb. Drag to move and pinch to zoom."></canvas>
        <p class="banner-note" data-banner hidden></p>
      </div>
      <div class="sweep-tools">
        <button data-mode="dig" class="on">Dig</button>
        <button data-mode="flag">Flag</button>
        <button data-hint>Hint</button>
        <button data-settings${isDaily() ? ' hidden' : ''}>Small · Normal</button>
      </div>
      <div class="sweep-sheet" data-sheet hidden>
        <div class="sweep-card" role="dialog" aria-labelledby="sweep-sheet-title">
          <h2 id="sweep-sheet-title" data-setup>Small · Normal</h2>
          <p data-record></p>
          <p>Board size</p>
          <div class="sweep-levels" role="group" aria-label="Board size">
            ${SIZE_IDS.map(id => `<button data-size="${id}">${SIZES[id].name}</button>`).join('')}
          </div>
          <p>Difficulty</p>
          <div class="sweep-levels" role="group" aria-label="Difficulty">
            ${DIFFICULTY_IDS.map(id => `<button data-difficulty="${id}">${DIFFICULTIES[id].name}</button>`).join('')}
          </div>
          <button type="button" data-fair></button>
          <button type="button" class="go" data-close>Done</button>
        </div>
      </div>
      <div class="sweep-sheet" data-ask hidden>
        <div class="sweep-card" role="dialog" aria-labelledby="sweep-ask-title">
          <h2 id="sweep-ask-title">Start a new board?</h2>
          <p>Changing the board ends the game you are playing.</p>
          <button type="button" data-keep>Keep playing</button>
          <button type="button" class="go" data-change>Start new board</button>
        </div>
      </div>
      <p class="sweep-keys">Arrows move · Space digs · F flags · H hints · Right click flags</p>`,
    isOver: () => run.over,
    score: () => run.score,
    previousBest: () => previousBest,
    overTitle: () => run.won ? 'Meadow cleared!' : 'Boom!',
    summary: () => `${run.score.toLocaleString()} points · ${clock(run.time)}${newTime ? ' (best time!)' : ''} · ${setupName(run.size, run.difficulty)} · Best ${record.toLocaleString()}`,
    save: persist,
    onPause() {
      window.clearTimeout(ending)
      cancelHold()
      fingers.clear()
      pinch = null
    },
    restart() {
      previousBest = record
      reset()
      persist()
    },
    onKey(event) {
      if (overlayOpen()) return
      const key = event.key.toLowerCase()
      if (key === 'f') {
        event.preventDefault()
        if (cursor >= 0) plant(cursor)
        return
      }
      if (key === 'h') {
        event.preventDefault()
        askHint()
        return
      }
      if (key === ' ' || key === 'enter') {
        event.preventDefault()
        if (cursor >= 0) act(cursor)
        return
      }
      const step = key === 'arrowleft' || key === 'a' ? -1 : key === 'arrowright' || key === 'd' ? 1 : key === 'arrowup' || key === 'w' ? -run.cols : key === 'arrowdown' || key === 's' ? run.cols : 0
      if (!step) return
      event.preventDefault()
      const next = (cursor < 0 ? 0 : cursor) + step
      if (next >= 0 && next < run.cells.length) {
        cursor = next
        reveal(cursor)
      }
    },
  })
  shell.main.style.setProperty('--meadow', `url(${meadowUrl})`)
  const fx = new Fx(shell.reduce)
  const canvas = shell.get<HTMLCanvasElement>('canvas')
  const field = shell.get('.field')
  let ctx = canvas.getContext('2d')!

  function reset() {
    run = startRun(setup.size, setup.difficulty, fair)
    cursor = hinted = -1
    panX = panY = zoom = 0
    newTime = false
    born.clear()
    fx.clear()
    fit()
  }

  /** The smallest cell shows the whole board at once. */
  function smallest(): number {
    const box = field.getBoundingClientRect()
    return Math.max(16, Math.floor(Math.min((box.width - 8) / run.cols, (box.height - 8) / run.rows)))
  }

  function fit() {
    const whole = smallest()
    cell = zoom ? Math.max(Math.min(zoom, MAX_CELL), Math.min(whole, 48)) : whole >= 34 ? Math.min(48, whole) : 34
    const view = viewOf(run, cell)
    canvas.style.scale = '1'
    canvas.style.width = `${view.width}px`
    canvas.style.height = `${view.height}px`
    ctx = sharpCanvas(canvas, view.width, view.height)
    clampPan()
    place()
    draw()
  }

  function clampPan() {
    const box = field.getBoundingClientRect()
    const view = viewOf(run, cell)
    panX = view.width <= box.width ? (box.width - view.width) / 2 : Math.min(0, Math.max(box.width - view.width, panX))
    panY = view.height <= box.height ? (box.height - view.height) / 2 : Math.min(0, Math.max(box.height - view.height, panY))
  }

  function place() {
    canvas.style.translate = `${panX}px ${panY}px`
  }

  /** Slide the board so that a tile chosen for the player is on screen. */
  function reveal(index: number) {
    const box = field.getBoundingClientRect()
    const x = (index % run.cols) * cell
    const y = Math.floor(index / run.cols) * cell
    panX = Math.min(-x + box.width - cell - 8, Math.max(-x + 8, panX))
    panY = Math.min(-y + box.height - cell - 8, Math.max(-y + 8, panY))
    clampPan()
    place()
  }

  function act(index: number) {
    if (!shell.playing()) return
    cursor = index
    const item = run.cells[index]
    if (!item) return
    if (flagging) react(item.open ? chord(run, index) : flag(run, index))
    else if (item.open) react(chord(run, index))
    else react(dig(run, index))
  }

  function plant(index: number) {
    if (!shell.playing()) return
    react(flag(run, index))
  }

  function askHint() {
    if (!shell.playing() || overlayOpen()) return
    const index = hint(run)
    if (index === null) {
      sfx('deny')
      banner('No tile is certain. Trust your luck!')
      return
    }
    hinted = index
    reveal(index)
    sfx('flip')
    hud()
  }

  // One finger taps, holds or drags. Two fingers zoom.
  const fingers = new Map<number, { x: number; y: number }>()
  let hold: { id: number; index: number; x: number; y: number; panX: number; panY: number; at: number; timer: number; slop: number; moved: boolean; flagged: boolean } | null = null
  let pinch: { gap: number; cell: number; col: number; row: number; next: number } | null = null
  let touching = false

  function cancelHold() {
    if (hold) window.clearTimeout(hold.timer)
    hold = null
  }

  const indexAt = (clientX: number, clientY: number) => {
    const rect = canvas.getBoundingClientRect()
    const x = Math.floor((clientX - rect.left) / rect.width * run.cols)
    const y = Math.floor((clientY - rect.top) / rect.height * run.rows)
    if (x < 0 || y < 0 || x >= run.cols || y >= run.rows) return -1
    return y * run.cols + x
  }

  const spread = () => {
    const [a, b] = [...fingers.values()]
    const box = field.getBoundingClientRect()
    return { gap: Math.max(1, Math.hypot(a!.x - b!.x, a!.y - b!.y)), x: (a!.x + b!.x) / 2 - box.left, y: (a!.y + b!.y) / 2 - box.top }
  }

  field.onpointerdown = event => {
    touching = event.pointerType !== 'mouse'
    if (event.button > 0 || !shell.playing() || overlayOpen()) return
    fingers.set(event.pointerId, { x: event.clientX, y: event.clientY })
    try { field.setPointerCapture(event.pointerId) } catch { /* A synthetic pointer cannot be captured. */ }
    if (fingers.size === 2) {
      cancelHold()
      const start = spread()
      pinch = { gap: start.gap, cell, col: (start.x - panX) / cell, row: (start.y - panY) / cell, next: cell }
      return
    }
    if (fingers.size > 2) return
    const index = indexAt(event.clientX, event.clientY)
    hold = { id: event.pointerId, index, x: event.clientX, y: event.clientY, panX, panY, at: performance.now(), timer: 0, slop: touching ? 12 : 5, moved: false, flagged: false }
    hold.timer = window.setTimeout(() => {
      if (!hold || hold.moved || hold.index < 0 || run.cells[hold.index]!.open) return
      hold.flagged = true
      plant(hold.index)
      buzz(12)
    }, HOLD_MS)
  }

  field.onpointermove = event => {
    if (!fingers.has(event.pointerId)) return
    fingers.set(event.pointerId, { x: event.clientX, y: event.clientY })
    if (pinch) {
      if (fingers.size < 2) return
      const now = spread()
      pinch.next = Math.round(Math.max(Math.min(smallest(), 48), Math.min(MAX_CELL, pinch.cell * now.gap / pinch.gap)))
      // Stretch the picture while the fingers move, and redraw it sharply once they lift.
      panX = now.x - pinch.col * pinch.next
      panY = now.y - pinch.row * pinch.next
      canvas.style.scale = String(pinch.next / cell)
      place()
      return
    }
    if (!hold || hold.id !== event.pointerId) return
    const dx = event.clientX - hold.x
    const dy = event.clientY - hold.y
    if (!hold.moved && Math.hypot(dx, dy) < hold.slop) return
    hold.moved = true
    window.clearTimeout(hold.timer)
    panX = hold.panX + dx
    panY = hold.panY + dy
    clampPan()
    place()
  }

  function lift(event: PointerEvent, tapped: boolean) {
    if (!fingers.delete(event.pointerId)) return
    if (pinch) {
      // The finger left behind after zooming must not dig.
      if (!fingers.size) pinch = null
      else if (fingers.size === 1) {
        zoom = cell = pinch.next
        fit()
      }
      return
    }
    if (!hold || hold.id !== event.pointerId) return
    const done = hold
    cancelHold()
    if (tapped && !done.moved && !done.flagged && done.index >= 0) act(done.index)
  }
  field.onpointerup = event => lift(event, true)
  field.onpointercancel = event => lift(event, false)

  // A right click flags. A long press on a phone also asks for a menu, and the hold timer has that covered.
  field.oncontextmenu = event => {
    event.preventDefault()
    if (touching) return
    const index = indexAt(event.clientX, event.clientY)
    if (index >= 0) plant(index)
  }

  const sheet = shell.get<HTMLElement>('[data-sheet]')
  const ask = shell.get<HTMLElement>('[data-ask]')
  let pending: { setup: Setup; fair: boolean } | null = null
  const overlayOpen = () => !sheet.hidden || !ask.hidden
  const started = () => !run.over && (run.planted || run.flags > 0)
  function apply(next: Setup, nextFair: boolean) {
    setup = next
    fair = nextFair
    saveFair(fair)
    reset()
    persist()
    paintLevels()
    if (viewOf(run, cell).width > field.clientWidth) banner('Pinch to zoom, drag to move')
  }
  function request(next: Setup, nextFair = fair) {
    if (next.size === setup.size && next.difficulty === setup.difficulty && nextFair === fair) return
    if (!started()) {
      apply(next, nextFair)
      return
    }
    pending = { setup: next, fair: nextFair }
    sheet.hidden = true
    ask.hidden = false
  }
  shell.get('[data-settings]').onclick = () => {
    if (!shell.playing()) return
    paintLevels()
    sheet.hidden = false
  }
  shell.get('[data-close]').onclick = () => { sheet.hidden = true }
  shell.get('[data-fair]').onclick = () => request(setup, !fair)
  sheet.onclick = event => { if (event.target === sheet) sheet.hidden = true }
  shell.get('[data-keep]').onclick = () => {
    pending = null
    ask.hidden = true
    paintLevels()
  }
  shell.get('[data-change]').onclick = () => {
    const next = pending
    pending = null
    ask.hidden = true
    if (next) apply(next.setup, next.fair)
  }
  for (const button of shell.main.querySelectorAll<HTMLButtonElement>('[data-size]')) {
    button.onclick = () => request({ size: button.dataset.size as SizeId, difficulty: setup.difficulty })
  }
  for (const button of shell.main.querySelectorAll<HTMLButtonElement>('[data-difficulty]')) {
    button.onclick = () => request({ size: setup.size, difficulty: button.dataset.difficulty as DifficultyId })
  }
  for (const button of shell.main.querySelectorAll<HTMLButtonElement>('[data-mode]')) {
    button.onclick = () => {
      flagging = button.dataset.mode === 'flag'
      for (const other of shell.main.querySelectorAll<HTMLElement>('[data-mode]')) other.classList.toggle('on', other === button)
      sfx('flip')
    }
  }
  shell.get('[data-hint]').onclick = askHint

  function paintLevels() {
    for (const button of shell.main.querySelectorAll<HTMLElement>('[data-size]')) button.classList.toggle('on', button.dataset.size === setup.size)
    for (const button of shell.main.querySelectorAll<HTMLElement>('[data-difficulty]')) button.classList.toggle('on', button.dataset.difficulty === setup.difficulty)
    const label = setupName(setup.size, setup.difficulty)
    shell.get('[data-settings]').textContent = label
    shell.get('[data-setup]').textContent = label
    const best = loadSweep().times[timeKey(setup)]
    shell.get('[data-record]').textContent = best ? `Best time ${clock(best)}` : 'No best time yet'
    shell.get('[data-fair]').textContent = `No guessing: ${fair ? 'On' : 'Off'}`
  }

  function hud() {
    const text = (selector: string, value: string) => {
      const element = shell.get(selector)
      if (element.textContent !== value) element.textContent = value
    }
    text('[data-left]', `${left(run)} left`)
    text('[data-score]', run.score.toLocaleString())
    text('[data-time]', clock(run.time))
  }

  function persist() {
    record = saveSweep(run.over ? null : run, setup).best
    hud()
  }

  let bannerTimer = 0
  function banner(message: string) {
    const element = shell.get('[data-banner]')
    element.textContent = message
    element.hidden = false
    shell.say(message)
    window.clearTimeout(bannerTimer)
    bannerTimer = window.setTimeout(() => { element.hidden = true }, 1600)
  }

  /** Tiles appear in a ripple that spreads from where the player touched. */
  function ripple(from: number, tiles: number[], pace: number) {
    if (shell.reduce) return
    const now = performance.now()
    for (const i of tiles) born.set(i, now + Math.hypot(i % run.cols - from % run.cols, Math.floor(i / run.cols) - Math.floor(from / run.cols)) * pace)
  }

  const centre = (i: number) => [((i % run.cols) + 0.5) * cell, (Math.floor(i / run.cols) + 0.5) * cell] as const

  function react(events: Event[]) {
    for (const event of events) {
      if (event.type === 'deny') sfx('deny')
      else if (event.type === 'flag') {
        sfx('place')
        ripple(event.index, [event.index], 0)
      } else if (event.type === 'dig' || event.type === 'chord') {
        hinted = -1
        sfx(event.opened.length > 6 ? 'slide' : 'flip')
        ripple(event.index, event.opened, 28)
        fx.burst(...centre(event.index), ['#d7f5a2', '#fff'], { count: 8, speed: 70 })
      } else if (event.type === 'boom') {
        sfx('boom')
        buzz(80)
        fx.shake(0.45)
        ripple(event.index, run.cells.flatMap((item, i) => item.mine ? [i] : []), 60)
        fx.burst(...centre(event.index), ['#ffb14a', '#fff', '#5a4638'], { count: 22, speed: 160 })
        persist()
        ending = window.setTimeout(shell.showMenu, shell.reduce ? 200 : 1400)
      } else if (event.type === 'win') {
        sfx('fanfare')
        buzz([30, 40, 30])
        for (const i of run.cells.flatMap((item, i) => item.mine && neighbors(run, i).length ? [i] : []).slice(0, 14)) fx.burst(...centre(i), ['#ffe08a', '#d7f5a2', '#fff', '#ff8fc2'], { count: 10, speed: 170 })
        newTime = recordTime(run)
        record = saveSweep(null, setup, true).best
        banner(newTime ? `Best time ${clock(run.time)}!` : `Cleared! +${event.bonus.toLocaleString()}`)
        ending = window.setTimeout(shell.showMenu, shell.reduce ? 200 : 1400)
      }
    }
    hud()
  }

  function draw() {
    const view = viewOf(run, cell)
    const now = performance.now()
    fx.begin(ctx)
    drawBoard(ctx, atlas, run, view, {
      cursor, flagging, born, now, hint: hinted,
      hold: hold && !hold.moved && !hold.flagged && run.cells[hold.index]?.open === false ? { index: hold.index, progress: (now - hold.at) / HOLD_MS } : null,
    })
    fx.end(ctx)
  }

  const resize = () => fit()
  window.addEventListener('resize', resize)
  shell.onDestroy(() => {
    cancelHold()
    window.clearTimeout(ending)
    window.clearTimeout(bannerTimer)
    window.removeEventListener('resize', resize)
  })

  shell.loop(dt => {
    tick(run, dt)
    fx.step(dt)
    hud()
    if (!run.over && performance.now() - savedAt > 800) {
      savedAt = performance.now()
      saveSweep(run, setup)
    }
  }, draw)

  fit()
  paintLevels()
  hud()
  shell.start()
  requestAnimationFrame(fit)
  return shell
}
