import { buzz, sfx } from '../game/audio.ts'
import { Fx } from '../fx.ts'
import { mountShell, sharpCanvas } from '../shell.ts'
import { loadImage } from '../sprites.ts'
import { isDaily, random } from '../slot.ts'
import orbit from './orbit.webp'
import manor from './manor.webp'
import temple from './temple.webp'
import toys from './toys.webp'
import { W, awaiting, inLane, nudge, rotateLanes, startRun, step, type Event, type Run } from './game.ts'
import { HEAD, THEMES, VIEW_H, darkLights, drawHead, drawTable, paintBoard, type Art } from './render.ts'
import { TABLES, tableOf, type TableId } from './tables.ts'
import { loadPinball, savePinball } from './storage.ts'
import './play.css'

const LEFT_KEYS = ['arrowleft', 'a', 'z', 'f']
const RIGHT_KEYS = ['arrowright', 'd', '/', 'm', 'j', 'l']
const PLUNGER_KEYS = [' ', 'arrowdown', 's', 'enter']
const NUDGE_KEYS = ['arrowup', 'w', 'n']
const PICTURES: Record<TableId, string> = { orbit, manor, temple }

type Side = 'left' | 'right'

export async function mountPinball(root: HTMLElement) {
  const [a, b, c, sheet] = await Promise.all([orbit, manor, temple, toys].map(loadImage))
  const art: Art = { tables: { orbit: a!, manor: b!, temple: c! }, toys: sheet! }
  const loaded = loadPinball()
  // Everyone plays the same table in the daily challenge.
  const dealt = isDaily() ? TABLES[Math.floor(random() * TABLES.length)]!.id : null
  let run: Run = loaded.saved ?? startRun(dealt ?? 'orbit')
  let record = loaded.best
  let tables = loaded.tables
  let previousBest = loaded.best
  let board = paintBoard(art, run.table)
  let picking = !loaded.saved && !dealt
  let lights = darkLights()
  let message = ''
  let messageTime = 0
  let clock = 0
  let savedAt = 0
  let ending = 0
  /** Fingers on the screen, and which flipper each is holding. */
  const touches = new Map<number, { side: Side; y: number; time: number; nudged: boolean }>()
  const keys = new Set<string>()

  const shell = mountShell(root, {
    id: 'pinball',
    name: 'Pinball',
    // A count before the ball starts moving again; a ball waiting in the lane needs none.
    countdown: () => !picking && run.balls.some(ball => !inLane(ball)),
    body: `
      <div class="field fit">
        <div class="sized cabinet">
          <canvas aria-label="Pinball table. Tap the left or right half of the screen to flip."></canvas>
        </div>
      </div>
      <div class="pinball-foot">
        <button class="nudge" type="button" data-nudge>Nudge</button>
        <p class="hint" data-hint></p>
      </div>
      <div class="sheet picker" data-picker hidden>
        <h2>Choose a table</h2>
        <div data-cards></div>
      </div>`,
    menu: `<div class="menu-row"><button type="button" data-tables></button></div>`,
    isOver: () => run.over,
    score: () => run.score,
    previousBest: () => previousBest,
    summary: () => `${tableOf(run.table).name}: ${run.score.toLocaleString()} points · Table best ${Math.max(tables[run.table], run.score).toLocaleString()}`,
    save: persist,
    onPause() {
      window.clearTimeout(ending)
      release()
    },
    restart() {
      previousBest = record
      begin(run.table)
    },
    onKey(event) {
      const key = event.key.toLowerCase()
      if (picking) return
      if (LEFT_KEYS.includes(key) || RIGHT_KEYS.includes(key)) {
        if (!event.repeat) flip(LEFT_KEYS.includes(key) ? 'left' : 'right')
        keys.add(key)
      } else if (PLUNGER_KEYS.includes(key)) keys.add(key)
      else if (NUDGE_KEYS.includes(key)) {
        if (!event.repeat) shove()
      } else return
      event.preventDefault()
    },
  })
  const fx = new Fx(shell.reduce)
  const canvas = shell.get<HTMLCanvasElement>('canvas')
  const ctx = sharpCanvas(canvas, W, VIEW_H)
  shell.listen('keyup', event => keys.delete(event.key.toLowerCase()))

  function release() {
    touches.clear()
    keys.clear()
  }

  function begin(id: TableId) {
    run = startRun(id)
    board = paintBoard(art, id)
    lights = darkLights()
    message = ''
    picking = false
    fx.clear()
    release()
    shell.get('[data-picker]').hidden = true
    themed()
    persist()
  }

  function themed() {
    shell.main.style.setProperty('--glow', THEMES[run.table].glow)
    shell.main.style.setProperty('--panel', THEMES[run.table].panel)
    canvas.ariaLabel = `${tableOf(run.table).name}. Tap the left or right half of the screen to flip.`
  }

  function showPicker() {
    picking = true
    release()
    shell.get('[data-cards]').innerHTML = TABLES.map(table => `
      <button type="button" data-table="${table.id}" style="--card: url('${PICTURES[table.id]}')">
        <span><b>${table.name}</b><small>${table.blurb}</small><em>${tables[table.id] ? `Best ${tables[table.id].toLocaleString()}` : 'New table'}</em></span>
      </button>`).join('')
    shell.get('[data-picker]').hidden = false
  }

  shell.get('[data-cards]').onclick = event => {
    const id = (event.target as Element).closest<HTMLElement>('[data-table]')?.dataset.table as TableId | undefined
    if (!id) return
    sfx('power')
    previousBest = record
    begin(id)
    shell.start()
  }

  const changeTables = shell.get<HTMLButtonElement>('[data-tables]')
  changeTables.innerHTML = '<small>Start a new game on</small>Another table'
  changeTables.hidden = isDaily()
  changeTables.onclick = () => {
    persist()
    shell.get<HTMLDialogElement>('dialog.game-menu').close()
    showPicker()
  }

  function flip(side: Side) {
    if (!shell.playing()) return
    sfx('flip')
    rotateLanes(run, side === 'left' ? -1 : 1)
  }

  function shove() {
    if (!shell.playing() || picking) return
    react(nudge(run))
  }

  // The whole screen is the flippers: left half for the left, right half for the right.
  const surface = shell.main
  surface.onpointerdown = event => {
    if (picking || (event.target as Element).closest('button, a, dialog, header')) return
    event.preventDefault()
    const box = surface.getBoundingClientRect()
    const side: Side = event.clientX < box.left + box.width / 2 ? 'left' : 'right'
    touches.set(event.pointerId, { side, y: event.clientY, time: event.timeStamp, nudged: false })
    try { surface.setPointerCapture(event.pointerId) } catch { /* A synthetic pointer cannot be captured. */ }
    flip(side)
  }
  // A quick swipe up nudges the table.
  surface.onpointermove = event => {
    const touch = touches.get(event.pointerId)
    if (!touch || touch.nudged || event.timeStamp - touch.time > 300 || touch.y - event.clientY < 48) return
    touch.nudged = true
    shove()
  }
  surface.onpointerup = surface.onpointercancel = surface.onlostpointercapture = event => { touches.delete(event.pointerId) }
  shell.get('[data-nudge]').onpointerdown = event => {
    event.preventDefault()
    shove()
  }
  shell.get('[data-nudge]').onclick = event => { if (!event.detail) shove() }

  const held = (side: Side) => [...touches.values()].some(touch => touch.side === side) || (side === 'left' ? LEFT_KEYS : RIGHT_KEYS).some(key => keys.has(key))

  function say(text: string, seconds = 2.2) {
    message = text
    messageTime = seconds
    shell.say(text)
  }

  let knocked = 0
  function react(events: Event[]) {
    for (const event of events) {
      const theme = THEMES[run.table]
      const x = event.x
      const y = event.y
      const big = event.type === 'multiball' || event.type === 'jackpot' || event.type === 'wizard' || event.type === 'mission'
      if (event.points && ['bumper', 'sling', 'target', 'spin', 'lane', 'ghost', 'wheel', 'scoop', 'ramp', 'skill', 'jackpot', 'bank', 'lanes'].includes(event.type)) {
        fx.float(x, y - 14, `+${event.points.toLocaleString()}`, event.type === 'sling' ? '#fff' : theme.lamp, event.points >= 3000 ? 19 : 13)
      }
      if (event.text && event.type !== 'ramp') say(event.text, event.type === 'ballEnd' ? 1.6 : 2.2)
      if (event.type === 'bumper') {
        const i = tableOf(run.table).bumpers.findIndex(item => item.x === x && item.y === y)
        lights.bumpers[i] = 0.18
        sfx('bounce')
        fx.burst(x, y, [theme.lamp, theme.glow], { count: 8, speed: 130, size: 2.5, life: 0.3, gravity: 0 })
      } else if (event.type === 'sling') {
        lights.slings[x < W / 2 ? 0 : 1] = 0.14
        sfx('brick')
        fx.shake(0.18)
      } else if (event.type === 'target') {
        sfx('coin')
        fx.burst(x, y, theme.lamp, { count: 8, speed: 110, size: 2.5, life: 0.35 })
      } else if (event.type === 'spin') {
        lights.spin = 0.5
        sfx('slide')
      } else if (event.type === 'lane') sfx('eat')
      else if (event.type === 'lanes' || event.type === 'wheel') sfx('merge')
      else if (event.type === 'skill' || event.type === 'ghost') {
        sfx('perfect')
        fx.ring(x, y, '#fff', 36)
      } else if (event.type === 'bank') sfx('power')
      else if (event.type === 'scoop') {
        sfx('hop')
        fx.ring(x, y, theme.glow, 40)
      } else if (event.type === 'kick' || event.type === 'kickback' || event.type === 'launch') sfx(event.type === 'launch' ? 'drop' : 'shot')
      else if (event.type === 'lock') {
        sfx('upgrade')
        buzz(40)
      } else if (event.type === 'ramp') sfx('power')
      else if (big) {
        sfx('fanfare')
        buzz([30, 40, 60])
        fx.shake(0.5)
        fx.burst(x, y, [theme.lamp, theme.glow, theme.sling], { count: 40, speed: 260, gravity: 120, life: 0.9 })
      } else if (event.type === 'extra') sfx('fanfare')
      else if (event.type === 'saved') sfx('wave')
      else if (event.type === 'drain') {
        sfx('leak')
        buzz(60)
      } else if (event.type === 'ballEnd') {
        sfx('coin')
        persist()
      } else if (event.type === 'nudge') {
        fx.shake(0.6)
        sfx('land')
        buzz(25)
      } else if (event.type === 'warn' || event.type === 'tilt') sfx('deny')
      else if (event.type === 'knock') {
        if (clock - knocked > 0.08) sfx('place')
        knocked = clock
      } else if (event.type === 'over') {
        persist()
        ending = window.setTimeout(shell.showMenu, shell.reduce ? 500 : 1500)
      }
    }
  }

  function hint() {
    const touch = !matchMedia('(pointer: fine)').matches
    let text: string
    if (run.over) text = 'Game over'
    else if (run.tilt) text = 'Tilted! The flippers rest until this ball is lost.'
    else if (awaiting(run)) text = touch ? 'Press and hold, then let go to launch' : 'Hold Space, then let go to launch'
    else text = touch ? 'Tap left or right to flip · swipe up to nudge' : 'Arrows or Z and / to flip · Up to nudge'
    const element = shell.get('[data-hint]')
    if (element.textContent !== text) element.textContent = text
  }

  function draw() {
    ctx.clearRect(0, 0, W, VIEW_H)
    ctx.save()
    ctx.translate(0, HEAD)
    fx.begin(ctx)
    drawTable(ctx, board, art, run, lights, shell.reduce ? 0.3 : clock)
    fx.end(ctx)
    ctx.restore()
    drawHead(ctx, run, message)
    hint()
  }

  function persist() {
    if (picking) return
    const stored = savePinball(run)
    record = stored.best
    tables = stored.tables
  }

  shell.onDestroy(() => window.clearTimeout(ending))

  shell.loop((dt, now) => {
    clock += dt
    if (picking) return
    messageTime -= dt
    if (messageTime <= 0) message = ''
    lights.bumpers = lights.bumpers.map(time => Math.max(0, time - dt))
    lights.slings = [Math.max(0, lights.slings[0] - dt), Math.max(0, lights.slings[1] - dt)]
    if (lights.spin > 0) {
      lights.turn += dt * 26 * lights.spin * 2
      lights.spin = Math.max(0, lights.spin - dt)
    }
    const move = fx.step(dt)
    if (!move) return
    const plunger = touches.size > 0 || PLUNGER_KEYS.some(key => keys.has(key))
    react(step(run, { left: held('left'), right: held('right'), plunger }, move))
    if (!run.over && now - savedAt > 2000) {
      savedAt = now
      persist()
    }
  }, draw)

  themed()
  if (picking) showPicker()
  else shell.start()
  return shell
}
