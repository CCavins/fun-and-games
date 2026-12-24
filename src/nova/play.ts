import { icon } from '../icons.ts'
import { buzz, comboNote, sfx } from '../game/audio.ts'
import { Fx } from '../fx.ts'
import { mountShell, sharpCanvas } from '../shell.ts'
import { loadAtlas, loadImage } from '../sprites.ts'
import frames from './atlas.json'
import atlasUrl from './atlas.webp'
import extraFrames from './extra.json'
import extraUrl from './extra.webp'
import { isDaily } from '../slot.ts'
import violet from './sky-violet.webp'
import teal from './sky-teal.webp'
import ember from './sky-ember.webp'
import deep from './sky-deep.webp'
import { BOSS_NAMES, H, MAX_DRONES, MAX_POWER, W, WEAPONS, bomb, bossOf, bossStyle, multiplier, startRun, step, type Event } from './game.ts'
import { CAPSULES, drawSpace, drawWorld, skyOf, useArt } from './render.ts'
import { DRAGS, loadNova, loadSettings, saveNova, saveSettings } from './storage.ts'
import './play.css'

const KEYS: Record<string, [number, number]> = {
  arrowleft: [-1, 0], a: [-1, 0], arrowright: [1, 0], d: [1, 0],
  arrowup: [0, -1], w: [0, -1], arrowdown: [0, 1], s: [0, 1],
}

