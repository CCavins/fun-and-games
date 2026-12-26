import { icon } from '../icons.ts'
import { buzz, comboNote, sfx } from '../game/audio.ts'
import { Fx, ease } from '../fx.ts'
import { mountShell, sharpCanvas } from '../shell.ts'
import { drawStrip, loadImage } from '../sprites.ts'
import { isDaily } from '../slot.ts'
import toys from './toys.webp'
import barrelUrl from './barrel.webp'
import carriageUrl from './carriage.webp'
import far from './far.webp'
import near from './near.webp'
import bunnyUrl from './skins/bunny.webp'
import pigUrl from './skins/pig.webp'
import frogUrl from './skins/frog.webp'
import catUrl from './skins/cat.webp'
import pandaUrl from './skins/panda.webp'
import foxUrl from './skins/fox.webp'
import sharkUrl from './skins/shark.webp'
import dragonUrl from './skins/dragon.webp'
import {
  EXTRAS, MAX_STOCK, MILESTONES, PER_METRE, ROCKET, SKINS, TRAILS, UPGRADES, VIEW_H, VIEW_W, aimAngle, aimPower, earnings, metres, price, rocket, startFlight, step, tap,
  type Event, type Extra, type Flight, type Item, type Skin, type Upgrade,
} from './game.ts'
import { loadCamp, saveCamp } from './storage.ts'
import './play.css'

/** Where the snow is drawn on screen while the penguin flies low. */
const SNOW = VIEW_H - 56
/** Where the barrel turns, measured from the snow line at the cannon. */
const PIVOT = -51
/** From the pivot to the mouth of the barrel. */
const MUZZLE = 69
const KEYS = [' ', 'arrowup', 'w', 'enter']
const BOOST_KEYS = ['shift', 'arrowright', 'd', 'b']
const ROCKET_KEYS = ['r', 'x']
/** Each sheet holds the same four poses in a row: flying, tumbling, sliding, dazed. */
const skinArt: Record<Skin, string> = {
  penguin: toys, bunny: bunnyUrl, pig: pigUrl, frog: frogUrl, cat: catUrl, panda: pandaUrl, fox: foxUrl, shark: sharkUrl, dragon: dragonUrl,
}
const coin = '<i class="fling-coin" aria-hidden="true"></i>'

