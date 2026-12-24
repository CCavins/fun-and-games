import { icon } from '../icons.ts'
import { buzz, sfx } from '../game/audio.ts'
import { Fx, ease } from '../fx.ts'
import { mountShell } from '../shell.ts'
import { drawFrame, drawStrip, loadAtlas, loadImage } from '../sprites.ts'
import {
  CAMP, CASTLE, FIELD, GATE, MAX_ALLIES, RALLY, SLAM, TROOPS, TROOP_ORDER, UPGRADES,
  canSend, income, pick, send, startRun, step, useAbility,
  type Ability, type Event, type TroopKind, type Unit,
} from './game.ts'
import { loadRampart, saveRampart } from './storage.ts'
import frames from './atlas.json'
import atlasUrl from './atlas.webp'
import hillsUrl from './hills.webp'
import treesUrl from './trees.webp'
import groundUrl from './ground.webp'
import cloudUrl from '../hop/cloud.svg'
import musicUrl from './music.m4a'
import './play.css'

/** Drawn height of each character in field units. */
const SIZE: Record<Unit['kind'], number> = {
  hero: 88, soldier: 66, archer: 66, shield: 72, mage: 74,
  raider: 62, brute: 92, climber: 60, flyer: 54, ram: 78, boss: 148,
}

/** The light changes every three waves: day, dusk, night, then winter. */
const SCENES = [
  { sky: ['#4cb8f5', '#d8f3ff'], tint: '#ffffff00', snow: false, stars: false },
  { sky: ['#6a4a9e', '#ffb27a'], tint: '#ff7a3a2e', snow: false, stars: false },
  { sky: ['#10163f', '#3f4d92'], tint: '#1420689c', snow: false, stars: true },
  { sky: ['#8fb4d6', '#eef6ff'], tint: '#dcefff66', snow: true, stars: false },
]

