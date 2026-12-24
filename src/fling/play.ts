import { icon } from '../icons.ts'
import { buzz, comboNote, sfx } from '../game/audio.ts'
import { Fx, ease } from '../fx.ts'
import { mountShell, sharpCanvas } from '../shell.ts'
import { drawStrip, loadImage } from '../sprites.ts'
import { isDaily } from '../slot.ts'
import toys from './toys.webp'
import far from './far.webp'
import near from './near.webp'
import {
  MILESTONES, PER_METRE, UPGRADES, VIEW_H, VIEW_W, aimAngle, aimPower, earnings, metres, price, startFlight, step, tap,
  type Event, type Flight, type Upgrade,
} from './game.ts'
import { loadCamp, saveCamp } from './storage.ts'
import './play.css'

/** Where the snow is drawn on screen while the penguin flies low. */
const SNOW = VIEW_H - 56
const KEYS = [' ', 'arrowup', 'w', 'enter']
const coin = '<i class="fling-coin" aria-hidden="true"></i>'

export async function mountFling(root: HTMLElement) {
  const [art, hills, drifts] = await Promise.all([toys, far, near].map(loadImage))
  const camp = loadCamp()
  // The daily flight gives everyone the same course and the same kit.
  const daily = isDaily()
  const kit = () => daily ? { cannon: 2, jetpack: 2, glider: 2, belly: 2, magnet: 2 } : camp.levels
  let flight: Flight = startFlight(kit())
  let previousBest = camp.best
  let camX = -90
  let lift = 0
  let clock = 0
  let combo = 0
  let panelTimer = 0
  const pointers = new Set<number>()
  const keys = new Set<string>()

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
      <div class="field fit"><canvas aria-label="Snowfield. Tap to aim and fire, then hold to boost and glide."></canvas></div>
      <div class="fling-foot">
        <div class="fuel" data-fuel><small>Boost</small><span><i></i></span></div>
        <p class="hint" data-hint></p>
        <button type="button" data-shop-open>Upgrades</button>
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
      if (!KEYS.includes(key) || !shell.get('[data-shop]').hidden) return
      event.preventDefault()
      if (!event.repeat) press()
      keys.add(key)
    },
  })
  const fx = new Fx(shell.reduce)
  const canvas = shell.get<HTMLCanvasElement>('canvas')
  const ctx = sharpCanvas(canvas, VIEW_W, VIEW_H)
  shell.listen('keyup', event => keys.delete(event.key.toLowerCase()))

  function release() {
    pointers.clear()
    keys.clear()
  }

  function press() {
    if (!shell.playing() || (flight.phase !== 'aim' && flight.phase !== 'power')) return
    const events = tap(flight)
    if (!events.length) sfx('place')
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
  surface.onpointerup = surface.onpointercancel = surface.onlostpointercapture = event => { pointers.delete(event.pointerId) }

  function again() {
    window.clearTimeout(panelTimer)
    previousBest = camp.best
    flight = startFlight(kit())
    camX = -90
    lift = 0
    combo = 0
    fx.clear()
    release()
    shell.get('[data-shop]').hidden = true
    hud()
  }

  /** The workshop doubles as the results card after a flight. */
  function showShop(results = '') {
    const panel = shell.get('[data-shop]')
    const rows = daily ? '<p>The daily flight gives everyone the same kit.</p>' : `<ul>${UPGRADES.map(item => {
      const level = camp.levels[item.id]
      const cost = price(level)
      return `<li>
        <span><b>${item.name}</b><small>${item.does}</small><em aria-label="Level ${level} of 8">${'<i class="on"></i>'.repeat(level)}${'<i></i>'.repeat(8 - level)}</em></span>
        <button type="button" data-buy="${item.id}" ${cost === null || cost > camp.coins ? 'disabled' : ''}>${cost === null ? 'Max' : `${coin}${cost}`}</button>
      </li>`
    }).join('')}</ul>`
    if (results) panel.dataset.results = results
    else if (flight.phase !== 'done') delete panel.dataset.results
    panel.innerHTML = `${panel.dataset.results ?? '<h2>Upgrades</h2>'}
      <p class="bank">${coin}<b>${camp.coins.toLocaleString()}</b> to spend</p>
      ${rows}
      <button type="button" class="primary" data-go>${flight.phase === 'done' ? 'Fly again' : 'Back to the cannon'}</button>`
    panel.hidden = false
  }

  shell.get('[data-shop]').onclick = event => {
    const button = (event.target as Element).closest('button')
    if (!button) return
    const id = button.dataset.buy as Upgrade | undefined
    if (id) {
      const cost = price(camp.levels[id])
      if (cost === null || cost > camp.coins) return
      camp.coins -= cost
      camp.levels[id]++
      sfx('upgrade')
      buzz(20)
      saveCamp(camp)
      const scroll = shell.get('[data-shop] ul').scrollTop
      showShop()
      shell.get('[data-shop] ul').scrollTop = scroll
      // A flight that hasn't been fired yet takes the new part straight away.
      if (flight.phase === 'aim' || flight.phase === 'power') flight = startFlight(camp.levels)
      hud()
      return
    }
    if (!button.hasAttribute('data-go')) return
    sfx('place')
    if (flight.phase === 'done') {
      shell.renew()
      again()
    } else shell.get('[data-shop]').hidden = true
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
        fx.burst(x + 30, y - 30, ['#fff', '#cfe6ff', '#ffd23f'], { count: 30, speed: 220, gravity: 60 })
      } else if (event.type === 'coin') {
        comboNote(combo++ % 10)
        fx.burst(x, y, '#ffd23f', { count: 5, speed: 80, size: 2.5, life: 0.3 })
      } else if (event.type === 'balloon') {
        sfx('perfect')
        fx.burst(x, y, ['#ff5d6c', '#ffb3bc'], { count: 18, speed: 170 })
        fx.float(x, y - 20, 'Pop! Lift!', '#fff', 16)
      } else if (event.type === 'trampoline') {
        sfx('bounce')
        buzz(25)
        fx.ring(x, -30, '#fff', 60)
        fx.float(x, -60, 'Boing!', '#ffd23f', 20)
      } else if (event.type === 'snowman') {
        sfx('hurt')
        fx.shake(0.5)
        fx.burst(x, y, '#fff', { count: 30, speed: 190 })
        fx.float(x, y - 40, 'Oof!', '#fff', 18)
      } else if (event.type === 'bounce') {
        sfx('land')
        fx.burst(x, -6, '#fff', { count: 12, speed: 110, size: 3 })
      } else if (event.type === 'done') {
        sfx('drop')
        land()
      }
    }
  }

  function sprite(cell: number, x: number, y: number, size: number, turn = 0) {
    const side = art.naturalWidth / 4
    ctx.save()
    ctx.translate(x, y)
    if (turn) ctx.rotate(turn)
    ctx.drawImage(art, cell % 4 * side, Math.floor(cell / 4) * side, side, side, -size / 2, -size / 2, size, size)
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
      } else if (thing.kind === 'trampoline') sprite(5, thing.x, -16, 96)
      else if (!thing.hit) sprite(7, thing.x, -30, 78)
    }
    const { x, phase } = flight
    const y = -flight.y
    const aiming = phase === 'aim' || phase === 'power'
    if (x - camX < 400 && camX < 200) {
      const angle = (phase === 'aim' ? aimAngle(flight.swing) : flight.angle) * Math.PI / 180
      // Penguin peeking from the barrel before the shot.
      if (aiming) sprite(0, Math.cos(angle) * 40, -52 - Math.sin(angle) * 40, 48, -angle)
      sprite(4, Math.cos(angle) * 8, -52 - Math.sin(angle) * 8, 112, -angle)
      ctx.fillStyle = '#7b4b2a'
      ctx.beginPath()
      ctx.arc(0, -30, 20, 0, Math.PI * 2)
      ctx.fill()
      ctx.fillStyle = '#ffd23f'
      ctx.beginPath()
      ctx.arc(0, -30, 6, 0, Math.PI * 2)
      ctx.fill()
      if (phase === 'aim') {
        ctx.strokeStyle = '#ff4d6d'
        ctx.lineWidth = 4
        ctx.setLineDash([9, 8])
        ctx.beginPath()
        ctx.moveTo(Math.cos(angle) * 66, -52 - Math.sin(angle) * 66)
        ctx.lineTo(Math.cos(angle) * 150, -52 - Math.sin(angle) * 150)
        ctx.stroke()
        ctx.setLineDash([])
      }
    }
    if (phase === 'flight') {
      if (flight.sliding) sprite(2, x, y - 2, 68)
      else if (flight.boosting) {
        const tilt = -Math.atan2(flight.vy, flight.vx) * 0.6
        fx.burst(x - 26, y + 6, ['#ffd23f', '#ff8a3d'], { count: 2, speed: 70, size: 3.5, life: 0.28, gravity: 80 })
        sprite(0, x, y, 68, tilt)
      } else if (flight.vy < -60 && (pointers.size || keys.size)) sprite(0, x, y, 68, 0.1)
      else sprite(1, x, y, 62, flight.spin)
    } else if (phase === 'done') sprite(3, x, y - 6, 74)
    fx.end(ctx)
    ctx.restore()

    if (phase === 'power') {
      const power = aimPower(flight.swing)
      ctx.fillStyle = '#10264acc'
      ctx.fillRect(16, VIEW_H - 250, 30, 176)
      ctx.fillStyle = power > 0.85 ? '#ff4d6d' : power > 0.55 ? '#ffd23f' : '#6bd66b'
      ctx.fillRect(21, VIEW_H - 79 - 166 * power, 20, 166 * power)
    }
    // While high up, say how far it is to the ground.
    if (lift > 260) {
      ctx.fillStyle = '#ffffffcc'
      ctx.font = '800 13px "Outfit Variable", sans-serif'
      ctx.textAlign = 'center'
      ctx.fillText(`${Math.round(flight.y / PER_METRE)} m up`, VIEW_W / 2, VIEW_H - 14)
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
      : flight.phase === 'flight' ? (flight.fuel > 0 ? 'Hold to boost' : 'Hold to glide') : 'Nice one!')
    shell.get<HTMLButtonElement>('[data-shop-open]').hidden = !aiming || daily
    shell.get('[data-fuel] i').style.scale = `${flight.fuel / flight.tank} 1`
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
    const move = fx.step(dt)
    if (!move) return
    react(step(flight, pointers.size > 0 || keys.size > 0, move))
    camX = flight.phase === 'aim' || flight.phase === 'power' ? -90 : ease(camX, flight.x - 100, move, 16)
    // The view climbs with the penguin, keeping some sky above it.
    lift = ease(lift, Math.max(0, flight.y - 300), move, 9)
    hud()
  }, draw)
  hud()
  shell.start()
  return shell
}
