import { buzz, comboNote, sfx } from '../game/audio.ts'
import { Fx } from '../fx.ts'
import { mountShell, sharpCanvas } from '../shell.ts'
import { loadAtlas } from '../sprites.ts'
import frames from './atlas.json'
import atlasUrl from './atlas.webp'
import caveUrl from './cave.webp'
import { COLS, hardDrop, hold, nudge, rotate, shift, startRun, step, type Event } from './game.ts'
import { CELL, FLASH, GLOW, H, TRAIL, W, cellX, cellY, drawGems, type Flash, type Trail } from './render.ts'
import { FEELS, STARTS, loadGems, saveGems, saveSettings } from './storage.ts'
import './play.css'

/** Delayed auto shift: how long a held direction waits before repeating, then how often it repeats. */
const DAS = 0.16
const ARR = 0.045
/** For each swipe setting: cells of travel per column, and how fast a downward flick must be to drop. */
const SWIPE = { Low: { step: 1.1, flick: 0.9 }, Medium: { step: 0.8, flick: 0.65 }, High: { step: 0.55, flick: 0.45 } }

const NAMES = ['', 'Single', 'Double', 'Triple', 'Gem quad!']

type Action = 'left' | 'right' | 'soft' | 'cw' | 'ccw' | 'flip' | 'drop' | 'hold'
const KEYS: Record<string, Action> = {
  arrowleft: 'left', a: 'left', arrowright: 'right', d: 'right', arrowdown: 'soft', s: 'soft',
  arrowup: 'cw', x: 'cw', w: 'cw', z: 'ccw', q: 'ccw', control: 'ccw', e: 'flip',
  ' ': 'drop', c: 'hold', shift: 'hold',
}

