import { icon } from '../icons.ts'
import { buzz, comboNote, sfx } from '../game/audio.ts'
import { Fx, ease } from '../fx.ts'
import { drawFrame, loadAtlas } from '../sprites.ts'
import { mountShell, sharpCanvas } from '../shell.ts'
import {
  FINAL, FOES, NAMES, PAIRS, VIEW_H, VIEW_W, friends, lightNeeded, pick, pulseRadius, startRun, step,
  type CharmId, type Foe, type OfferId, type PowerId,
} from './game.ts'
import { loadSwarm, saveSwarm } from './storage.ts'
import frames from './atlas.json'
import atlasUrl from './atlas.webp'
import musicUrl from './music.m4a'
import './play.css'

const LOOKS: Record<Foe['kind'], [string, number]> = { moth: ['bug0', 34], beetle: ['bug1', 34], wasp: ['bug2', 34], grub: ['bug3', 34], king: ['boss0', 112], queen: ['boss1', 112] }
const COLORS: Record<Foe['kind'], string> = { moth: '#b184ff', beetle: '#3fd0c4', wasp: '#ff6b5a', grub: '#8be06a', king: '#7a8cff', queen: '#e08bff' }
const CELL = 96
const KEYS: Record<string, [number, number]> = { ArrowLeft: [-1, 0], a: [-1, 0], ArrowRight: [1, 0], d: [1, 0], ArrowUp: [0, -1], w: [0, -1], ArrowDown: [0, 1], s: [0, 1] }
const clockText = (time: number) => `${Math.floor(time / 60)}:${String(Math.floor(time % 60)).padStart(2, '0')}`

/** A repeatable random number for one patch of forest. */
function noise(x: number, y: number, salt: number): number {
  const n = Math.sin(x * 127.1 + y * 311.7 + salt * 74.7) * 43758.5453
  return n - Math.floor(n)
}