export async function mountRampart(root: HTMLElement) {
  const [atlas, hills, trees, ground, cloud] = await Promise.all([
    loadAtlas(atlasUrl, frames), loadImage(hillsUrl), loadImage(treesUrl), loadImage(groundUrl), loadImage(cloudUrl),
  ])
  const loaded = loadRampart()
  let run = loaded.saved ?? startRun()
  let record = loaded.best
  let previousBest = loaded.best
  let ending = 0
  let clock = 0
  /** Drawing only: seconds left in the camp's shake after a hit. */
  let rattle = 0
  /** Drawing only: which attack the hero is on, and when the last moves began. */
  const moves = { swings: 0, last: 0, landed: -9, rallied: -9 }
  let fell = -9
  let reveal = 0
  /** Damage to the camp since the last number was shown. */
  let battered = { sum: 0, wait: 0 }

  // The camera follows the hero until the player drags to look around.
  let camera = 0
  let looking = 0
  let view = { w: 480, h: 420, scale: 1, dpr: 1 }

  const shell = mountShell(root, {
    id: 'rampart',
    music: musicUrl,
    name: 'Rampart Rush',
    countdown: () => run.phase === 'battle',
    body: `
      <div class="hud-row rampart-stats">
        <div class="wall">${icon('castle')}<span class="track"><i data-wall></i></span><b data-castle></b></div>
        <strong data-score></strong>
        <span>Wave <b data-wave></b></span>
      </div>
      <div class="field">
        <canvas aria-label="Battlefield. Tap to send the hero there, or drag to look around."></canvas>
        <button class="map" aria-label="Battlefield map. Tap to look there."><canvas></canvas></button>
        <p class="banner-note" data-banner hidden></p>
        <div class="picker" data-picker hidden role="group" aria-label="Choose an upgrade"></div>
      </div>
      <div class="supplies"><span>${icon('supply')}<b data-supplies></b></span><span class="track"><i data-supply></i></span><small data-income></small><small data-army></small></div>
      <div class="troops" role="group" aria-label="Send troops">${TROOP_ORDER.map((kind, i) => `
        <button data-troop="${kind}" title="${TROOPS[kind].tip} (${i + 1})">
          <span class="face" data-face="${kind}"></span>
          <b>${TROOPS[kind].name}</b><small>${icon('supply')}${TROOPS[kind].cost}</small><i class="cool"></i>
        </button>`).join('')}</div>
      <div class="hero-pad" role="group" aria-label="Hero">
        <button data-move="-1" aria-label="Move left">${icon('left')}</button>
        <button data-ability="slam"><b>Slam</b><i class="cool"></i></button>
        <button data-ability="rally"><b>Rally</b><i class="cool"></i></button>
        <button data-move="1" aria-label="Move right">${icon('right')}</button>
      </div>`,
    isOver: () => run.phase === 'over',
    score: () => run.score,
    previousBest: () => previousBest,
    summary: () => `${run.score.toLocaleString()} points · Wave ${run.wave} · ${run.razed ? `${run.razed} ${run.razed === 1 ? 'camp' : 'camps'} destroyed` : `${run.kills} defeated`} · Best ${record.toLocaleString()}`,
    overTitle: () => 'The castle fell',
    save: persist,
    onPause() {
      window.clearTimeout(ending)
      run.hero.move = 0
      held.clear()
    },
    restart() {
      previousBest = record
      run = startRun()
      moves.landed = moves.rallied = -9
      camera = 0
      fx.clear()
      showPicker()
      persist()
    },
    onKey(event) {
      const key = event.key.toLowerCase()
      const move = key === 'arrowleft' || key === 'a' ? -1 : key === 'arrowright' || key === 'd' ? 1 : 0
      const slot = Number(event.key) - 1
      if (run.phase === 'pick') {
        if (slot >= 0 && slot < run.offers.length) choose(run.offers[slot])
        return
      }
      if (move) hold(move, true)
      else if (slot >= 0 && slot < TROOP_ORDER.length) sendTroop(TROOP_ORDER[slot])
      else if (key === ' ' || key === 'q') ability('slam')
      else if (key === 'e') ability('rally')
      else return
      event.preventDefault()
    },
  })
  const fx = new Fx(shell.reduce)
  const canvas = shell.get<HTMLCanvasElement>('.field > canvas')
  const ctx = canvas.getContext('2d')!
  const map = shell.get<HTMLCanvasElement>('.map canvas')
  const mapCtx = map.getContext('2d')!
  const buttons = [...shell.main.querySelectorAll<HTMLButtonElement>('[data-troop], [data-ability]')]
  const groundY = () => view.h - Math.max(58, Math.min(150, view.h * 0.23))

  // Troop buttons show the same art as the field.
  shell.main.querySelectorAll<HTMLElement>('[data-face]').forEach(face => {
    const icon = document.createElement('canvas')
    const [, , w, h] = atlas.frames[`${face.dataset.face}0`]
    icon.width = icon.height = 96
    const scale = 92 / Math.max(w, h)
    drawFrame(icon.getContext('2d')!, atlas, `${face.dataset.face}0`, 48, 94, { scale })
    face.append(icon)
  })

  function resize() {
    const box = canvas.getBoundingClientRect()
    if (!box.width || !box.height) return
    const dpr = Math.min(2, window.devicePixelRatio || 1)
    // Show at least 420 units across; wide screens see more of the field.
    const scale = Math.min(1.25, Math.max(box.width / 1150, Math.min(box.width / 420, box.height / 330)))
    view = { w: box.width / scale, h: box.height / scale, scale, dpr }
    canvas.width = box.width * dpr
    canvas.height = box.height * dpr
    map.width = map.clientWidth * dpr
    map.height = map.clientHeight * dpr
    draw()
  }

  function hud() {
    const { hero } = run
    const text = (selector: string, value: string) => {
      const element = shell.get(selector)
      if (element.textContent !== value) element.textContent = value
    }
    text('[data-score]', run.score.toLocaleString())
    text('[data-wave]', String(run.wave))
    text('[data-castle]', String(Math.ceil(run.castle)))
    text('[data-supplies]', String(Math.floor(run.supplies)))
    text('[data-income]', `+${income(run).toFixed(1)}/s`)
    text('[data-army]', run.allies.length >= MAX_ALLIES ? 'Army full' : `Army ${run.allies.length}/${MAX_ALLIES}`)
    shell.get('[data-wall]').style.scale = `${run.castle / run.castleMax} 1`
    shell.get('.wall').classList.toggle('low', run.castle < run.castleMax * 0.35)
    shell.get('[data-supply]').style.scale = `${run.supplies / 300} 1`
    for (const button of buttons) {
      const troop = button.dataset.troop as TroopKind | undefined
      const power = button.dataset.ability as Ability | undefined
      const left = troop ? run.ready[troop] / (TROOPS[troop].cooldown * run.mods.cooldown)
        : hero.down > 0 ? 1 : power === 'slam' ? hero.slam / SLAM.cooldown : hero.rally / RALLY.cooldown
      button.style.setProperty('--left', String(Math.max(0, Math.min(1, left))))
      button.ariaDisabled = String(troop ? !canSend(run, troop) : left > 0)
    }
  }

  function persist() {
    record = saveRampart(run).best
    hud()
  }

  let bannerTimer = 0
  function banner(message: string) {
    const element = shell.get('[data-banner]')
    element.textContent = message
    element.hidden = false
    shell.say(message)
    window.clearTimeout(bannerTimer)
    bannerTimer = window.setTimeout(() => { element.hidden = true }, 1900)
  }

  function showPicker() {
    window.clearTimeout(reveal)
    const picker = shell.get('[data-picker]')
    picker.hidden = run.phase !== 'pick'
    if (picker.hidden) return
    picker.innerHTML = `<h2>Wave ${run.wave} held!</h2><p>Choose one upgrade</p>${run.offers.map(id => {
      const upgrade = UPGRADES[id]
      const owned = run.picks.filter(item => item === id).length
      return `<button data-pick="${id}"><small>${upgrade.group}${owned ? ` · owned ${owned}` : ''}</small><b>${upgrade.name}</b><span>${upgrade.text}</span></button>`
    }).join('')}`
    picker.querySelectorAll<HTMLButtonElement>('[data-pick]').forEach(button => { button.onclick = () => choose(button.dataset.pick!) })
    picker.querySelector<HTMLButtonElement>('button')?.focus({ preventScroll: true })
  }

  function choose(id: string) {
    if (!shell.playing() || !pick(run, id)) return
    sfx('upgrade')
    showPicker()
    banner(run.wave % 5 === 0 ? `Wave ${run.wave}: a warlord is coming!` : `Wave ${run.wave}`)
    persist()
  }

  function sendTroop(kind: TroopKind) {
    if (!shell.playing()) return
    if (!send(run, kind)) return sfx('deny')
    sfx('place')
    fx.burst(CASTLE + 30, groundY() - 10, '#e8d3a0', { count: 7, speed: 70, gravity: 120 })
    hud()
  }

  function ability(kind: Ability) {
    if (!shell.playing()) return
    const events: Event[] = []
    if (!useAbility(run, kind, events)) return sfx('deny')
    sfx(kind === 'slam' ? 'hop' : 'power')
    buzz(30)
    if (kind === 'rally') {
      moves.rallied = clock
      fx.burst(run.hero.x + run.hero.facing * 26, groundY() - 92, ['#ffd23f', '#fff6c8'], { count: 18, speed: 170, gravity: 40 })
      for (const ally of run.allies) fx.float(ally.x, groundY() - 74, '+', '#8dffb0', 24)
    }
    react(events)
    hud()
  }

  const held = new Set<number>()
  function hold(dir: number, down: boolean) {
    if (down) held.add(dir)
    else held.delete(dir)
    if (held.size) {
      run.hero.goal = null
      looking = 0
    }
    // The most recent direction wins while both are held.
    run.hero.move = ([...held].pop() ?? 0) as -1 | 0 | 1
  }

  function react(events: Event[]) {
    const y = groundY()
    let hits = 0
    for (const event of events) {
      if (event.type === 'hit') {
        const top = y - (event.high ? 128 : 58)
        if (hits++ < 4) fx.float(event.x + (Math.random() - 0.5) * 18, top - 8, String(event.damage), event.foe ? '#fff3b0' : '#ff9c9c', 15)
        fx.burst(event.x, top + 22, event.foe ? '#ffe08a' : '#ff8d8d', { count: 3, speed: 110, size: 3, life: 0.3 })
      } else if (event.type === 'death') {
        fx.burst(event.x, y - (event.kind === 'flyer' ? 100 : 30), event.foe ? ['#b7e36b', '#fff', '#8ac04a'] : ['#9ec9ff', '#fff'], { count: event.kind === 'boss' ? 46 : 12, speed: event.kind === 'boss' ? 320 : 150 })
        if (event.foe) sfx(event.kind === 'boss' ? 'fanfare' : 'kill')
        if (event.kind === 'boss') {
          fx.shake(0.9)
          fx.hitStop(0.16)
          buzz([40, 40, 80])
        }
      } else if (event.type === 'castle') {
        fx.shake(0.45)
        fx.float(CASTLE, y - 130, `-${event.damage}`, '#ff8d8d', 24)
        fx.burst(CASTLE + 30, y - 50, ['#c9ccd8', '#8d93a8'], { count: 12, speed: 170 })
        sfx('hurt')
        buzz(35)
      } else if (event.type === 'slam') {
        moves.landed = clock
        fx.shake(0.7)
        fx.hitStop(0.07)
        fx.burst(event.x + run.hero.facing * 26, y, ['#ffe08a', '#d9b26a', '#fff', '#8a6239'], { count: 34, speed: 300 })
        sfx('boom')
        buzz(45)
      } else if (event.type === 'camp') {
        rattle = 0.16
        battered.sum += event.damage
        if (battered.wait <= 0) {
          fx.float(GATE + 34, y - 112, String(battered.sum), '#fff3b0', 19)
          sfx('brick')
          battered = { sum: 0, wait: 0.45 }
        }
        fx.burst(GATE + 6, y - 34 - Math.random() * 40, ['#c98a4b', '#7a4a24', '#ffe08a'], { count: 4, speed: 140, size: 4, life: 0.4 })
      } else if (event.type === 'raze') {
        fell = clock
        fx.shake(1)
        fx.hitStop(0.2)
        fx.burst(CAMP + 10, y - 70, ['#ff9a4a', '#ffd23f', '#7a4a24', '#5b3a22'], { count: 70, speed: 360 })
        fx.float(GATE - 20, y - 150, `+${event.bonus}`, '#ffd23f', 36)
        sfx('boom')
        sfx('fanfare')
        buzz([50, 40, 110])
        banner('Enemy camp destroyed!')
      } else if (event.type === 'capture') {
        fx.ring(event.x, y - 70, event.owner === 'ally' ? '#7cc4ff' : '#ff7a6a', 80)
        sfx(event.owner === 'ally' ? 'coin' : 'deny')
        banner(event.owner === 'ally' ? 'Outpost taken: more supplies!' : 'Outpost lost')
      } else if (event.type === 'blast') {
        fx.ring(event.x, y - 20, '#fff2b8', event.radius)
      } else if (event.type === 'heroDown') {
        sfx('leak')
        banner('Hero down! Back in 7 seconds')
      } else if (event.type === 'heroUp') {
        sfx('power')
        fx.ring(run.hero.x, y - 40, '#ffd23f', 80)
      }
      else if (event.type === 'clear') {
        sfx('perfect')
        fx.float(run.hero.x, y - 120, `+${event.bonus}`, '#ffe08a', 28)
        shell.say(`Wave ${event.wave} cleared.`)
        held.clear()
        run.hero.move = 0
        // Let a collapsing camp have its moment.
        if (clock - fell < 1 && !shell.reduce) reveal = window.setTimeout(showPicker, 1400)
        else showPicker()
        persist()
      } else if (event.type === 'over') {
        sfx('boom')
        fx.shake(1)
        fx.burst(CASTLE, y - 60, ['#8d93a8', '#c9ccd8', '#ff9a4a'], { count: 60, speed: 320 })
        persist()
        ending = window.setTimeout(shell.showMenu, shell.reduce ? 200 : 1100)
      }
    }
  }

  function health(x: number, y: number, unit: Unit, foe: boolean) {
    if (unit.hp >= unit.max && unit.kind !== 'hero') return
    const w = unit.kind === 'boss' ? 90 : unit.kind === 'hero' ? 46 : 32
    ctx.fillStyle = '#141433cc'
    ctx.beginPath()
    ctx.roundRect(x - w / 2 - 1.5, y - 1.5, w + 3, 8, 4)
    ctx.fill()
    ctx.fillStyle = unit.kind === 'hero' ? '#ffd23f' : foe ? '#ff6a5c' : '#5fd68a'
    ctx.beginPath()
    ctx.roundRect(x - w / 2, y, Math.max(3, w * Math.max(0, unit.hp / unit.max)), 5, 2.5)
    ctx.fill()
  }

  /** Pick the hero's frame, and how high off the ground it sits. */
  function heroPose(): { frame: string; lift: number; arc: number } {
    const { hero } = run
    const pose = (frame: string, lift = 0, arc = -1) => ({ frame: `hero${frame}`, lift, arc })
    if (hero.leap) {
      const t = 1 - hero.leap / SLAM.leap
      return t < 0.22 ? pose('-slam0') : pose('-slam1', shell.reduce ? 0 : Math.sin((t - 0.22) / 0.78 * Math.PI * 0.86) * 54)
    }
    const landed = clock - moves.landed
    if (landed < 0.2) return pose('-slam2')
    if (landed < 0.42 && !hero.moving) return pose('-slam3')
    if (clock - moves.rallied < 0.75 && !hero.moving) return pose('-misc0')
    const style = moves.swings % 2 ? '-thrust' : '-slash'
    if (hero.swing > 0) {
      const t = 1 - hero.swing / 0.3
      return pose(`${style}${t < 0.14 ? 1 : t < 0.58 ? 2 : 3}`, 0, t)
    }
    if (hero.moving) return pose(`-run${Math.floor(Math.abs(hero.x) / 19) % 4}`)
    // Draw the sword back just before the next blow.
    const close = run.foes.some(foe => Math.abs(foe.x - hero.x) < 66) || (run.camp > 0 && GATE - hero.x < 62)
    if (close && hero.wait < 0.2) return pose(`${moves.swings % 2 ? '-slash' : '-thrust'}0`)
    return hero.hurt > 0 ? pose('-misc1') : pose('0')
  }

  function drawHero(y: number) {
    const { hero } = run
    if (hero.swing > moves.last) moves.swings++
    moves.last = hero.swing
    if (hero.down > 0) {
      // Drop to the knees, fall, then fade until the castle sends the hero back.
      const gone = 7 - hero.down
      const alpha = Math.min(1, Math.max(0, (3.2 - gone) / 0.8))
      if (alpha > 0) drawFrame(ctx, atlas, gone < 0.5 ? 'hero-misc2' : 'hero-misc3', hero.x, y, { scale: SIZE.hero / atlas.frames.hero0[3], flip: hero.facing < 0, alpha })
      return
    }
    const { frame, lift, arc } = heroPose()
    character(hero, false, y, frame, lift)
    if (arc < 0 || arc > 0.75 || shell.reduce) return
    // The blade leaves a bright crescent, downward for a slash and upward for a rising cut.
    const up = moves.swings % 2 === 1
    const sweep = Math.min(1, arc / 0.4)
    ctx.save()
    ctx.translate(hero.x + hero.facing * 12, y - 36)
    ctx.scale(hero.facing, up ? -1 : 1)
    ctx.globalAlpha = Math.min(1, (0.75 - arc) * 2.4)
    for (const [color, wide] of [['#ffb52e', 15], ['#fff6c8', 7]] as const) {
      const from = -1.75
      const to = from + 2.5 * sweep
      ctx.fillStyle = color
      ctx.beginPath()
      ctx.arc(0, 0, 52, from, to)
      ctx.arc(-wide * 0.55, wide * 0.1, 52 - wide * 0.5, to, from, true)
      ctx.closePath()
      ctx.fill()
    }
    ctx.restore()
  }

  function character(unit: Unit, foe: boolean, y: number, pose = '', lift = 0) {
    const { kind } = unit
    const size = SIZE[kind]
    const base = atlas.frames[`${kind}0`]
    const phase = clock * (kind === 'climber' ? 15 : kind === 'brute' || kind === 'boss' ? 7 : 10) + unit.id
    const flying = kind === 'flyer'
    let frame = 0
    if (kind !== 'ram' && !pose) {
      if (unit.swing > 0) frame = 3
      else if (flying) frame = Math.sin(phase) > 0 ? 1 : 2
      else if (unit.moving) frame = [1, 0, 2, 0][Math.floor(phase / 1.6) % 4]
    }
    const bob = shell.reduce ? 0 : flying ? Math.sin(phase * 0.4) * 7 : unit.moving && !pose ? Math.abs(Math.sin(phase)) * 3 : 0
    const breath = shell.reduce || unit.moving ? 0 : Math.sin(clock * 3 + unit.id) * 0.018
    const lunge = unit.swing > 0 ? Math.sin((0.3 - unit.swing) / 0.3 * Math.PI) * 7 * unit.facing : 0
    const x = unit.x + lunge
    const foot = y - bob - lift - (flying ? 84 : 0)
    ctx.fillStyle = '#10204038'
    ctx.beginPath()
    ctx.ellipse(unit.x, y + 1, size * 0.32 * (1 - lift / 130), 5 * (1 - lift / 130), 0, 0, Math.PI * 2)
    ctx.fill()
    drawFrame(ctx, atlas, pose || `${kind}${frame}`, x, foot, {
      scale: size / base[3],
      flip: unit.facing < 0,
      tilt: unit.stun > 0 ? Math.sin(clock * 20) * 0.08 : unit.hurt > 0 && !pose ? -0.1 : 0,
      sx: 1 - breath, sy: 1 + breath,
    })
    if (unit.stun > 0) {
      ctx.fillStyle = '#ffe066'
      for (let i = 0; i < 3; i++) {
        const a = clock * 6 + i * 2.1
        ctx.beginPath()
        ctx.arc(x + Math.cos(a) * 16, foot - size - 6 + Math.sin(a) * 4, 3, 0, Math.PI * 2)
        ctx.fill()
      }
    }
    health(x, foot - size - 12, unit, foe)
  }

  function drawCamp(y: number) {
    const left = run.camp / run.campMax
    const fallen = left <= 0
    const name = fallen ? 'camp1' : 'camp0'
    const jolt = rattle > 0 && !shell.reduce ? Math.sin(clock * 90) * 2.5 : 0
    drawFrame(ctx, atlas, name, CAMP + 20 + jolt, y + 5, { scale: (fallen ? 160 : 170) / atlas.frames[name][3] })
    // Fires spread as the camp weakens.
    const fires = fallen ? 4 : left < 0.3 ? 3 : left < 0.6 ? 2 : left < 0.85 ? 1 : 0
    for (let i = 0; i < fires; i++) {
      const x = CAMP - 34 + [0, 74, 34, 108][i]
      const base = y - [22, 40, 74, 14][i]
      const flick = shell.reduce ? 0 : Math.sin(clock * 13 + i * 2)
      for (const [color, size] of [['#ff6a1f', 1], ['#ffc83d', 0.62]] as const) {
        ctx.fillStyle = color
        ctx.beginPath()
        ctx.moveTo(x - 10 * size, base)
        ctx.quadraticCurveTo(x - 11 * size, base - 14 * size, x + flick * 3, base - (30 + flick * 5) * size)
        ctx.quadraticCurveTo(x + 11 * size, base - 14 * size, x + 10 * size, base)
        ctx.quadraticCurveTo(x, base + 6 * size, x - 10 * size, base)
        ctx.fill()
      }
    }
    if (fallen) return
    ctx.fillStyle = '#141433cc'
    ctx.beginPath()
    ctx.roundRect(CAMP - 42, y - 194, 124, 13, 6.5)
    ctx.fill()
    ctx.fillStyle = '#ff6a5c'
    ctx.beginPath()
    ctx.roundRect(CAMP - 40, y - 192, Math.max(6, 120 * left), 9, 4.5)
    ctx.fill()
  }

  function draw() {
    const { w, h, scale, dpr } = view
    const scene = SCENES[Math.floor((run.wave - 1) / 3) % SCENES.length]
    const y = groundY()
    ctx.setTransform(scale * dpr, 0, 0, scale * dpr, 0, 0)
    const sky = ctx.createLinearGradient(0, 0, 0, y)
    sky.addColorStop(0, scene.sky[0])
    sky.addColorStop(1, scene.sky[1])
    ctx.fillStyle = sky
    ctx.fillRect(0, 0, w, h)
    if (scene.stars) {
      ctx.fillStyle = '#ffffffcc'
      for (let i = 0; i < 40; i++) ctx.fillRect((i * 97.3 + 13) % w, (i * 53.7) % (y * 0.6), i % 4 ? 1.5 : 2.5, i % 4 ? 1.5 : 2.5)
    }
    ctx.globalAlpha = scene.stars ? 0.14 : 0.8
    for (let i = 0; i < 6; i++) {
      const size = 90 + (i * 37) % 70
      const span = w + 240
      const x = (((i * 211 - camera * 0.08 + clock * (3 + i % 3)) % span) + span) % span - 170
      ctx.drawImage(cloud, x, 44 + (i * 71) % Math.max(60, y * 0.42), size, size * 0.367)
    }
    ctx.globalAlpha = 1
    drawStrip(ctx, hills, camera * 0.18, y + 6, Math.min(300, h * 0.46), w)
    drawStrip(ctx, trees, camera * 0.5, y + 8, Math.min(170, h * 0.3), w)
    drawStrip(ctx, ground, camera, h, h - y + 12, w)
    // One tint over the scenery sets the time of day and leaves characters bright.
    ctx.fillStyle = scene.tint
    ctx.fillRect(0, 0, w, h)

    ctx.save()
    ctx.translate(-camera, 0)
    fx.begin(ctx)
    for (const post of run.outposts) {
      const frame = atlas.frames.outpost0
      const size = 128
      drawFrame(ctx, atlas, 'outpost0', post.x, y + 2, { scale: size / frame[3] })
      const top = y - size + 3
      const wave = shell.reduce ? 0 : Math.sin(clock * 4 + post.x) * 4
      const lift = 1 - Math.abs(post.hold)
      if (post.hold) {
        ctx.fillStyle = post.hold > 0 ? '#3d8bff' : '#e5463a'
        ctx.strokeStyle = '#1b1838'
        ctx.lineWidth = 2
        ctx.beginPath()
        ctx.moveTo(post.x + 1, top + lift * 26)
        ctx.quadraticCurveTo(post.x + 18, top + lift * 26 - 3 + wave, post.x + 36, top + 6 + lift * 26 + wave)
        ctx.quadraticCurveTo(post.x + 18, top + 15 + lift * 26 + wave, post.x + 1, top + 20 + lift * 26)
        ctx.closePath()
        ctx.fill()
        ctx.stroke()
      }
    }
    drawCamp(y)
    const damaged = run.phase === 'over'
    drawFrame(ctx, atlas, 'castle0', CASTLE - 48, y + 6, { scale: 232 / atlas.frames.castle0[3], tilt: damaged ? -0.12 : 0, sy: damaged ? 0.7 : 1 })

    const all: [Unit, boolean][] = [...run.allies.map(unit => [unit, false] as [Unit, boolean]), ...run.foes.map(unit => [unit, true] as [Unit, boolean])]
    // Three shallow rows keep a crowd readable.
    for (let row = 0; row < 3; row++) {
      for (const [unit, foe] of all) if (unit.id % 3 === row) character(unit, foe, y + row * 7)
    }
    if (run.hero.down <= 0) {
      if (run.rallied > 0) {
        ctx.strokeStyle = '#ffd23f99'
        ctx.lineWidth = 3
        ctx.beginPath()
        ctx.ellipse(run.hero.x, y + 10, 36 + Math.sin(clock * 8) * 3, 9, 0, 0, Math.PI * 2)
        ctx.stroke()
      }
    }
    drawHero(y + 10)
    if (run.hero.goal !== null) {
      ctx.strokeStyle = '#ffffffaa'
      ctx.lineWidth = 2.5
      ctx.beginPath()
      ctx.ellipse(run.hero.goal, y + 12, 13, 4, 0, 0, Math.PI * 2)
      ctx.stroke()
    }
    for (const shot of run.shots) {
      const total = Math.max(1, Math.abs(shot.to - shot.from))
      const t = Math.min(1, Math.abs(shot.x - shot.from) / total)
      const end = shot.high ? 108 : 32
      const start = shot.foe ? 118 : 38
      const sy = y - start - (end - start) * t - Math.sin(t * Math.PI) * Math.min(46, total * 0.2)
      if (shot.kind === 'bolt') {
        ctx.fillStyle = '#8be9ff66'
        ctx.beginPath()
        ctx.arc(shot.x, sy, 12, 0, Math.PI * 2)
        ctx.fill()
        ctx.fillStyle = '#e8fbff'
        ctx.beginPath()
        ctx.arc(shot.x, sy, 6, 0, Math.PI * 2)
        ctx.fill()
      } else {
        const dir = Math.sign(shot.to - shot.from) || 1
        ctx.strokeStyle = shot.foe ? '#a3231c' : '#3a2418'
        ctx.lineWidth = 3
        ctx.beginPath()
        ctx.moveTo(shot.x - 13 * dir, sy + (0.5 - t) * 8)
        ctx.lineTo(shot.x + 7 * dir, sy - (0.5 - t) * 5)
        ctx.stroke()
      }
    }
    fx.end(ctx)
    ctx.restore()

    if (scene.snow && !shell.reduce) {
      ctx.fillStyle = '#fffffff0'
      for (let i = 0; i < 46; i++) {
        const sx = (i * 83.1 + Math.sin(clock + i) * 14 - camera * 0.7) % w
        ctx.beginPath()
        ctx.arc(sx < 0 ? sx + w : sx, (i * 47.7 + clock * (34 + i % 5 * 9)) % h, 1.5 + i % 3 * 0.7, 0, Math.PI * 2)
        ctx.fill()
      }
    }
    // Point at trouble the player can't see.
    const threat = run.foes.filter(foe => foe.x < camera - 10)
    if (threat.length) edge(18, y - 60, -1, threat.length)
    const ahead = run.foes.filter(foe => foe.x > camera + w + 10)
    if (ahead.length) edge(w - 18, y - 60, 1, ahead.length)
    drawMap()
  }

  function edge(x: number, y: number, dir: number, count: number) {
    ctx.fillStyle = '#e5463a'
    ctx.beginPath()
    ctx.moveTo(x + dir * 12, y)
    ctx.lineTo(x - dir * 5, y - 12)
    ctx.lineTo(x - dir * 5, y + 12)
    ctx.fill()
    ctx.font = '800 14px "Outfit Variable", sans-serif'
    ctx.textAlign = 'center'
    ctx.fillStyle = '#fff'
    ctx.fillText(String(count), x - dir * 2, y + 28)
  }

  function drawMap() {
    const { width, height } = map
    const at = (x: number) => x / FIELD * width
    const unit = height / 22
    mapCtx.clearRect(0, 0, width, height)
    mapCtx.fillStyle = '#ffffff26'
    mapCtx.fillRect(at(camera), 0, at(view.w), height)
    const dot = (x: number, color: string, size: number, y = height / 2) => {
      mapCtx.fillStyle = color
      mapCtx.beginPath()
      mapCtx.arc(at(x), y, size * unit, 0, Math.PI * 2)
      mapCtx.fill()
    }
    mapCtx.fillStyle = '#7cc4ff'
    mapCtx.fillRect(at(CASTLE) - 4 * unit, height * 0.2, 6 * unit, height * 0.6)
    mapCtx.fillStyle = '#ff7a6a'
    mapCtx.globalAlpha = run.camp > 0 ? 1 : 0.35
    mapCtx.fillRect(at(CAMP) - 2 * unit, height * 0.2, 6 * unit, height * 0.6)
    mapCtx.globalAlpha = 1
    for (const post of run.outposts) {
      mapCtx.fillStyle = post.owner === 'ally' ? '#4d9dff' : post.owner === 'enemy' ? '#ff5a4a' : '#ffffff99'
      mapCtx.fillRect(at(post.x) - 2 * unit, height * 0.25, 4 * unit, height * 0.5)
    }
    for (const ally of run.allies) dot(ally.x, '#8fd0ff', 2.6, height * 0.64)
    for (const foe of run.foes) dot(foe.x, '#ff6a5c', foe.kind === 'boss' ? 6 : 3, height * 0.36)
    if (run.hero.down <= 0) dot(run.hero.x, '#ffd23f', 4.4)
  }

  // Tap the field to send the hero; drag to look around.
  let drag: { x: number; camera: number; moved: boolean } | null = null
  const limit = (x: number) => Math.max(-20, Math.min(FIELD + 60 - view.w, x))
  canvas.onpointerdown = event => {
    if (!event.isPrimary || event.button !== 0) return
    canvas.setPointerCapture(event.pointerId)
    drag = { x: event.clientX, camera, moved: false }
  }
  canvas.onpointermove = event => {
    if (!drag) return
    const dx = event.clientX - drag.x
    if (Math.abs(dx) > 9) drag.moved = true
    if (!drag.moved) return
    looking = 2.6
    camera = limit(drag.camera - dx / view.scale)
  }
  canvas.onpointerup = event => {
    if (drag && !drag.moved && shell.playing() && run.phase === 'battle' && run.hero.down <= 0) {
      const box = canvas.getBoundingClientRect()
      run.hero.goal = Math.max(CASTLE + 40, Math.min(GATE - 16, camera + (event.clientX - box.left) / view.scale))
      looking = 0
    }
    drag = null
  }
  canvas.onpointercancel = () => { drag = null }
  shell.get('.map').onclick = event => {
    const box = map.getBoundingClientRect()
    camera = limit((event.clientX - box.left) / box.width * FIELD - view.w / 2)
    looking = 3
  }
  for (const button of shell.main.querySelectorAll<HTMLButtonElement>('[data-move]')) {
    const dir = Number(button.dataset.move)
    button.onpointerdown = event => {
      if (!shell.playing()) return
      button.setPointerCapture(event.pointerId)
      hold(dir, true)
    }
    button.onpointerup = button.onpointercancel = button.onlostpointercapture = () => hold(dir, false)
  }
  for (const button of buttons) {
    button.onclick = () => {
      if (button.dataset.troop) sendTroop(button.dataset.troop as TroopKind)
      else ability(button.dataset.ability as Ability)
    }
  }
  shell.listen('keyup', event => {
    const key = event.key.toLowerCase()
    if (key === 'arrowleft' || key === 'a') hold(-1, false)
    if (key === 'arrowright' || key === 'd') hold(1, false)
  })

  let saved = 0
  shell.loop(dt => {
    clock += dt
    rattle = Math.max(0, rattle - dt)
    battered.wait -= dt
    looking = drag?.moved ? 2.6 : Math.max(0, looking - dt)
    if (!looking) {
      const target = limit(run.hero.x - view.w * 0.38)
      camera = shell.reduce ? target : ease(camera, target, dt, 5)
    }
    react(step(run, fx.step(dt)))
    hud()
    saved += dt
    if (saved > 5) {
      saved = 0
      persist()
    }
  }, draw)

  const observer = new ResizeObserver(resize)
  observer.observe(canvas)
  shell.onDestroy(() => {
    observer.disconnect()
    window.clearTimeout(ending)
    window.clearTimeout(reveal)
    window.clearTimeout(bannerTimer)
  })
  camera = limit(run.hero.x - view.w * 0.38)
  resize()
  hud()
  showPicker()
  shell.start()
  if (run.phase === 'battle' && run.time < 1) banner('Hold your castle and break the enemy camp!')
  return shell
}