export async function mountGems(root: HTMLElement) {
  const atlas = await loadAtlas(atlasUrl, frames)
  const loaded = loadGems()
  const settings = loaded.settings
  let run = loaded.saved ?? startRun(undefined, settings.start)
  let record = loaded.best
  let previousBest = loaded.best
  let savedAt = 0
  let clock = 0
  let ending = 0
  let flashes: Flash[] = []
  let trails: Trail[] = []

  const shell = mountShell(root, {
    id: 'gems',
    name: 'Gem Drop',
    countdown: true,
    body: `
      <div class="hud-row gems-stats">
        <span data-best></span>
        <strong data-score></strong>
        <span data-pace></span>
      </div>
      <div class="field fit">
        <canvas aria-label="The gem well. Drag to move, tap to turn, flick down to drop and flick up to hold."></canvas>
        <p class="banner-note" data-banner hidden></p>
      </div>
      <p class="gems-keys">← → move · ↑ or X turn · Z turn back · ↓ soft drop · Space drop · C hold</p>
      <div class="gems-pads">
        <div class="gems-pad left" role="group" aria-label="Move">
          <button data-act="hold" aria-label="Hold">Hold</button>
          <button data-act="left" aria-label="Left">◀</button>
          <button data-act="right" aria-label="Right">▶</button>
        </div>
        <div class="gems-pad right" role="group" aria-label="Turn and drop">
          <button data-act="ccw" aria-label="Turn left">↺</button>
          <button data-act="cw" aria-label="Turn">↻<small>Turn</small></button>
          <button data-act="soft" aria-label="Soft drop">▼</button>
          <button data-act="drop" aria-label="Drop">⤓<small>Drop</small></button>
        </div>
      </div>`,
    menu: `
      <div class="menu-row">
        <button type="button" data-start></button>
        <button type="button" data-feel></button>
        <button type="button" data-pads></button>
      </div>`,
    isOver: () => run.over,
    score: () => run.score,
    previousBest: () => previousBest,
    overTitle: () => 'Topped out',
    summary: () => `${run.score.toLocaleString()} points · ${run.lines} lines · Level ${run.level} · Best ${record.toLocaleString()}`,
    save: persist,
    onPause() {
      window.clearTimeout(ending)
      held.clear()
      gesture = null
    },
    restart() {
      previousBest = record
      run = startRun(undefined, settings.start)
      flashes = []
      trails = []
      fx.clear()
      persist()
    },
    onKey(event) {
      const act = KEYS[event.key.toLowerCase()]
      if (!act) return
      event.preventDefault()
      if (event.repeat) return
      press(act)
    },
  })
  shell.main.style.setProperty('--cave', `url(${caveUrl})`)
  const fx = new Fx(shell.reduce)
  const canvas = shell.get<HTMLCanvasElement>('canvas')
  const ctx = sharpCanvas(canvas, W, H)

  function paintSettings() {
    const show = (selector: string, name: string, value: string) => { shell.get(selector).innerHTML = `<small>${name}</small>${value}` }
    show('[data-start]', 'Start level', String(settings.start))
    show('[data-feel]', 'Swipe', settings.feel)
    show('[data-pads]', 'Buttons', settings.all ? 'All 7' : '3')
    shell.get('.gems-pads').classList.toggle('few', !settings.all)
  }
  function change() {
    saveSettings(settings)
    paintSettings()
    sfx('flip')
  }
  const after = <T>(list: readonly T[], value: T) => list[(list.indexOf(value) + 1) % list.length]!
  shell.get('[data-start]').onclick = () => {
    settings.start = after(STARTS, settings.start)
    // A board with nothing on it yet can begin at the new level straight away.
    if (!run.pieces && !run.over) run.level = run.start = settings.start
    change()
  }
  shell.get('[data-feel]').onclick = () => {
    settings.feel = after(FEELS, settings.feel)
    change()
  }
  shell.get('[data-pads]').onclick = () => {
    settings.all = !settings.all
    change()
  }

  // Held directions repeat after a short delay. The newest one wins, like a real pad.
  const held = new Map<Action, number>()
  function press(act: Action) {
    if (!shell.playing()) return
    if (act === 'left' || act === 'right') {
      held.delete(act === 'left' ? 'right' : 'left')
      held.set(act, -DAS)
      react(shift(run, act === 'left' ? -1 : 1))
    } else if (act === 'soft') held.set('soft', 0)
    else if (act === 'cw') react(rotate(run, 1))
    else if (act === 'ccw') react(rotate(run, -1))
    else if (act === 'flip') react(rotate(run, 2))
    else if (act === 'drop') drop()
    else react(hold(run))
  }
  const release = (act: Action) => held.delete(act)
  shell.listen('keyup', event => {
    const act = KEYS[event.key.toLowerCase()]
    if (act) release(act)
  })

  for (const button of shell.main.querySelectorAll<HTMLButtonElement>('[data-act]')) {
    const act = button.dataset.act as Action
    button.onpointerdown = event => {
      event.preventDefault()
      try { button.setPointerCapture(event.pointerId) } catch { /* A synthetic pointer cannot be captured. */ }
      press(act)
    }
    button.onpointerup = button.onpointercancel = () => release(act)
    button.onclick = event => { if (!event.detail) press(act) }
    button.oncontextmenu = event => event.preventDefault()
  }

  // On the board: drag sideways to slide a column at a time, drag down to pull the piece down,
  // tap to turn, and flick down to drop or up to hold.
  let gesture: { id: number; x: number; y: number; ox: number; oy: number; at: number; moved: boolean; trail: { y: number; at: number }[] } | null = null
  const field = shell.get('.field')
  const pitch = () => canvas.getBoundingClientRect().width / W * CELL
  field.onpointerdown = event => {
    if (!shell.playing() || gesture) return
    const now = performance.now()
    gesture = { id: event.pointerId, x: event.clientX, y: event.clientY, ox: event.clientX, oy: event.clientY, at: now, moved: false, trail: [{ y: event.clientY, at: now }] }
    try { field.setPointerCapture(event.pointerId) } catch { /* A synthetic pointer cannot be captured. */ }
  }
  /** Downward speed over the last moments of a stroke, in pixels a millisecond. */
  function speed(y: number): number {
    const now = performance.now()
    const from = gesture!.trail.find(point => now - point.at < 90) ?? gesture!.trail[gesture!.trail.length - 1]!
    return (y - from.y) / Math.max(16, now - from.at)
  }
  field.onpointermove = event => {
    if (!gesture || gesture.id !== event.pointerId || !shell.playing()) return
    const size = pitch()
    const stride = size * SWIPE[settings.feel].step
    gesture.trail.push({ y: event.clientY, at: performance.now() })
    if (gesture.trail.length > 12) gesture.trail.shift()
    while (event.clientX - gesture.x >= stride) {
      gesture.x += stride
      gesture.moved = true
      react(shift(run, 1))
    }
    while (gesture.x - event.clientX >= stride) {
      gesture.x -= stride
      gesture.moved = true
      react(shift(run, -1))
    }
    // Pulling down only counts once the stroke is mostly vertical, so sideways drags don't sink the piece.
    // A fast stroke is left alone, because it is about to become a drop.
    const dy = event.clientY - gesture.y
    if (Math.abs(event.clientY - gesture.oy) > Math.abs(event.clientX - gesture.ox) * 1.2) {
      if (speed(event.clientY) >= SWIPE[settings.feel].flick) return
      while (event.clientY - gesture.y >= size) {
        gesture.y += size
        gesture.moved = true
        react(nudge(run))
      }
    } else if (dy < 0) gesture.y = event.clientY
  }
  field.onpointerup = event => {
    if (!gesture || gesture.id !== event.pointerId) return
    if (!shell.playing()) {
      gesture = null
      return
    }
    const dx = event.clientX - gesture.ox
    const dy = event.clientY - gesture.oy
    const quick = performance.now() - gesture.at < 280
    if (dy > 40 && speed(event.clientY) >= SWIPE[settings.feel].flick && Math.abs(dy) > Math.abs(dx) * 1.5) drop()
    else if (dy < -40 && Math.abs(dy) > Math.abs(dx) * 1.5) react(hold(run))
    else if (!gesture.moved && quick && Math.hypot(dx, dy) < 14) {
      // Tapping the left side turns left; anywhere else turns right.
      const box = canvas.getBoundingClientRect()
      react(rotate(run, event.clientX < box.left + box.width * 0.3 ? -1 : 1))
    }
    gesture = null
  }
  field.onpointercancel = () => { gesture = null }

  function drop() {
    const before = run.piece
    const events = hardDrop(run)
    if (!shell.reduce) {
      // A streak down the columns the piece fell through.
      for (const event of events) {
        if (event.type !== 'lock' || !event.dropped) continue
        const color = GLOW[before.kind]
        trails.push({ cells: event.cells, rows: event.dropped, color, left: TRAIL })
        for (const [x, y] of event.cells) fx.burst(cellX(x) + CELL / 2, cellY(y) + CELL, [color, '#fff'], { count: 3, speed: 60 })
      }
    }
    react(events)
  }

  function hud() {
    const text = (selector: string, value: string) => {
      const element = shell.get(selector)
      if (element.textContent !== value) element.textContent = value
    }
    text('[data-score]', run.score.toLocaleString())
    text('[data-best]', `Best ${Math.max(record, run.score).toLocaleString()}`)
    text('[data-pace]', `${run.pieces} ${run.pieces === 1 ? 'piece' : 'pieces'}`)
  }

  function persist() {
    record = saveGems(run).best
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

  const middle = cellX(COLS / 2)
  function react(events: Event[]) {
    for (const event of events) {
      if (event.type === 'rotate') sfx('flip')
      else if (event.type === 'hold') sfx('slide')
      else if (event.type === 'lock') {
        sfx(event.dropped ? 'land' : 'drop')
        if (event.dropped > 4) fx.shake(0.12)
        buzz(8)
      } else if (event.type === 'clear') {
        if (!event.count) {
          sfx('upgrade')
          fx.float(middle, cellY(12), `T-spin +${event.points.toLocaleString()}`, '#c06cff', 16)
          continue
        }
        const big = event.count === 4 || event.spin
        sfx(big ? 'fanfare' : 'brick')
        if (event.combo > 0) comboNote(event.combo)
        buzz(big ? [30, 40, 30] : 20)
        flashes.push({ rows: event.rows, left: FLASH })
        for (const row of event.rows) {
          for (let x = 0; x < COLS; x += shell.reduce ? 3 : 1) {
            const kinds = Object.values(GLOW)
            fx.burst(cellX(x) + CELL / 2, cellY(row) + CELL / 2, [kinds[(x + row) % kinds.length]!, '#fff'], { count: 4, speed: 120 })
          }
        }
        if (big) fx.shake(0.3)
        const lead = (event.spin ? `T-spin ${NAMES[event.count]!.toLowerCase()}` : NAMES[event.count]!)
        const extra = [event.b2b && 'Back to back', event.combo > 0 && `Combo ×${event.combo}`, event.perfect && 'All clear!'].filter(Boolean).join(' · ')
        const y = cellY(Math.min(...event.rows))
        fx.float(middle, y - 6, `${lead} +${event.points.toLocaleString()}`, big ? '#ffd84a' : '#fff', big ? 18 : 15)
        if (extra) fx.float(middle, y + 14, extra, '#7dfcff', 13)
        if (event.perfect) sfx('perfect')
        persist()
      } else if (event.type === 'level') {
        sfx('wave')
        banner(`Level ${event.level}! The gems fall faster.`)
      } else if (event.type === 'over') {
        sfx('boom')
        buzz(120)
        fx.shake(0.4)
        persist()
        ending = window.setTimeout(shell.showMenu, shell.reduce ? 200 : 900)
      }
    }
  }

  function draw() {
    fx.begin(ctx)
    drawGems(ctx, atlas, run, flashes, trails, clock, shell.reduce)
    fx.end(ctx)
  }

  shell.onDestroy(() => {
    window.clearTimeout(ending)
    window.clearTimeout(bannerTimer)
  })

  shell.loop((dt, now) => {
    clock += dt
    flashes = flashes.filter(flash => (flash.left -= dt) > 0)
    trails = trails.filter(trail => (trail.left -= dt) > 0)
    const move = fx.step(dt)
    if (!move || run.over) return
    for (const act of ['left', 'right'] as const) {
      const time = held.get(act)
      if (time === undefined) continue
      let next = time + move
      while (next >= ARR) {
        next -= ARR
        if (!shift(run, act === 'left' ? -1 : 1).length) {
          next = 0
          break
        }
      }
      held.set(act, next)
    }
    react(step(run, { soft: held.has('soft') }, move))
    hud()
    if (!run.over && now - savedAt > 800) {
      savedAt = now
      saveGems(run)
    }
  }, draw)
  paintSettings()
  hud()
  shell.start()
  if (!run.pieces && matchMedia('(pointer: coarse)').matches) banner('Drag to move · Tap to turn · Flick down to drop')
  return shell
}