export async function mountNova(root: HTMLElement) {
  const [atlas, extra, skies] = await Promise.all([
    loadAtlas(atlasUrl, frames), loadAtlas(extraUrl, extraFrames), Promise.all([violet, teal, ember, deep].map(loadImage)),
  ])
  useArt(atlas, skies, extra)
  const settings = loadSettings()
  // Everyone flies the same ship in the daily challenge.
  const launch = () => startRun(isDaily() ? 'blaster' : settings.weapon)
  const loaded = loadNova()
  let run = loaded.saved ?? launch()
  let record = loaded.best
  let previousBest = loaded.best
  let savedAt = 0
  let clock = 0
  let ending = 0
  let lean = 0
  let flash = 0
  const held = new Set<string>()
  /** How far the finger has asked the ship to travel and it hasn't yet. */
  let pending = { dx: 0, dy: 0 }

  const shell = mountShell(root, {
    id: 'nova',
    name: 'Nova Wing',
    countdown: true,
    body: `
      <div class="hud-row nova-stats">
        <span class="hearts"></span>
        <strong data-score></strong>
        <span>${icon('trophy')} <b data-best></b></span>
      </div>
      <div class="field fit">
        <canvas aria-label="Open space. Drag to fly, or use the arrow keys. The ship fires by itself."></canvas>
        <div class="boss-bar" data-boss hidden><i></i></div>
        <p class="banner-note" data-banner hidden></p>
      </div>
      <div class="nova-foot">
        <span><b data-stage></b><small data-chain></small></span>
        <p class="hint" data-load></p>
        <button data-bomb><b>Bomb</b><small data-bombs></small></button>
      </div>`,
    menu: `
      <div class="menu-row">
        <button type="button" data-weapon></button>
        <button type="button" data-drag></button>
      </div>`,
    isOver: () => run.over,
    score: () => run.score,
    previousBest: () => previousBest,
    summary: () => `${run.score.toLocaleString()} points · Stage ${run.stage} · Best ${record.toLocaleString()}`,
    save: persist,
    onPause() {
      window.clearTimeout(ending)
      held.clear()
      touches.clear()
      lead = null
      pending = { dx: 0, dy: 0 }
    },
    restart() {
      previousBest = record
      run = launch()
      fx.clear()
      persist()
    },
    onKey(event) {
      const key = event.key.toLowerCase()
      if (KEYS[key]) held.add(key)
      else if (key === ' ' || key === 'b') {
        if (!event.repeat) blast()
      } else return
      event.preventDefault()
    },
  })
  const fx = new Fx(shell.reduce)
  const canvas = shell.get<HTMLCanvasElement>('canvas')
  const ctx = sharpCanvas(canvas, W, H)
  shell.listen('keyup', event => held.delete(event.key.toLowerCase()))

  // Relative dragging: the ship moves as the finger does, so it is never hidden underneath.
  // The whole screen takes drags, and the newest finger steers, so swapping thumbs never drops control.
  const touches = new Map<number, { x: number; y: number }>()
  let lead: number | null = null
  const surface = shell.main
  surface.onpointerdown = event => {
    if ((event.target as Element).closest('button, a, dialog')) return
    touches.set(event.pointerId, { x: event.clientX, y: event.clientY })
    lead = event.pointerId
    pending = { dx: 0, dy: 0 }
    try { surface.setPointerCapture(event.pointerId) } catch { /* A synthetic pointer cannot be captured. */ }
  }
  surface.onpointermove = event => {
    const last = touches.get(event.pointerId)
    if (!last) return
    if (event.pointerId === lead && shell.playing()) {
      const unit = W / canvas.getBoundingClientRect().width * DRAGS[settings.drag]!.gain
      pending.dx += (event.clientX - last.x) * unit
      pending.dy += (event.clientY - last.y) * unit
    }
    touches.set(event.pointerId, { x: event.clientX, y: event.clientY })
  }
  surface.onpointerup = surface.onpointercancel = surface.onlostpointercapture = event => {
    if (!touches.delete(event.pointerId) || lead !== event.pointerId) return
    lead = [...touches.keys()].pop() ?? null
    pending = { dx: 0, dy: 0 }
  }
  // Fires on touch down, so a second finger can bomb while the first one flies.
  shell.get('[data-bomb]').onpointerdown = event => {
    event.preventDefault()
    blast()
  }
  shell.get('[data-bomb]').onclick = event => { if (!event.detail) blast() }

  const WEAPON_NAMES = { blaster: 'Blaster', laser: 'Laser', seeker: 'Seekers' }
  function paintSettings() {
    const show = (selector: string, name: string, value: string) => { shell.get(selector).innerHTML = `<small>${name}</small>${value}` }
    show('[data-weapon]', 'Weapon', WEAPON_NAMES[settings.weapon])
    show('[data-drag]', 'Drag speed', DRAGS[settings.drag]!.name)
    shell.get('[data-weapon]').hidden = isDaily()
  }
  shell.get('[data-weapon]').onclick = () => {
    settings.weapon = WEAPONS[(WEAPONS.indexOf(settings.weapon) + 1) % WEAPONS.length]!
    // A flight that has hardly begun switches straight away.
    if (!run.score && !run.over) run.weapon = settings.weapon
    saveSettings(settings)
    paintSettings()
    hud()
    draw()
  }
  shell.get('[data-drag]').onclick = () => {
    settings.drag = (settings.drag + 1) % DRAGS.length
    saveSettings(settings)
    paintSettings()
  }

  function blast() {
    if (!shell.playing()) return
    const events = bomb(run)
    if (!events.length) return sfx('deny')
    react(events)
    hud()
  }

  function hud() {
    const text = (selector: string, value: string) => {
      const element = shell.get(selector)
      if (element.textContent !== value) element.textContent = value
    }
    text('[data-score]', run.score.toLocaleString())
    text('[data-best]', Math.max(record, run.score).toLocaleString())
    text('[data-stage]', `Stage ${run.stage}`)
    text('[data-chain]', multiplier(run) > 1 ? `Chain x${multiplier(run)}` : skyOf(run.stage).name)
    text('[data-bombs]', '●'.repeat(run.bombs) || 'none')
    // New pilots get the one instruction they need. After that the slot shows what the ship is carrying.
    const intro = run.stage === 1 && run.time < 7 && !run.score
    const load = shell.get('[data-load]')
    const wanted = intro ? 'intro' : `${run.weapon}${run.power}${run.drones}${run.shield}`
    if (load.dataset.shown !== wanted) {
      load.dataset.shown = wanted
      load.classList.toggle('intro', intro)
      load.ariaLabel = intro ? null : `${WEAPON_NAMES[run.weapon]}, firepower ${run.power} of ${MAX_POWER}, ${run.drones} of ${MAX_DRONES} wingmen, shield ${run.shield ? 'on' : 'off'}`
      load.innerHTML = intro ? (matchMedia('(pointer: fine)').matches ? 'Arrow keys or drag to fly · Space bombs' : 'Drag anywhere to fly · Guns fire by themselves') : Object.entries({ [run.weapon]: `${run.power}/${MAX_POWER}`, drone: `${run.drones}/${MAX_DRONES}`, shield: run.shield ? 'on' : '–' })
        .map(([kind, value]) => `<span><b style="background:${CAPSULES[kind as 'power'].color}">${CAPSULES[kind as 'power'].letter}</b>${value}</span>`).join('')
    }
    const crowded = run.bombs > 0 && run.shots.filter(shot => Math.hypot(shot.x - run.x, shot.y - run.y) < 120).length >= 6
    shell.get('[data-bomb]').classList.toggle('urge', crowded)
    shell.get('[data-bomb]').ariaDisabled = String(!run.bombs)
    shell.get('[data-bomb]').ariaLabel = `Bomb, ${run.bombs} left`
    const boss = bossOf(run)
    const bar = shell.get('[data-boss]')
    bar.hidden = !boss
    if (boss) bar.querySelector('i')!.style.scale = `${Math.max(0, boss.hp / boss.max)} 1`
    shell.hearts(run.lives)
  }

  function persist() {
    record = saveNova(run).best
    hud()
  }

  let bannerTimer = 0
  function banner(message: string) {
    const element = shell.get('[data-banner]')
    element.textContent = message
    element.hidden = false
    shell.say(message)
    window.clearTimeout(bannerTimer)
    bannerTimer = window.setTimeout(() => { element.hidden = true }, 1800)
  }

  function react(events: Event[]) {
    for (const event of events) {
      if (event.type === 'spark') fx.burst(event.x, event.y, '#fff6a8', { count: 3, speed: 90, size: 2.5, life: 0.25, gravity: 0 })
      else if (event.type === 'boom') {
        const big = event.size > 28
        fx.burst(event.x, event.y, ['#ffd23f', '#ff8a3d', '#fff'], { count: big ? 46 : 12, speed: big ? 300 : 160, gravity: 0 })
        fx.ring(event.x, event.y, '#ffdf8a', event.size * 2)
        if (event.points >= 100) fx.float(event.x, event.y - 10, `+${event.points}`, '#ffd23f', 18)
        if (big) {
          fx.shake(0.7)
          fx.hitStop(0.1)
          sfx('boom')
        } else sfx('kill')
      } else if (event.type === 'pickup') {
        sfx('power')
        const { label, color } = CAPSULES[event.kind]
        fx.float(run.x + 20, run.y - 30, event.bonus ? `+${event.bonus}` : label, color, 19)
        fx.ring(run.x, run.y, color, 48)
      } else if (event.type === 'hurt') {
        sfx('hurt')
        buzz(60)
        fx.shake(0.7)
        fx.hitStop(0.1)
        fx.burst(run.x, run.y, ['#f4f7ff', '#ff8a3d', '#5ad7ff'], { count: 24, speed: 230, gravity: 0 })
        if (event.lost) fx.float(run.x + 10, run.y - 34, event.lost === 'drone' ? 'Wingman lost' : 'Firepower down', '#ff9db5', 16)
        shell.say(`${run.lives} lives left.`)
      } else if (event.type === 'block') {
        sfx('boom')
        fx.shake(0.4)
        fx.ring(run.x, run.y, '#a8ffc4', 80)
      } else if (event.type === 'bomb') {
        flash = 1
        sfx('boom')
        buzz([30, 40, 60])
        fx.shake(0.8)
        fx.ring(run.x, run.y, '#fff', 420)
      } else if (event.type === 'boss') {
        sfx('leak')
        banner(`${BOSS_NAMES[bossStyle(run.stage)]} incoming!`)
      } else if (event.type === 'stage') {
        sfx('fanfare')
        comboNote(6)
        banner(`Stage ${event.stage}: ${skyOf(event.stage).name} +${event.bonus}`)
        persist()
      } else {
        persist()
        ending = window.setTimeout(shell.showMenu, shell.reduce ? 200 : 1000)
      }
    }
  }

  function draw() {
    fx.begin(ctx)
    drawSpace(ctx, run.stage, shell.reduce ? 0 : clock)
    drawWorld(ctx, run, clock, shell.reduce, lean)
    if (flash > 0 && !shell.reduce) {
      ctx.fillStyle = `rgba(255, 255, 255, ${flash * 0.6})`
      ctx.fillRect(-20, -20, W + 40, H + 40)
    }
    fx.end(ctx)
  }

  shell.onDestroy(() => {
    window.clearTimeout(ending)
    window.clearTimeout(bannerTimer)
  })

  shell.loop((dt, now) => {
    clock += dt
    flash = Math.max(0, flash - dt * 3)
    const move = fx.step(dt)
    if (!move || run.over) return
    let dx = pending.dx
    let dy = pending.dy
    let kx = 0
    let ky = 0
    for (const key of held) {
      kx += KEYS[key]![0]
      ky += KEYS[key]![1]
    }
    // Diagonals are no faster than straight lines.
    const keys = 330 * move / (Math.hypot(kx, ky) || 1)
    dx += kx * keys
    dy += ky * keys
    const before = { x: run.x, y: run.y }
    const events = step(run, { dx, dy }, move)
    // Carry over what top speed couldn't cover, but not so much that the ship trails far behind the finger.
    // A ship that didn't budge is against an edge, and owes nothing on that axis.
    const owed = (asked: number, moved: number) => lead !== null && moved ? Math.max(-60, Math.min(60, asked - moved)) : 0
    pending = { dx: owed(pending.dx, run.x - before.x), dy: owed(pending.dy, run.y - before.y) }
    lean += (Math.max(-0.22, Math.min(0.22, (run.y - before.y) * 0.05)) - lean) * Math.min(1, move * 12)
    react(events)
    hud()
    if (!run.over && now - savedAt > 800) {
      savedAt = now
      saveNova(run)
    }
  }, draw)
  paintSettings()
  hud()
  shell.start()
  return shell
}