export async function mountSwarm(root: HTMLElement) {
  const atlas = await loadAtlas(atlasUrl, frames)
  const loaded = loadSwarm()
  let run = loaded.saved ?? startRun()
  let record = loaded.best
  let previousBest = loaded.best
  let clock = 0
  let walked = 0
  let flip = false
  let notes = 0
  let lastSave = 0
  let stick: { id: number; x: number; y: number; dx: number; dy: number } | null = null
  const held = new Set<string>()
  const bolts: { x: number; y: number; life: number }[] = []
  const flashes: { x: number; y: number; radius: number; life: number }[] = []
  const eye = { x: run.x, y: run.y }

  const shell = mountShell(root, {
    id: 'swarm',
    music: musicUrl,
    name: 'Firefly Swarm',
    countdown: () => !run.offers.length,
    body: `
      <div class="hud-row swarm-stats">
        <span data-time></span>
        <strong data-score></strong>
        <span>${icon('trophy')} <b data-best></b></span>
      </div>
      <div class="swarm-light"><i></i><b data-level></b></div>
      <div class="fit">
      <div class="swarm-field sized">
        <canvas aria-label="A dark forest. Drag anywhere to walk; your powers fire on their own."></canvas>
        <div class="picker" data-picker hidden role="group" aria-label="Choose a power"></div>
      </div>
      </div>
      <p class="hint">Drag to walk. Powers fire on their own.</p>`,
    isOver: () => run.over,
    score: () => run.score,
    previousBest: () => previousBest,
    overTitle: () => 'The light went out',
    summary: () => `Lasted ${clockText(run.time)} · ${run.kills.toLocaleString()} bugs · ${run.score.toLocaleString()} points · Best ${record.toLocaleString()}`,
    save: persist,
    onPause: () => { stick = null; held.clear() },
    restart() {
      previousBest = record
      run = startRun()
      fx.clear()
      Object.assign(eye, { x: 0, y: 0 })
      renderPicker()
      persist()
    },
    onKey(event) {
      const slot = Number(event.key) - 1
      if (run.offers.length) {
        if (slot >= 0 && slot < run.offers.length) choosePower(run.offers[slot])
        return
      }
      const key = event.key.length === 1 ? event.key.toLowerCase() : event.key
      if (!(key in KEYS)) return
      event.preventDefault()
      held.add(key)
    },
  })
  const fx = new Fx(shell.reduce)
  const canvas = shell.get<HTMLCanvasElement>('canvas')
  const ctx = sharpCanvas(canvas, VIEW_W, VIEW_H)
  const night = ctx.createRadialGradient(VIEW_W / 2, VIEW_H / 2, 70, VIEW_W / 2, VIEW_H / 2, 350)
  night.addColorStop(0, '#ffe9a01c')
  night.addColorStop(0.3, '#0b203000')
  night.addColorStop(1, '#040c1ce0')

  function hud() {
    shell.get('[data-time]').textContent = clockText(run.time)
    shell.get('[data-score]').textContent = run.score.toLocaleString()
    shell.get('[data-best]').textContent = record.toLocaleString()
    shell.get('[data-level]').textContent = `Level ${run.level}`
    shell.get('.swarm-light i').style.width = `${Math.min(100, run.light / lightNeeded(run.level) * 100)}%`
  }

  function persist() {
    record = saveSwarm(run).best
    hud()
  }

  function describe(id: OfferId): { tag: string; name: string; text: string; shine: boolean } {
    if (id === 'rest') return { tag: 'Rest', name: 'Catch your breath', text: 'Heal 40 health', shine: false }
    if (id.endsWith('+')) return { tag: 'Final form', ...FINAL[id.slice(0, -1) as PowerId], shine: true }
    const isPower = id in PAIRS
    const level = isPower ? run.powers[id as PowerId] ?? 0 : run.charms[id as CharmId] ?? 0
    const entry = NAMES[id as PowerId | CharmId]
    const partner = isPower ? PAIRS[id as PowerId] : (Object.keys(PAIRS) as PowerId[]).find(power => PAIRS[power] === id)!
    const has = isPower ? run.charms[partner as CharmId] : run.powers[partner as PowerId]
    return {
      tag: `${isPower ? 'Power' : 'Charm'} · ${level ? `level ${level + 1}` : 'new'}${has ? ` · pairs with ${NAMES[partner].name}` : ''}`,
      name: entry.name, text: level ? entry.more : entry.text, shine: false,
    }
  }

  function renderPicker() {
    const picker = shell.get('[data-picker]')
    picker.hidden = !run.offers.length
    if (picker.hidden) return
    picker.innerHTML = `<h2>Level ${run.level}!</h2><p>Choose one</p>${run.offers.map(id => {
      const { tag, name, text, shine } = describe(id)
      return `<button data-pick="${id}" class="${shine ? 'shine' : ''}"><small>${tag}</small><b>${name}</b><span>${text}</span></button>`
    }).join('')}`
    picker.querySelectorAll<HTMLButtonElement>('[data-pick]').forEach(button => { button.onclick = () => choosePower(button.dataset.pick as OfferId) })
    picker.querySelector<HTMLButtonElement>('button')?.focus({ preventScroll: true })
  }

  function choosePower(id: OfferId) {
    if (!shell.playing() || !pick(run, id)) return
    sfx(id.endsWith('+') ? 'fanfare' : 'upgrade')
    if (id.endsWith('+')) fx.float(VIEW_W / 2, VIEW_H / 2 - 90, FINAL[id.slice(0, -1) as PowerId].name + '!', '#ffd23f', 28)
    stick = null
    renderPicker()
    persist()
  }

  function direction(): { x: number; y: number } {
    if (stick) {
      const length = Math.hypot(stick.dx, stick.dy)
      if (length < 5) return { x: 0, y: 0 }
      const power = Math.min(1, length / 26) / length
      return { x: stick.dx * power, y: stick.dy * power }
    }
    let [x, y] = [0, 0]
    for (const key of held) {
      x += KEYS[key][0]
      y += KEYS[key][1]
    }
    const length = Math.hypot(x, y) || 1
    return { x: x / length, y: y / length }
  }

  function draw() {
    const left = eye.x - VIEW_W / 2
    const top = eye.y - VIEW_H / 2
    ctx.fillStyle = '#17524f'
    ctx.fillRect(0, 0, VIEW_W, VIEW_H)
    fx.begin(ctx)
    ctx.translate(-left, -top)

    const things: { y: number; draw: () => void }[] = []
    for (let cy = Math.floor(top / CELL) - 1; cy <= (top + VIEW_H) / CELL + 1; cy++) {
      for (let cx = Math.floor(left / CELL) - 1; cx <= (left + VIEW_W) / CELL + 1; cx++) {
        ctx.fillStyle = noise(cx, cy, 1) > 0.5 ? '#1c5f58' : '#124646'
        ctx.beginPath()
        ctx.ellipse((cx + noise(cx, cy, 2)) * CELL, (cy + noise(cx, cy, 3)) * CELL, 34 + noise(cx, cy, 4) * 34, 14 + noise(cx, cy, 5) * 14, 0, 0, Math.PI * 2)
        ctx.fill()
        if (noise(cx, cy, 6) < 0.42) continue
        const [x, y] = [(cx + noise(cx, cy, 7)) * CELL, (cy + noise(cx, cy, 8)) * CELL]
        const which = Math.floor(noise(cx, cy, 9) * 4)
        things.push({ y, draw: () => drawFrame(ctx, atlas, `decor${which}`, x, y, { scale: 0.36 + noise(cx, cy, 10) * 0.2, flip: noise(cx, cy, 11) > 0.5 }) })
      }
    }

    for (const patch of run.patches) {
      ctx.globalAlpha = Math.min(0.75, patch.life)
      ctx.fillStyle = run.evolved.includes('trail') ? '#a8c8ff' : '#ffb938'
      ctx.beginPath()
      ctx.ellipse(patch.x, patch.y, patch.size, patch.size * 0.62, 0, 0, Math.PI * 2)
      ctx.fill()
      ctx.fillStyle = '#fff3b8'
      ctx.beginPath()
      ctx.ellipse(patch.x, patch.y, patch.size * 0.5, patch.size * 0.3, 0, 0, Math.PI * 2)
      ctx.fill()
      ctx.globalAlpha = 1
    }
    for (const orb of run.orbs) {
      const bob = shell.reduce ? 0 : Math.sin(clock * 4 + orb.x) * 2
      const size = orb.kind === 'light' ? 0.32 : orb.kind === 'crystal' ? 0.4 : 0.5
      drawFrame(ctx, atlas, orb.kind === 'light' ? 'item0' : orb.kind === 'crystal' ? 'item1' : 'item2', orb.x, orb.y + 12 + bob, { scale: size })
    }

    const pulse = run.powers.pulse
    if (pulse) {
      ctx.strokeStyle = '#ffe28a30'
      ctx.lineWidth = 2
      ctx.beginPath()
      ctx.arc(run.x, run.y, pulseRadius(run), 0, Math.PI * 2)
      ctx.stroke()
    }
    for (const flash of flashes) {
      const t = 1 - flash.life / 0.35
      ctx.globalAlpha = 1 - t
      ctx.fillStyle = '#fff1b045'
      ctx.strokeStyle = '#ffe28a'
      ctx.lineWidth = 6 * (1 - t) + 1
      ctx.beginPath()
      ctx.arc(run.x, run.y, flash.radius * (0.4 + t * 0.6), 0, Math.PI * 2)
      ctx.fill()
      ctx.stroke()
      ctx.globalAlpha = 1
    }

    for (const foe of run.foes) things.push({ y: foe.y + FOES[foe.kind].size, draw: () => drawFoe(foe) })
    // Always on top, so you can find yourself in a crowd.
    things.push({ y: Infinity, draw: drawHero })
    for (const friend of friends(run)) {
      things.push({ y: friend.y + 10, draw: () => {
        glow(friend.x, friend.y, 20, '#ffd23f88')
        drawFrame(ctx, atlas, 'item3', friend.x, friend.y + 14, { scale: 0.5, flip: Math.cos(run.spin) < 0 })
      } })
    }
    things.sort((a, b) => a.y - b.y)
    for (const thing of things) thing.draw()

    for (const shot of run.shots) {
      glow(shot.x, shot.y, 13, '#ffe28aaa')
      ctx.strokeStyle = run.evolved.includes('spark') ? '#9fe8ff' : '#fff6c8'
      ctx.lineCap = 'round'
      ctx.lineWidth = 4
      ctx.beginPath()
      ctx.moveTo(shot.x, shot.y)
      ctx.lineTo(shot.x - shot.dx * 0.045, shot.y - shot.dy * 0.045)
      ctx.stroke()
    }
    for (const spit of run.spits) {
      ctx.fillStyle = '#ff5fa2'
      ctx.strokeStyle = '#fff'
      ctx.lineWidth = 2
      ctx.beginPath()
      ctx.arc(spit.x, spit.y, 6, 0, Math.PI * 2)
      ctx.fill()
      ctx.stroke()
    }
    for (const bolt of bolts) {
      ctx.globalAlpha = Math.min(1, bolt.life / 0.15)
      ctx.beginPath()
      ctx.moveTo(bolt.x + 26, bolt.y - 260)
      for (let i = 1; i < 6; i++) ctx.lineTo(bolt.x + 26 - i * 4.4 + (i % 2 ? 13 : -13), bolt.y - 260 + i * 44)
      ctx.lineTo(bolt.x, bolt.y)
      ctx.strokeStyle = '#8fb4ff'
      ctx.lineWidth = 8
      ctx.stroke()
      ctx.strokeStyle = '#fff'
      ctx.lineWidth = 3
      ctx.stroke()
      ctx.globalAlpha = 1
    }
    fx.end(ctx)

    ctx.fillStyle = night
    ctx.fillRect(0, 0, VIEW_W, VIEW_H)
    const boss = run.foes.find(foe => foe.kind === 'king' || foe.kind === 'queen')
    if (boss) {
      ctx.fillStyle = '#0a1424cc'
      ctx.fillRect(40, 16, VIEW_W - 80, 14)
      ctx.fillStyle = COLORS[boss.kind]
      ctx.fillRect(42, 18, (VIEW_W - 84) * Math.max(0, boss.hp / boss.max), 10)
      ctx.fillStyle = '#fff'
      ctx.font = '800 14px "Outfit Variable", sans-serif'
      ctx.textAlign = 'center'
      ctx.fillText(boss.kind === 'king' ? 'Beetle King' : 'Moth Queen', VIEW_W / 2, 46)
      // Point the way when the boss is out of sight.
      const [bx, by] = [boss.x - eye.x, boss.y - eye.y]
      if (Math.abs(bx) > VIEW_W / 2 || Math.abs(by) > VIEW_H / 2) {
        const angle = Math.atan2(by, bx)
        const reach = Math.min((VIEW_W / 2 - 22) / Math.abs(Math.cos(angle) || 0.001), (VIEW_H / 2 - 22) / Math.abs(Math.sin(angle) || 0.001))
        ctx.save()
        ctx.translate(VIEW_W / 2 + Math.cos(angle) * reach, VIEW_H / 2 + Math.sin(angle) * reach)
        ctx.rotate(angle)
        ctx.fillStyle = COLORS[boss.kind]
        ctx.beginPath()
        ctx.moveTo(12, 0)
        ctx.lineTo(-8, -10)
        ctx.lineTo(-8, 10)
        ctx.fill()
        ctx.restore()
      }
    }
    if (stick) {
      ctx.strokeStyle = '#ffffff55'
      ctx.lineWidth = 3
      ctx.beginPath()
      ctx.arc(stick.x, stick.y, 34, 0, Math.PI * 2)
      ctx.stroke()
      const length = Math.hypot(stick.dx, stick.dy) || 1
      const reach = Math.min(30, length)
      ctx.fillStyle = '#ffffff99'
      ctx.beginPath()
      ctx.arc(stick.x + stick.dx / length * reach, stick.y + stick.dy / length * reach, 14, 0, Math.PI * 2)
      ctx.fill()
    }
  }

  function glow(x: number, y: number, radius: number, color: string) {
    const light = ctx.createRadialGradient(x, y, 0, x, y, radius)
    light.addColorStop(0, color)
    light.addColorStop(1, color.slice(0, 7) + '00')
    ctx.fillStyle = light
    ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2)
  }

  function drawHero() {
    glow(run.x, run.y, 74, '#ffe28a50')
    const moving = Math.hypot(direction().x, direction().y) > 0.05
    const frame = moving ? ['hero1', 'hero0', 'hero2', 'hero0'][Math.floor(walked / 13) % 4] : 'hero0'
    const blink = run.safe > 0 && !shell.reduce && Math.floor(clock * 14) % 2 === 0
    drawFrame(ctx, atlas, frame, run.x, run.y + 20, { scale: 0.44, flip, alpha: blink ? 0.45 : 1 })
    ctx.fillStyle = '#0a1424cc'
    ctx.fillRect(run.x - 20, run.y + 24, 40, 6)
    ctx.fillStyle = run.hp / run.max > 0.35 ? '#6fe39a' : '#ff6b6b'
    ctx.fillRect(run.x - 19, run.y + 25, 38 * Math.max(0, run.hp / run.max), 4)
  }

  function drawFoe(foe: Foe) {
    const [name, tall] = LOOKS[foe.kind]
    const base = atlas.frames[name]
    const flies = foe.kind === 'moth' || foe.kind === 'wasp' || foe.kind === 'queen'
    const beat = shell.reduce ? 0 : Math.sin(clock * (flies ? 16 : 9) + foe.id)
    const warn = foe.kind === 'king' && foe.wait < 0.6 && foe.dash <= 0
    ctx.fillStyle = '#04101a55'
    ctx.beginPath()
    ctx.ellipse(foe.x, foe.y + tall * (flies ? 0.62 : 0.42), tall * 0.36, tall * 0.13, 0, 0, Math.PI * 2)
    ctx.fill()
    if (warn) {
      ctx.strokeStyle = '#ff4b3a'
      ctx.lineWidth = 4
      ctx.beginPath()
      ctx.arc(foe.x, foe.y, tall * 0.62, 0, Math.PI * 2)
      ctx.stroke()
    }
    const hit = foe.hit > 0 ? 0.14 : 0
    const scale = tall / base[3]
    // Center anchored: the feet sit half a height below the middle.
    drawFrame(ctx, atlas, name, foe.x, foe.y + (base[5] - base[3] / 2) * scale + (flies ? beat * 2 : 0), {
      scale, flip: foe.x > run.x, sx: 1 + hit, sy: 1 - hit + (flies ? beat * 0.06 : Math.abs(beat) * 0.05),
    })
    if (foe.burned > 0) glow(foe.x, foe.y, tall * 0.6, '#ffb93866')
  }

  canvas.onpointerdown = event => {
    if (!event.isPrimary || !shell.playing()) return
    canvas.setPointerCapture(event.pointerId)
    const box = canvas.getBoundingClientRect()
    stick = { id: event.pointerId, x: (event.clientX - box.left) / box.width * VIEW_W, y: (event.clientY - box.top) / box.height * VIEW_H, dx: 0, dy: 0 }
  }
  canvas.onpointermove = event => {
    if (stick?.id !== event.pointerId) return
    const box = canvas.getBoundingClientRect()
    stick.dx = (event.clientX - box.left) / box.width * VIEW_W - stick.x
    stick.dy = (event.clientY - box.top) / box.height * VIEW_H - stick.y
  }
  canvas.onpointerup = canvas.onpointercancel = event => { if (stick?.id === event.pointerId) stick = null }
  shell.listen('keyup', event => { held.delete(event.key.length === 1 ? event.key.toLowerCase() : event.key) })

  shell.loop((dt, now) => {
    clock += dt
    const move = fx.step(dt)
    notes = Math.max(0, notes - dt * 3)
    for (const list of [bolts, flashes]) {
      for (const item of list) item.life -= dt
      while (list.length && list[0].life <= 0) list.shift()
    }
    if (!move || run.offers.length) return
    const before = { x: run.x, y: run.y }
    const events = step(run, move, direction())
    walked += Math.hypot(run.x - before.x, run.y - before.y)
    if (Math.abs(run.x - before.x) > 0.2) flip = run.x < before.x
    eye.x = shell.reduce ? run.x : ease(eye.x, run.x, dt, 9)
    eye.y = shell.reduce ? run.y : ease(eye.y, run.y, dt, 9)
    let struck = 0
    for (const event of events) {
      if (event.type === 'shoot') sfx('shot')
      else if (event.type === 'hit') {
        if (struck++ < 3 && event.damage >= 12) fx.float(event.x, event.y - 16, String(Math.round(event.damage)), '#fff6d8', 13)
      } else if (event.type === 'death') {
        fx.burst(event.x, event.y, [COLORS[event.kind], '#ffe28a'], { count: event.kind === 'king' || event.kind === 'queen' ? 50 : 6, speed: 130, gravity: 60 })
        if (event.kind === 'king' || event.kind === 'queen') {
          fx.shake(0.9)
          fx.hitStop(0.12)
          fx.float(run.x, run.y - 80, 'Boss defeated!', '#ffd23f', 28)
          sfx('fanfare')
        }
      } else if (event.type === 'pulse') flashes.push({ ...event, life: 0.35 })
      else if (event.type === 'bolt') {
        bolts.push({ x: event.x, y: event.y, life: 0.22 })
        sfx('brick')
      } else if (event.type === 'light') comboNote(notes = Math.min(10, notes + 1))
      else if (event.type === 'heal') {
        sfx('power')
        fx.float(run.x, run.y - 40, 'Healed!', '#8bffb0', 20)
      } else if (event.type === 'hurt') {
        sfx('hurt')
        buzz(40)
        fx.shake(0.4)
      } else if (event.type === 'boss') {
        sfx('boom')
        fx.shake(0.6)
        fx.float(run.x, run.y - 110, event.kind === 'king' ? 'The Beetle King!' : 'The Moth Queen!', '#ff9b8a', 30)
        shell.say('A boss has arrived.')
      } else if (event.type === 'level') {
        sfx('power')
        renderPicker()
        persist()
      } else if (event.type === 'over') {
        persist()
        shell.showMenu()
      }
    }
    hud()
    if (now - lastSave > 2000) {
      lastSave = now
      persist()
    }
  }, draw)
  hud()
  renderPicker()
  shell.start()
  return shell
}
