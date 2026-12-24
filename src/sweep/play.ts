import { buzz, sfx } from '../game/audio.ts'
import { Fx } from '../fx.ts'
import { mountShell, sharpCanvas } from '../shell.ts'
import { loadAtlas } from '../sprites.ts'
import frames from './atlas.json'
import atlasUrl from './atlas.webp'
import meadowUrl from './meadow.webp'
import { isDaily } from '../slot.ts'
import { DIFFICULTIES, DIFFICULTY_IDS, SIZES, SIZE_IDS, chord, dig, flag, left, setupName, startRun, tick, type DifficultyId, type Event, type SizeId } from './game.ts'
import { drawBoard, viewOf } from './render.ts'
import { loadSweep, saveSweep, type Setup } from './storage.ts'
import './play.css'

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
  let run = loaded.saved ?? startRun(setup.size, setup.difficulty)
  let record = loaded.best
  let previousBest = loaded.best
  let flagging = false
  let cursor = -1
  let cell = 36
  let panX = 0
  let panY = 0
  let ending = 0
  let savedAt = 0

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
        <canvas aria-label="The meadow. Tap to dig, hold or use Flag to mark a bomb. Drag to pan a large board."></canvas>
        <p class="banner-note" data-banner hidden></p>
      </div>
      <div class="sweep-tools">
        <button data-mode="dig" class="on">Dig</button>
        <button data-mode="flag">Flag</button>
        <button data-settings${isDaily() ? ' hidden' : ''}>Small · Normal</button>
      </div>
      <div class="sweep-sheet" data-sheet hidden>
        <div class="sweep-card" role="dialog" aria-labelledby="sweep-sheet-title">
          <h2 id="sweep-sheet-title" data-setup>Small · Normal</h2>
          <p>Board size</p>
          <div class="sweep-levels" role="group" aria-label="Board size">
            ${SIZE_IDS.map(id => `<button data-size="${id}">${SIZES[id].name}</button>`).join('')}
          </div>
          <p>Difficulty</p>
          <div class="sweep-levels" role="group" aria-label="Difficulty">
            ${DIFFICULTY_IDS.map(id => `<button data-difficulty="${id}">${DIFFICULTIES[id].name}</button>`).join('')}
          </div>
          <button type="button" class="go" data-close>Done</button>
        </div>
      </div>
      <div class="sweep-sheet" data-ask hidden>
        <div class="sweep-card" role="dialog" aria-labelledby="sweep-ask-title">
          <h2 id="sweep-ask-title">Start a new board?</h2>
          <p>Changing the size or difficulty ends the game you are playing.</p>
          <button type="button" data-keep>Keep playing</button>
          <button type="button" class="go" data-change>Start new board</button>
        </div>
      </div>
      <p class="sweep-keys">Arrows move · Space digs · F flags · Right click flags</p>`,
    isOver: () => run.over,
    score: () => run.score,
    previousBest: () => previousBest,
    overTitle: () => run.won ? 'Meadow cleared!' : 'Boom!',
    summary: () => `${run.score.toLocaleString()} points · ${clock(run.time)} · ${setupName(run.size, run.difficulty)} · Best ${record.toLocaleString()}`,
    save: persist,
    onPause() {
      window.clearTimeout(ending)
      hold = null
    },
    restart() {
      previousBest = record
      run = startRun(setup.size, setup.difficulty)
      cursor = -1
      panX = panY = 0
      fx.clear()
      fit()
      persist()
    },
    onKey(event) {
      if (overlayOpen()) return
      const key = event.key.toLowerCase()
      if (key === 'f') {
        event.preventDefault()
        if (cursor >= 0) react(flag(run, cursor))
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
      if (next >= 0 && next < run.cells.length) cursor = next
    },
  })
  shell.main.style.setProperty('--meadow', `url(${meadowUrl})`)
  const fx = new Fx(shell.reduce)
  const canvas = shell.get<HTMLCanvasElement>('canvas')
  const field = shell.get('.field')
  let ctx = canvas.getContext('2d')!

  function fit() {
    const box = field.getBoundingClientRect()
    const fitCell = Math.floor(Math.min((box.width - 8) / run.cols, (box.height - 8) / run.rows))
    cell = fitCell >= 34 ? Math.min(48, fitCell) : 34
    const view = viewOf(run, cell)
    ctx = sharpCanvas(canvas, view.width, view.height)
    canvas.style.width = `${view.width}px`
    canvas.style.height = `${view.height}px`
    clampPan()
    place()
  }

  function clampPan() {
    const box = field.getBoundingClientRect()
    const view = viewOf(run, cell)
    const minX = Math.min(0, box.width - view.width)
    const minY = Math.min(0, box.height - view.height)
    panX = Math.min(0, Math.max(minX, panX))
    panY = Math.min(0, Math.max(minY, panY))
    if (view.width <= box.width) panX = (box.width - view.width) / 2
    else panX = Math.min(0, Math.max(box.width - view.width, panX))
    if (view.height <= box.height) panY = (box.height - view.height) / 2
    else panY = Math.min(0, Math.max(box.height - view.height, panY))
  }

  function place() {
    canvas.style.translate = `${panX}px ${panY}px`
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

  let hold: { index: number; x: number; y: number; panX: number; panY: number; timer: number; moved: boolean; flagged: boolean } | null = null
  const indexAt = (event: PointerEvent) => {
    const rect = canvas.getBoundingClientRect()
    const x = Math.floor((event.clientX - rect.left) / rect.width * run.cols)
    const y = Math.floor((event.clientY - rect.top) / rect.height * run.rows)
    if (x < 0 || y < 0 || x >= run.cols || y >= run.rows) return -1
    return y * run.cols + x
  }
  field.onpointerdown = event => {
    if (!shell.playing() || overlayOpen()) return
    const index = indexAt(event)
    hold = { index, x: event.clientX, y: event.clientY, panX, panY, timer: 0, moved: false, flagged: false }
    hold.timer = window.setTimeout(() => {
      if (!hold || hold.moved || hold.index < 0) return
      hold.flagged = true
      react(flag(run, hold.index))
      buzz(12)
    }, 380)
    try { field.setPointerCapture(event.pointerId) } catch { /* A synthetic pointer cannot be captured. */ }
  }
  field.onpointermove = event => {
    if (!hold) return
    const dx = event.clientX - hold.x
    const dy = event.clientY - hold.y
    if (!hold.moved && Math.hypot(dx, dy) < 10) return
    hold.moved = true
    window.clearTimeout(hold.timer)
    panX = hold.panX + dx
    panY = hold.panY + dy
    clampPan()
    place()
  }
  field.onpointerup = event => {
    if (!hold) return
    window.clearTimeout(hold.timer)
    if (!hold.moved && !hold.flagged && hold.index >= 0) act(hold.index)
    hold = null
    void event
  }
  field.onpointercancel = () => {
    if (hold) window.clearTimeout(hold.timer)
    hold = null
  }
  field.oncontextmenu = event => {
    event.preventDefault()
    if (!shell.playing()) return
    const index = indexAt(event as unknown as PointerEvent)
    if (index >= 0) react(flag(run, index))
  }

  const sheet = shell.get<HTMLElement>('[data-sheet]')
  const ask = shell.get<HTMLElement>('[data-ask]')
  let pending: Setup | null = null
  const overlayOpen = () => !sheet.hidden || !ask.hidden
  const started = () => !run.over && (run.planted || run.flags > 0)
  function apply(next: Setup) {
    setup = next
    run = startRun(setup.size, setup.difficulty)
    cursor = -1
    panX = panY = 0
    fx.clear()
    fit()
    persist()
    paintLevels()
    if (viewOf(run, cell).width > field.clientWidth) banner('Drag the board to see every tile')
  }
  function request(next: Setup) {
    if (next.size === setup.size && next.difficulty === setup.difficulty) return
    if (!started()) {
      apply(next)
      return
    }
    pending = next
    sheet.hidden = true
    ask.hidden = false
  }
  shell.get('[data-settings]').onclick = () => { sheet.hidden = false }
  shell.get('[data-close]').onclick = () => { sheet.hidden = true }
  sheet.onclick = event => { if (event.target === sheet) sheet.hidden = true }
  ask.querySelector('[data-keep]')!.addEventListener('click', () => {
    pending = null
    ask.hidden = true
    paintLevels()
  })
  ask.querySelector('[data-change]')!.addEventListener('click', () => {
    const next = pending
    pending = null
    ask.hidden = true
    if (next) apply(next)
  })
  for (const button of shell.main.querySelectorAll<HTMLButtonElement>('[data-size]')) {
    button.onclick = () => request({ size: button.dataset.size as SizeId, difficulty: setup.difficulty })
  }
  for (const button of shell.main.querySelectorAll<HTMLButtonElement>('[data-difficulty]')) {
    button.onclick = () => request({ size: setup.size, difficulty: button.dataset.difficulty as DifficultyId })
  }
  for (const button of shell.main.querySelectorAll<HTMLButtonElement>('[data-mode]')) {
    button.onclick = () => {
      flagging = button.dataset.mode === 'flag'
      paintLevels()
    }
  }

  function paintLevels() {
    const label = setupName(setup.size, setup.difficulty)
    for (const button of shell.main.querySelectorAll<HTMLButtonElement>('[data-size]')) button.classList.toggle('on', button.dataset.size === setup.size)
    for (const button of shell.main.querySelectorAll<HTMLButtonElement>('[data-difficulty]')) button.classList.toggle('on', button.dataset.difficulty === setup.difficulty)
    for (const button of shell.main.querySelectorAll<HTMLButtonElement>('[data-mode]')) button.classList.toggle('on', (button.dataset.mode === 'flag') === flagging)
    const settings = shell.main.querySelector<HTMLButtonElement>('[data-settings]')
    if (settings) settings.textContent = label
    shell.get('[data-setup]').textContent = label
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

  function react(events: Event[]) {
    for (const event of events) {
      if (event.type === 'deny') sfx('deny')
      else if (event.type === 'flag') {
        sfx('place')
        hud()
      } else if (event.type === 'dig' || event.type === 'chord') {
        sfx(event.opened.length > 6 ? 'slide' : 'flip')
        const i = event.index
        fx.burst(((i % run.cols) + 0.5) * cell, (Math.floor(i / run.cols) + 0.5) * cell, ['#d7f5a2', '#fff'], { count: 8, speed: 70 })
      } else if (event.type === 'boom') {
        sfx('boom')
        buzz(80)
        fx.shake(0.45)
        const i = event.index
        fx.burst(((i % run.cols) + 0.5) * cell, (Math.floor(i / run.cols) + 0.5) * cell, ['#ffb14a', '#fff', '#5a4638'], { count: 22, speed: 160 })
        persist()
        ending = window.setTimeout(shell.showMenu, shell.reduce ? 200 : 900)
      } else if (event.type === 'win') {
        sfx('fanfare')
        fx.burst(viewOf(run, cell).width / 2, viewOf(run, cell).height / 2, ['#ffe08a', '#d7f5a2', '#fff'], { count: 40, speed: 220 })
        banner(`Cleared! +${event.bonus.toLocaleString()}`)
        record = saveSweep(null, setup, true).best
        ending = window.setTimeout(shell.showMenu, shell.reduce ? 200 : 900)
      }
    }
    hud()
  }

  function draw() {
    const view = viewOf(run, cell)
    fx.begin(ctx)
    drawBoard(ctx, atlas, run, view, cursor, flagging)
    fx.end(ctx)
  }

  const resize = () => fit()
  window.addEventListener('resize', resize)
  shell.onDestroy(() => {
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