export async function mountFling(root: HTMLElement) {
  const [art, hills, drifts, barrel, carriage] = await Promise.all([toys, far, near, barrelUrl, carriageUrl].map(loadImage))
  const camp = loadCamp()
  let hero = await loadImage(skinArt[camp.skin]).catch(() => art)
  // The daily flight gives everyone the same course and the same kit.
  const daily = isDaily()
  const kit = () => daily ? { cannon: 2, jetpack: 2, glider: 2, belly: 2, magnet: 2 } : camp.levels
  // No power-ups on the daily flight, so it stays the same for everyone.
  const load = (seed?: number) => startFlight(kit(), seed, daily || !camp.armed ? [] : [camp.armed])
  let flight: Flight = load()
  let previousBest = camp.best
  let camX = -90
  let lift = 0
  let clock = 0
  let combo = 0
  let panelTimer = 0
  // Things that only exist to be looked at. Each remembers how long ago it happened.
  let fired = 9
  let punch = 9
  const smoke: { x: number; y: number; vx: number; vy: number; age: number; life: number; size: number }[] = []
  const pops: { x: number; y: number; drift: number; age: number }[] = []
  const boings = new Map<number, number>()
  const pointers = new Set<number>()
  const keys = new Set<string>()
  /** Fingers and keys on the boost button. */
  const boosts = new Set<number | string>()

  const shell = mountShell(root, {
    id: 'fling',
    name: 'Penguin Fling',
    countdown: () => flight.phase === 'flight',
    body: `
      <div class="hud-row fling-stats">
        <span>${coin}<b data-coins></b></span>
        <strong data-distance></strong>
        <span>${icon('trophy')} <b data-best></b></span>
      </div>
      <div class="field fit"><canvas aria-label="Snowfield. Tap to aim and fire. Hold anywhere to glide, or hold Boost to boost."></canvas></div>
      <div class="fling-foot">
        <p class="hint" data-hint></p>
        <button type="button" data-shop-open>Shop</button>
        <div class="glide-pad" data-glide hidden><b>Glide</b><small>Hold anywhere</small></div>
        <button type="button" class="rocket" data-rocket tabindex="-1" hidden aria-label="Fire a rescue rocket"><b>Rocket</b><small></small></button>
        <button type="button" class="boost" data-boost tabindex="-1" hidden><b>Boost</b><span><i></i></span></button>
      </div>
      <div class="sheet fling-shop" data-shop hidden></div>`,
    isOver: () => flight.phase === 'done',
    score: () => metres(flight),
    previousBest: () => previousBest,
    summary: () => `${metres(flight).toLocaleString()} m · Best ${camp.best.toLocaleString()} m`,
    goal: () => {
      const next = MILESTONES.find(goal => goal.metres > camp.best)
      return next && !daily ? `Next reward: ${next.coins} coins at ${next.metres.toLocaleString()} m` : ''
    },
    save: persist,
    onPause() {
      window.clearTimeout(panelTimer)
      release()
    },
    onResume() {
      if (flight.phase === 'done' && shell.get('[data-shop]').hidden) showShop()
    },
    restart: again,
    onKey(event) {
      const key = event.key.toLowerCase()
      if (BOOST_KEYS.includes(key) && flight.phase === 'flight') {
        event.preventDefault()
        boosts.add(key)
        return
      }
      if (ROCKET_KEYS.includes(key) && flight.phase === 'flight') {
        event.preventDefault()
        if (!event.repeat) blast()
        return
      }
      if (!KEYS.includes(key) || !shell.get('[data-shop]').hidden) return
      event.preventDefault()
      if (!event.repeat) press()
      keys.add(key)
    },
  })
  const fx = new Fx(shell.reduce)
  const canvas = shell.get<HTMLCanvasElement>('canvas')
  const ctx = sharpCanvas(canvas, VIEW_W, VIEW_H)
  shell.listen('keyup', event => {
    keys.delete(event.key.toLowerCase())
    boosts.delete(event.key.toLowerCase())
  })

  function release() {
    pointers.clear()
    keys.clear()
    boosts.clear()
  }

  function press() {
    if (!shell.playing() || (flight.phase !== 'aim' && flight.phase !== 'power')) return
    const events = tap(flight)
    if (!events.length) sfx('place')
    // A packed power-up is used up by the launch.
    else if (!daily && camp.armed) {
      camp.stock[camp.armed]--
      camp.armed = null
      saveCamp(camp)
    }
    react(events)
  }

  const surface = shell.main
  surface.onpointerdown = event => {
    if ((event.target as Element).closest('button, a, dialog, header, [data-shop]')) return
    event.preventDefault()
    pointers.add(event.pointerId)
    try { surface.setPointerCapture(event.pointerId) } catch { /* A synthetic pointer cannot be captured. */ }
    press()
  }
  function blast() {
    if (daily || !camp.stock.rocket || !shell.playing() || flight.phase !== 'flight') return
    camp.stock.rocket--
    saveCamp(camp)
    react(rocket(flight))
    hud()
  }
  const launcher = shell.get<HTMLButtonElement>('[data-rocket]')
  launcher.onpointerdown = event => {
    event.preventDefault()
    blast()
  }
  const booster = shell.get<HTMLButtonElement>('[data-boost]')
  booster.onpointerdown = event => {
    event.preventDefault()
    if (!shell.playing() || flight.phase !== 'flight') return
    boosts.add(event.pointerId)
    try { booster.setPointerCapture(event.pointerId) } catch { /* A synthetic pointer cannot be captured. */ }
    if (flight.fuel > 0) buzz(12)
    else sfx('deny')
  }
  booster.onpointerup = booster.onpointercancel = booster.onlostpointercapture = event => { boosts.delete(event.pointerId) }
  booster.oncontextmenu = event => event.preventDefault()
  const gliding = () => pointers.size > 0 || keys.size > 0
  surface.onpointerup = surface.onpointercancel = surface.onlostpointercapture = event => { pointers.delete(event.pointerId) }

  function again() {
    window.clearTimeout(panelTimer)
    previousBest = camp.best
    flight = load()
    camX = -90
    lift = 0
    combo = 0
    fired = punch = 9
    smoke.length = pops.length = 0
    boings.clear()
    fx.clear()
    release()
    shell.get('[data-shop]').hidden = true
    hud()
  }

  type Tab = 'upgrades' | 'power' | 'skins' | 'trails'
  const TABS: [Tab, string][] = [['upgrades', 'Upgrades'], ['power', 'Power-ups'], ['skins', 'Characters'], ['trails', 'Trails']]
  let tab: Tab = UPGRADES.every(item => price(camp.levels[item.id]) === null) ? 'power' : 'upgrades'
  /** The pricey thing that was tapped once. A second tap buys it. */
  let asking = ''
  const cash = (cost: number) => `${coin}${cost.toLocaleString()}`

  /** The workshop doubles as the results card after a flight. */
  function showShop(results = '') {
    const panel = shell.get('[data-shop]')
    if (results) panel.dataset.results = results
    else if (flight.phase !== 'done') delete panel.dataset.results
    const goods = daily ? '<p>The daily flight gives everyone the same kit.</p>' : `
      <div class="tabs" role="tablist">${TABS.map(([id, name]) => `<button type="button" role="tab" data-tab="${id}" aria-selected="${id === tab}">${name}</button>`).join('')}</div>
      <div class="goods" data-goods>${{ upgrades: upgradeList, power: powerList, skins: skinGrid, trails: trailList }[tab]()}</div>`
    panel.innerHTML = `${panel.dataset.results ?? '<h2>Shop</h2>'}
      <p class="bank">${coin}<b>${camp.coins.toLocaleString()}</b> to spend</p>
      ${goods}
      <button type="button" class="primary" data-go>${flight.phase === 'done' ? 'Fly again' : 'Back to the cannon'}</button>`
    panel.hidden = false
  }

  function upgradeList(): string {
    return `<ul>${UPGRADES.map(item => {
      const level = camp.levels[item.id]
      const cost = price(level)
      return `<li>
        <span><b>${item.name}</b><small>${item.does}</small><em aria-label="Level ${level} of 8">${'<i class="on"></i>'.repeat(level)}${'<i></i>'.repeat(8 - level)}</em></span>
        <button type="button" data-buy="${item.id}" ${cost === null || cost > camp.coins ? 'disabled' : ''}>${cost === null ? 'Max' : cash(cost)}</button>
      </li>`
    }).join('')}</ul>`
  }

  function powerList(): string {
    const row = (item: { id: Item; name: string; does: string; cost: number }, use: string) => {
      const have = camp.stock[item.id]
      return `<li class="power ${camp.armed === item.id ? 'on' : ''}">
        <span><b>${item.name}</b><u>×${have}</u><small>${item.does}</small></span>
        ${use}<button type="button" data-stock="${item.id}" ${item.cost > camp.coins || have >= MAX_STOCK ? 'disabled' : ''}>${asking === item.id ? 'Buy?' : cash(item.cost)}</button>
      </li>`
    }
    return `<ul>
      <li class="head">Pack one per flight. Used up at launch.</li>
      ${EXTRAS.map(item => row(item, camp.stock[item.id] ? `<button type="button" class="use" data-arm="${item.id}" aria-pressed="${camp.armed === item.id}">${camp.armed === item.id ? 'Packed ✓' : 'Pack'}</button>` : '')).join('')}
      <li class="head">Use as many as you have, any time in the air.</li>
      ${row(ROCKET, '')}
    </ul>`
  }

  function skinGrid(): string {
    return `<div class="skins">${SKINS.map(item => {
      const owned = camp.skins.includes(item.id)
      const on = camp.skin === item.id
      return `<button type="button" data-skin="${item.id}" class="${owned ? '' : 'locked'}" aria-pressed="${on}" ${!owned && item.cost > camp.coins ? 'disabled' : ''}>
        <i class="${item.id === 'penguin' ? 'first' : ''}" style="background-image:url(${skinArt[item.id]})"></i><b>${item.name}</b>
        <span>${on ? 'Flying ✓' : owned ? 'Use' : asking === item.id ? 'Buy?' : cash(item.cost)}</span></button>`
    }).join('')}</div>`
  }

  function trailList(): string {
    return `<ul>${TRAILS.map(item => {
      const owned = camp.trails.includes(item.id)
      const on = camp.trail === item.id
      return `<li>
        <span><b>${item.name}</b><em class="swatch" style="background:linear-gradient(90deg, ${item.colors.join(', ')})"></em></span>
        <button type="button" data-trail="${item.id}" aria-pressed="${on}" ${!owned && item.cost > camp.coins ? 'disabled' : ''}>${on ? 'On ✓' : owned ? 'Use' : asking === item.id ? 'Buy?' : cash(item.cost)}</button>
      </li>`
    }).join('')}</ul>`
  }

  /** Redraw the shop in place, and get an unfired flight ready with what was chosen. */
  function refresh() {
    const scroll = shell.get('[data-goods]').scrollTop
    showShop()
    shell.get('[data-goods]').scrollTop = scroll
    if (flight.phase === 'aim' || flight.phase === 'power') flight = load(flight.seed)
    hud()
  }

  function changed(sound: 'upgrade' | 'place') {
    asking = ''
    sfx(sound)
    if (sound === 'upgrade') buzz(20)
    saveCamp(camp)
    refresh()
  }

  /** Big prices take a second tap. True once the coins are spent. */
  function pay(id: string, cost: number): boolean {
    if (cost > camp.coins) return false
    if (asking !== id) {
      asking = id
      sfx('flip')
      refresh()
      return false
    }
    camp.coins -= cost
    return true
  }

  function wear(skin: Skin) {
    void loadImage(skinArt[skin]).then(image => { if (camp.skin === skin) hero = image })
  }

  shell.get('[data-shop]').onclick = event => {
    const button = (event.target as Element).closest('button')
    if (!button) return
    const { buy, tab: picked, stock, arm, skin: skinId, trail: trailId } = button.dataset
    if (picked) {
      tab = picked as Tab
      asking = ''
      sfx('flip')
      showShop()
    } else if (buy) {
      const cost = price(camp.levels[buy as Upgrade])
      if (cost === null || cost > camp.coins) return
      camp.coins -= cost
      camp.levels[buy as Upgrade]++
      changed('upgrade')
    } else if (stock) {
      const item = [...EXTRAS, ROCKET].find(item => item.id === stock)!
      if (camp.stock[item.id] >= MAX_STOCK || !pay(item.id, item.cost)) return
      camp.stock[item.id]++
      changed('upgrade')
    } else if (arm) {
      camp.armed = camp.armed === arm ? null : arm as Extra
      changed('place')
    } else if (skinId) {
      const item = SKINS.find(item => item.id === skinId)!
      const owned = camp.skins.includes(item.id)
      if (!owned && !pay(item.id, item.cost)) return
      if (!owned) camp.skins.push(item.id)
      camp.skin = item.id
      wear(item.id)
      changed(owned ? 'place' : 'upgrade')
    } else if (trailId) {
      const item = TRAILS.find(item => item.id === trailId)!
      const owned = camp.trails.includes(item.id)
      if (!owned && !pay(item.id, item.cost)) return
      if (!owned) camp.trails.push(item.id)
      camp.trail = camp.trail === item.id ? null : item.id
      changed(owned ? 'place' : 'upgrade')
    } else if (button.hasAttribute('data-go')) {
      sfx('place')
      asking = ''
      if (flight.phase === 'done') {
        shell.renew()
        again()
      } else shell.get('[data-shop]').hidden = true
    }
  }
  shell.get('[data-shop-open]').onclick = () => {
    if (flight.phase === 'aim' || flight.phase === 'power') showShop()
  }

  function land() {
    const far = metres(flight)
    const earned = earnings(flight, camp.best)
    const record = far > camp.best
    const total = earned.picked + earned.distance + earned.bonus
    camp.best = Math.max(camp.best, far)
    camp.coins += daily ? 0 : total
    camp.flights++
    saveCamp(camp)
    const rewards = shell.conclude()
    const results = `
      <h2>${record ? 'New record!' : far >= previousBest * 0.8 ? 'Great flight!' : 'Splat!'}</h2>
      <p class="far">${far.toLocaleString()} m</p>
      ${daily ? '' : `<p class="earned">+${total} coins: ${earned.distance} distance, ${earned.picked} picked up${earned.bonus ? `, ${earned.bonus} milestone` : ''}</p>`}
      ${rewards ? `<ul class="rewards">${rewards}</ul>` : ''}`
    shell.say(`You flew ${far} metres.`)
    hud()
    panelTimer = window.setTimeout(() => showShop(results), shell.reduce ? 300 : 900)
  }

  function react(events: Event[]) {
    for (const event of events) {
      const x = event.x
      const y = -event.y
      if (event.type === 'launch') {
        sfx('boom')
        buzz(40)
        fx.shake(0.6)
        const turn = flight.angle * Math.PI / 180
        const mx = Math.cos(turn) * MUZZLE
        const my = PIVOT - Math.sin(turn) * MUZZLE
        fx.burst(mx, my, ['#fff', '#ffd23f', '#ff8a3d'], { count: 26, speed: 260, gravity: 60 })
        if (!shell.reduce) {
          fired = 0
          for (let i = 0; i < 16; i++) {
            const pace = 40 + Math.random() * 190
            const way = turn + (Math.random() - 0.5) * 0.9
            smoke.push({ x: mx, y: my, vx: Math.cos(way) * pace, vy: -Math.sin(way) * pace, age: 0, life: 0.6 + Math.random() * 0.6, size: 9 + Math.random() * 13 })
          }
        }
      } else if (event.type === 'coin') {
        comboNote(combo++ % 10)
        fx.burst(x, y, '#ffd23f', { count: 5, speed: 80, size: 2.5, life: 0.3 })
      } else if (event.type === 'balloon') {
        sfx('perfect')
        buzz(20)
        fx.shake(0.35)
        fx.hitStop(0.045)
        fx.ring(x, y, '#fff', 74)
        fx.burst(x, y, ['#fff', '#ffd9dd'], { count: 12, speed: 240, size: 2.6, life: 0.35, gravity: 0 })
        fx.float(x + 30, y - 34, 'Pop!', '#fff', 24)
        if (!shell.reduce) {
          pops.push({ x, y, drift: flight.vx * 0.5, age: 0 })
          punch = 0
        }
      } else if (event.type === 'trampoline') {
        sfx('bounce')
        buzz(25)
        fx.shake(0.25)
        fx.ring(x, -30, '#fff', 80)
        fx.burst(x, -30, ['#fff', '#ffd23f'], { count: 14, speed: 200, size: 3, life: 0.4 })
        fx.float(x + 30, -70, 'Boing!', '#ffd23f', 24)
        if (!shell.reduce) {
          boings.set(x, 0)
          punch = 0
        }
      } else if (event.type === 'snowman') {
        sfx('hurt')
        fx.shake(0.5)
        fx.burst(x, y, '#fff', { count: 30, speed: 190 })
        fx.float(x, y - 40, 'Oof!', '#fff', 18)
      } else if (event.type === 'bounce') {
        sfx('land')
        fx.burst(x, -6, '#fff', { count: 12, speed: 110, size: 3 })
      } else if (event.type === 'wind' || event.type === 'rocket') {
        sfx(event.type === 'wind' ? 'perfect' : 'boom')
        buzz(40)
        fx.shake(0.5)
        fx.ring(x, y, '#ffe14d', 110)
        fx.burst(x, y, ['#fff', '#ffe14d', '#7ad0ff'], { count: 34, speed: 280, gravity: 80 })
        fx.float(x + 40, y - 50, event.type === 'wind' ? 'Second wind!' : 'Rocket!', '#ffe14d', 24)
        punch = 0
      } else if (event.type === 'done') {
        sfx('drop')
        land()
      }
    }
  }

  function sprite(cell: number, x: number, y: number, size: number, turn = 0) {
    const side = (cell < 4 ? hero : art).naturalWidth / 4
    ctx.save()
    ctx.translate(x, y)
    if (turn) ctx.rotate(turn)
    // The first four cells are whoever is flying.
    ctx.drawImage(cell < 4 ? hero : art, cell % 4 * side, Math.floor(cell / 4) * side, side, side, -size / 2, -size / 2, size, size)
    ctx.restore()
  }

  /** Barrel behind, carriage in front: only the barrel ever turns, so the wheels stay on the snow. */
  function drawCannon(angle: number) {
    // A hard kick back, then a slow roll home.
    const kick = fired < 0.06 ? fired / 0.06 : Math.exp((0.06 - fired) * 5)
    const roll = -11 * kick
    ctx.fillStyle = '#5f86b455'
    ctx.beginPath()
    ctx.ellipse(-22 + roll, 11, 62, 6, 0, 0, Math.PI * 2)
    ctx.fill()
    ctx.save()
    ctx.translate(roll, PIVOT)
    ctx.rotate(-angle)
    ctx.translate(-13 * kick, 0)
    ctx.scale(1 - 0.08 * kick, 1 + 0.1 * kick)
    ctx.drawImage(barrel!, -46.7, -27, 116, 52.8)
    ctx.restore()
    ctx.drawImage(carriage!, -75 + roll, PIVOT - 11, 112, 72.2)
    // Snow banked against the wheels.
    ctx.fillStyle = '#eef7ff'
    for (const [at, wide] of [[-58, 22], [10, 30]] as const) {
      ctx.beginPath()
      ctx.ellipse(at, 14, wide, 6, 0, 0, Math.PI * 2)
      ctx.fill()
    }
  }

  function drawSmoke() {
    for (const puff of smoke) {
      const t = puff.age / puff.life
      if (t >= 1) continue
      ctx.globalAlpha = (1 - t) * 0.8
      ctx.fillStyle = t < 0.12 ? '#ffe9b0' : '#f4f8ff'
      ctx.beginPath()
      ctx.arc(puff.x, puff.y, puff.size * (0.6 + t * 1.3), 0, Math.PI * 2)
      ctx.fill()
    }
    ctx.globalAlpha = 1
  }

  /** A flash, then torn rubber flying apart and the string dropping away. */
  function drawPop(pop: (typeof pops)[number]) {
    const { age } = pop
    const x = pop.x + pop.drift * age * Math.exp(-age)
    ctx.save()
    ctx.translate(x, pop.y)
    if (age < 0.13) {
      const t = age / 0.13
      ctx.globalAlpha = 1 - t * t
      for (const [size, color] of [[62, '#ff5d6c'], [44, '#fff3c4']] as const) {
        ctx.fillStyle = color
        ctx.beginPath()
        for (let i = 0; i < 20; i++) {
          const reach = size * (0.55 + t * 0.6) * (i % 2 ? 0.52 : 1)
          const turn = i / 20 * Math.PI * 2 + pop.x
          ctx.lineTo(Math.cos(turn) * reach, Math.sin(turn) * reach)
        }
        ctx.closePath()
        ctx.fill()
      }
    }
    ctx.globalAlpha = Math.min(1, (0.8 - age) * 3)
    const spread = 1 - Math.exp(-age * 6)
    for (let i = 0; i < 11; i++) {
      const turn = i / 11 * Math.PI * 2 + pop.x * 0.7
      const reach = (52 + i * 37 % 46) * spread
      const size = 7 + i * 5 % 7
      ctx.save()
      ctx.translate(Math.cos(turn) * reach, Math.sin(turn) * reach + 210 * age * age)
      ctx.rotate(turn + age * (i % 2 ? 11 : -9))
      ctx.fillStyle = i % 3 ? '#e8303c' : '#ff7a84'
      ctx.strokeStyle = '#7d1420'
      ctx.lineWidth = 1.4
      ctx.beginPath()
      ctx.moveTo(-size, -size * 0.3)
      ctx.quadraticCurveTo(0, -size * 1.1, size, -size * 0.2)
      ctx.quadraticCurveTo(size * 0.3, size * 0.1, size * 0.4, size * 0.7)
      ctx.quadraticCurveTo(-size * 0.3, size * 0.1, -size, -size * 0.3)
      ctx.fill()
      ctx.stroke()
      ctx.restore()
    }
    ctx.strokeStyle = '#a8743f'
    ctx.lineWidth = 2
    ctx.beginPath()
    const drop = 34 + 260 * age * age
    ctx.moveTo(0, drop)
    ctx.bezierCurveTo(9, drop + 9, -9, drop + 17, 2 + Math.sin(age * 20) * 5, drop + 27)
    ctx.stroke()
    ctx.restore()
  }

  /** The bed dips under the landing, then wobbles flat. */
  function drawTrampoline(x: number) {
    const age = boings.get(x) ?? 9
    const wobble = age < 0.8 ? Math.cos(age * 26) * Math.exp(-age * 6) * 0.34 : 0
    ctx.save()
    ctx.translate(x, 14)
    ctx.scale(1 + wobble * 0.3, 1 - wobble)
    sprite(5, 0, -30, 96)
    ctx.restore()
  }

  function drawPenguin(x: number, y: number) {
    ctx.save()
    ctx.translate(x, y)
    if (punch < 0.45) {
      // Streaks and a stretch along the way it is going, right after a big bounce.
      const way = -Math.atan2(flight.vy, flight.vx)
      const left = 1 - punch / 0.45
      ctx.rotate(way)
      ctx.strokeStyle = '#ffffff'
      ctx.lineCap = 'round'
      ctx.lineWidth = 3
      ctx.globalAlpha = left * 0.85
      for (const [side, long] of [[-20, 40], [-7, 64], [7, 54], [20, 34]] as const) {
        ctx.beginPath()
        ctx.moveTo(-34, side)
        ctx.lineTo(-34 - long * left, side)
        ctx.stroke()
      }
      ctx.globalAlpha = 1
      const stretch = Math.cos(punch * 20) * left * 0.24
      ctx.scale(1 + stretch, 1 - stretch)
      ctx.rotate(-way)
    }
    const trail = TRAILS.find(item => item.id === camp.trail)
    const shade = (offset: number) => trail!.colors[(Math.floor(clock * 14) + offset) % trail!.colors.length]!
    if (trail && !flight.sliding && shell.playing()) {
      for (const [back, drop] of [[24, -7], [34, 8]] as const) fx.burst(x - back, y + drop, shade(drop > 0 ? 1 : 0), { count: 1, speed: 24, size: 5, life: 0.5, gravity: 0 })
    }
    if (flight.sliding) sprite(2, 0, -2, 68)
    else if (flight.boosting) {
      const tilt = -Math.atan2(flight.vy, flight.vx) * 0.6
      fx.burst(x - 26, y + 6, trail ? [shade(0), shade(1)] : ['#ffd23f', '#ff8a3d'], { count: 2, speed: 70, size: 3.5, life: 0.28, gravity: 80 })
      sprite(0, 0, 0, 68, tilt)
    } else if (flight.gliding) {
      // Level, with the air streaming past, so it is plain that the glide has caught.
      ctx.strokeStyle = '#ffffffb0'
      ctx.lineCap = 'round'
      ctx.lineWidth = 2.5
      for (const [side, from] of [[-17, 0], [2, 21], [19, 9]] as const) {
        const at = shell.reduce ? 10 : (clock * 190 + from) % 34
        ctx.beginPath()
        ctx.moveTo(-34 - at, side)
        ctx.lineTo(-58 - at, side)
        ctx.stroke()
      }
      sprite(0, 0, 0, 68, Math.max(-0.35, Math.min(0.22, -Math.atan2(flight.vy, flight.vx) * 0.5)))
    }
    else sprite(1, 0, 0, 62, flight.spin)
    ctx.restore()
  }

  function draw() {
    const high = Math.min(1, lift / 700)
    const sky = ctx.createLinearGradient(0, 0, 0, VIEW_H)
    sky.addColorStop(0, `rgb(${70 - high * 55}, ${140 - high * 110}, ${225 - high * 130})`)
    sky.addColorStop(1, `rgb(${190 - high * 110}, ${228 - high * 100}, 255)`)
    ctx.fillStyle = sky
    ctx.fillRect(0, 0, VIEW_W, VIEW_H)
    if (high > 0.2) {
      ctx.fillStyle = `rgba(255, 255, 255, ${(high - 0.2)})`
      for (let i = 0; i < 40; i++) ctx.fillRect((i * 97 - camX * 0.05 % VIEW_W + VIEW_W * 8) % VIEW_W, i * 53 % 320, 2, 2)
    }
    // Clouds hang at real heights, so rising, falling and speed all show with no ground in sight.
    ctx.fillStyle = `rgba(255, 255, 255, ${0.55 - high * 0.25})`
    for (let row = Math.floor((lift - 300) / 210); row <= Math.floor((lift + VIEW_H) / 210); row++) {
      if (row < 2) continue
      for (let col = Math.floor((camX - 80) / 300); col <= Math.floor((camX + VIEW_W + 80) / 300); col++) {
        const spot = Math.abs(Math.sin(row * 91.7 + col * 47.3) * 1000) % 1
        const cx = col * 300 + spot * 220 - camX
        const cy = SNOW + lift - row * 210 - spot * 130
        const wide = 24 + spot * 22
        ctx.beginPath()
        ctx.ellipse(cx, cy, wide, wide * 0.32, 0, 0, Math.PI * 2)
        ctx.ellipse(cx - wide * 0.25, cy - wide * 0.26, wide * 0.5, wide * 0.36, 0, 0, Math.PI * 2)
        ctx.fill()
      }
    }
    const snow = SNOW + lift
    drawStrip(ctx, hills!, camX * 0.18, SNOW + lift * 0.45 + 8, 118, VIEW_W)
    drawStrip(ctx, drifts!, camX * 0.55, snow + 16, 92, VIEW_W)
    ctx.fillStyle = '#eef7ff'
    ctx.fillRect(0, snow + 14, VIEW_W, VIEW_H)
    // Distance flags stream past on the snow.
    ctx.textAlign = 'center'
    ctx.font = '900 12px "Outfit Variable", sans-serif'
    const every = 50 * PER_METRE
    for (let x = Math.max(every, Math.floor(camX / every) * every); x < camX + VIEW_W + every; x += every) {
      const at = x - camX
      const record = camp.best && Math.abs(x / PER_METRE - camp.best) < 25
      ctx.fillStyle = '#8a5a35'
      ctx.fillRect(at - 1.5, snow - 16, 3, 34)
      ctx.fillStyle = record ? '#ffb02e' : '#e0465f'
      ctx.fillRect(at + 1.5, snow - 16, 34, 15)
      ctx.fillStyle = '#fff'
      ctx.fillText(`${x / PER_METRE}m`, at + 18, snow - 4)
    }

    ctx.save()
    ctx.translate(-camX, snow)
    fx.begin(ctx)
    for (const thing of flight.things) {
      if (thing.x < camX - 60 || thing.x > camX + VIEW_W + 60) continue
      if (thing.kind === 'coin') {
        if (thing.hit) continue
        const wide = Math.max(2.5, 9 * Math.abs(Math.cos(clock * 4 + thing.x * 0.05)))
        ctx.fillStyle = '#c98a00'
        ctx.beginPath()
        ctx.ellipse(thing.x, -thing.y, wide + 1.5, 10.5, 0, 0, Math.PI * 2)
        ctx.fill()
        ctx.fillStyle = '#ffd23f'
        ctx.beginPath()
        ctx.ellipse(thing.x, -thing.y, wide, 9, 0, 0, Math.PI * 2)
        ctx.fill()
      } else if (thing.kind === 'balloon') {
        if (!thing.hit) sprite(6, thing.x, -thing.y + Math.sin(clock * 2 + thing.x) * 4 + 8, 62)
      } else if (thing.kind === 'trampoline') drawTrampoline(thing.x)
      else if (!thing.hit) sprite(7, thing.x, -30, 78)
    }
    const { x, phase } = flight
    const y = -flight.y
    const aiming = phase === 'aim' || phase === 'power'
    // Leaving the barrel, the penguin is still behind it.
    const inside = phase === 'flight' && Math.hypot(x, y - PIVOT) < MUZZLE + 6
    if (inside) drawPenguin(x, y)
    if (camX < 200) {
      const angle = (phase === 'aim' ? aimAngle(flight.swing) : flight.angle) * Math.PI / 180
      // Penguin peeking from the barrel before the shot, ducking down as the power builds.
      if (aiming) {
        const out = MUZZLE + 3 - (phase === 'power' ? aimPower(flight.swing) * 9 : 0)
        sprite(0, Math.cos(angle) * out, PIVOT - Math.sin(angle) * out, 50, -angle)
      }
      drawCannon(angle)
    }
    drawSmoke()
    pops.forEach(drawPop)
    if (phase === 'flight' && !inside) drawPenguin(x, y)
    else if (phase === 'done') sprite(3, x, y - 6, 74)
    fx.end(ctx)
    ctx.restore()

    if (phase === 'power') {
      const power = aimPower(flight.swing)
      ctx.fillStyle = '#10264acc'
      ctx.fillRect(VIEW_W - 46, VIEW_H - 250, 30, 176)
      ctx.fillStyle = power > 0.85 ? '#ff4d6d' : power > 0.55 ? '#ffd23f' : '#6bd66b'
      ctx.fillRect(VIEW_W - 41, VIEW_H - 79 - 166 * power, 20, 166 * power)
    }
    // While high up, say how far it is to the ground.
    if (lift > 260) {
      ctx.fillStyle = '#ffffffcc'
      ctx.font = '800 13px "Outfit Variable", sans-serif'
      ctx.textAlign = 'center'
      ctx.fillText(`${flight.vy > 0 ? '▲' : '▼'} ${Math.round(flight.y / PER_METRE)} m up · ${Math.round(flight.vx / PER_METRE * 3.6)} km/h`, VIEW_W / 2, VIEW_H - 14)
    }
  }

  function hud() {
    const text = (selector: string, value: string) => {
      const element = shell.get(selector)
      if (element.textContent !== value) element.textContent = value
    }
    text('[data-coins]', (daily ? flight.coins : camp.coins).toLocaleString())
    text('[data-distance]', `${metres(flight).toLocaleString()} m`)
    text('[data-best]', `${Math.max(camp.best, metres(flight)).toLocaleString()} m`)
    const aiming = flight.phase === 'aim' || flight.phase === 'power'
    const touch = !matchMedia('(pointer: fine)').matches
    text('[data-hint]', flight.phase === 'aim' ? `${touch ? 'Tap' : 'Press Space'} to set the angle`
      : flight.phase === 'power' ? `${touch ? 'Tap' : 'Press Space'} again to fire`
      : 'Nice one!')
    shell.get<HTMLButtonElement>('[data-shop-open]').hidden = !aiming || daily
    text('[data-shop-open]', camp.armed ? `Shop · ${EXTRAS.find(item => item.id === camp.armed)!.name}` : 'Shop')
    const flying = flight.phase === 'flight'
    shell.get('[data-hint]').hidden = flying
    const pad = shell.get('[data-glide]')
    pad.hidden = !flying
    pad.classList.toggle('on', flight.gliding)
    text('[data-glide] small', flight.gliding ? 'Gliding' : 'Hold anywhere')
    const rockets = flying && !daily && camp.stock.rocket > 0
    launcher.hidden = !rockets
    shell.get('.fling-foot').classList.toggle('three', rockets)
    text('[data-rocket] small', `×${camp.stock.rocket}`)
    booster.hidden = !flying
    booster.classList.toggle('on', flight.boosting)
    booster.classList.toggle('empty', flight.fuel <= 0)
    // One notch for each half second, so a bigger jetpack shows more of them.
    booster.style.setProperty('--notch', `${50 / flight.tank}%`)
    shell.get('[data-boost] i').style.scale = `${flight.fuel / flight.tank} 1`
  }

  function persist() {
    if (metres(flight) > camp.best) {
      camp.best = metres(flight)
      saveCamp(camp)
    }
  }

  shell.onDestroy(() => window.clearTimeout(panelTimer))

  shell.loop(dt => {
    clock += dt
    fired += dt
    punch += dt
    for (const puff of smoke) {
      puff.age += dt
      puff.x += puff.vx * dt
      puff.y += (puff.vy - 14) * dt
      puff.vx *= 1 - Math.min(1, 3 * dt)
      puff.vy *= 1 - Math.min(1, 3 * dt)
    }
    for (const pop of pops) pop.age += dt
    for (const [x, age] of boings) boings.set(x, age + dt)
    while (pops[0] && pops[0].age > 0.8) pops.shift()
    if (smoke.length && smoke.every(puff => puff.age >= puff.life)) smoke.length = 0
    const move = fx.step(dt)
    if (!move) return
    react(step(flight, { boost: boosts.size > 0, glide: gliding() }, move))
    camX = flight.phase === 'aim' || flight.phase === 'power' ? -90 : ease(camX, flight.x - 100, move, 16)
    // The view climbs with the penguin, keeping some sky above it.
    lift = ease(lift, Math.max(0, flight.y - 300), move, 9)
    hud()
  }, draw)
  hud()
  shell.start()
  return shell
}
