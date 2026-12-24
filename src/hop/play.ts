import { icon } from '../icons.ts'
import { buzz, comboNote, sfx } from '../game/audio.ts'
import { Fx } from '../fx.ts'
import { drawFrame, loadAtlas, loadImage } from '../sprites.ts'
import { mountShell } from '../shell.ts'
import {
  HEART_STREAK, SKIES, ZAP, crackling, jump, multiplier, offset, patience, skyAt, slip, startClimb, target, widthAt,
  type Kind, type Landing,
} from './game.ts'
import { Scene, W, gradientAt } from './scene.ts'
import { loadClimb, saveClimb } from './storage.ts'
import frames from './atlas.json'
import atlasUrl from './atlas.webp'
import floor0 from './floor0.webp'
import floor1 from './floor1.webp'
import floor2 from './floor2.webp'
import floor3 from './floor3.webp'
import floor4 from './floor4.webp'
import floor5 from './floor5.webp'
import starUrl from './star.svg'
import './play.css'

/** The cloud starts to shake this long before it gives way. */
const WARNING = 2
const TIPS: Record<Kind, string> = {
  plain: '',
  spring: 'Springy cloud: bounce up two at once',
  fade: 'Fading cloud: it shrinks while you wait',
  stop: 'Stop-start cloud: catch it when it rests',
  zap: 'Thundercloud: wait until it stops sparking',
  surge: 'Drifting: it speeds up and slows down',
}

const smooth = (from: number, to: number, value: number) => {
  const t = Math.max(0, Math.min(1, (value - from) / (to - from)))
  return t * t * (3 - 2 * t)
}

export async function mountHop(root: HTMLElement) {
  const [atlas, star, ...floors] = await Promise.all([loadAtlas(atlasUrl, frames), ...[starUrl, floor0, floor1, floor2, floor3, floor4, floor5].map(loadImage)] as const) as [Awaited<ReturnType<typeof loadAtlas>>, ...HTMLImageElement[]]
  const { saved, best } = loadClimb()
  let climb = saved ?? startClimb()
  let record = best
  let previousBest = best
  let clock = 0
  let elapsed = 0
  let x = 0
  /** A jump in the air, or a fall after waiting too long. */
  let flight: { landing: Landing; from: number; progress: number; slipped: boolean } | null = null
  /** What the bunny does for a moment after it lands. */
  let mood: { pose: string; age: number; until: number } | null = null
  /** Squash and stretch, on a spring. */
  let squash = 0
  let bounce = 0
  let trail: { x: number; y: number }[] = []
  let H = 700
  let top = 90
  let area = 600

  const shell = mountShell(root, {
    id: 'hop',
    name: 'Cloud Hop',
    body: `
      <canvas aria-hidden="true"></canvas>
      <div class="hud-row hop-stats">
        <span class="hearts"></span>
        <strong class="points" aria-label="Score"></strong>
        <span class="record">${icon('trophy')} <b></b></span>
      </div>
      <button class="sky" aria-label="Hop straight up. Tap when the cloud is above the bunny.">
        <span class="streak"></span>
        <span class="banner" aria-hidden="true"></span>
        <span class="tip"></span>
      </button>
`,
    isOver: () => !climb.hearts,
    score: () => climb.score,
    previousBest: () => previousBest,
    summary: () => `${climb.score.toLocaleString()} points · ${climb.hops} ${climb.hops === 1 ? 'hop' : 'hops'}, up to ${SKIES[skyAt(climb.hops)].name.replace(/^The/, 'the')} · Best ${record.toLocaleString()}`,
    save: () => { record = saveClimb(flight?.landing.next ?? climb) },
    onPause: settle,
    onResume: () => sky.focus({ preventScroll: true }),
    restart() {
      previousBest = record
      flight = null
      mood = null
      climb = startClimb()
      saveClimb(climb)
      fx.clear()
      next()
      score()
    },
    onKey(event) {
      if (event.repeat || event.code !== 'Space') return
      event.preventDefault()
      hop()
    },
  })
  const { get, reduce } = shell
  const fx = new Fx(reduce)
  const scene = new Scene(atlas, floors, reduce)
  const sky = get('.sky')
  const tip = get('.tip')
  const canvas = get<HTMLCanvasElement>('canvas')
  const ctx = canvas.getContext('2d')!

  function fit() {
    const box = shell.main.getBoundingClientRect()
    if (!box.width || !box.height) return
    const scale = box.width / W
    const dpr = Math.min(2, devicePixelRatio || 1)
    H = box.height / scale
    top = (sky.getBoundingClientRect().top - box.top) / scale
    area = sky.getBoundingClientRect().height / scale
    canvas.width = Math.round(box.width * dpr)
    canvas.height = Math.round(box.height * dpr)
    ctx.setTransform(canvas.width / W, 0, 0, canvas.width / W, 0, 0)
    draw()
  }

  function score() {
    const at = skyAt(climb.hops)
    shell.main.toggleAttribute('data-dark', at >= 2)
    if (document.body.dataset.backdrop === 'hop') document.body.style.setProperty('--backdrop', gradientAt(at))
    get('.points').textContent = climb.score.toLocaleString()
    get('.record b').textContent = record.toLocaleString()
    shell.hearts(climb.hearts)
    get('.streak').textContent = climb.streak >= 3 ? `Streak ${climb.streak} · ×${multiplier(climb.streak)}` : ''
  }

  function hint() {
    const { kind, star: bonus } = target(climb.hops)
    const ahead = SKIES[skyAt(climb.hops) + 1]
    const urgent = !flight && patience(climb.hops) - elapsed < WARNING
    const text = urgent ? 'Jump! Your cloud is giving way'
      : climb.hops === 0 ? 'Tap when the cloud is right above you'
      : climb.hops === 10 ? 'Keep moving. Clouds give way up here'
      : TIPS[kind] ? TIPS[kind]
      : bonus ? 'Catch the star for 25 extra points'
      : climb.hearts < 3 && climb.streak >= 3 ? `${HEART_STREAK - climb.streak % HEART_STREAK} more perfect for a heart`
      : ahead ? `${ahead.from - climb.hops} ${ahead.from - climb.hops === 1 ? 'hop' : 'hops'} to ${ahead.name.replace(/^The/, 'the')}`
      : `${climb.hops} hops high`
    if (tip.textContent !== text) tip.textContent = text
    tip.classList.toggle('urgent', urgent)
  }

  function next() {
    elapsed = 0
    trail = []
    x = offset(climb.hops, 0)
    hint()
  }

  function hop() {
    if (flight || !shell.playing()) return
    take(jump(climb, x, widthAt(climb.hops, elapsed), crackling(climb.hops, elapsed)), false)
    sfx('hop')
    fx.burst(W / 2, line(0), '#ffffffcc', { count: 8, speed: 90, gravity: 90, size: 5 })
  }

  function take(landing: Landing, slipped: boolean) {
    flight = { landing, from: climb.hops, progress: 0, slipped }
    mood = null
    trail = []
    // Persist immediately so exiting mid-jump never loses or repeats the move.
    record = saveClimb(landing.next)
  }

  const sprung = () => Boolean(flight && flight.landing.next.hops > flight.from + 1)
  const seconds = () => flight?.slipped ? 0.75 : reduce ? 0.2 : sprung() ? 0.98 : 0.56
  const gap = () => area * 0.31
  /** Screen height of a cloud's surface, counted up from the one the bunny is on. */
  const line = (steps: number) => top + area * 0.77 - steps * gap()

  /** Where the bunny is during a jump, in clouds above its start, and how far the view has moved. */
  function path() {
    if (!flight) return { up: 0, view: 0 }
    const { landing, progress: p, slipped } = flight
    if (slipped) return { up: -1.5 * Math.max(0, p - 0.25) ** 2 * 2, view: 0 }
    if (reduce) return { up: landing.points ? smooth(0, 1, p) * (landing.next.hops - flight.from) : 0, view: smooth(0, 1, p) * (landing.next.hops - flight.from) }
    if (!landing.points) return { up: (landing.zapped ? 4.6 : 3.9) * p * (1 - p), view: 0 }
    const arc = (t: number) => t + 2.1 * t * (1 - t)
    if (!sprung()) return { up: arc(p), view: smooth(0.25, 1, p) }
    return { up: p < 0.45 ? arc(p / 0.45) : 1 + (p - 0.45) / 0.55 + 2.9 * ((p - 0.45) / 0.55) * (1 - (p - 0.45) / 0.55), view: smooth(0.18, 1, p) * 2 }
  }

  function land() {
    if (!flight) return
    const { landing: { next: after, points, perfect, healed, zapped }, slipped } = flight
    const before = climb
    climb = after
    flight = null
    const arrived = skyAt(climb.hops) > skyAt(before.hops)
    if (healed) sfx('power')
    if (arrived) sfx('fanfare')
    else if (healed) { /* Already played. */ }
    else if (perfect) comboNote(climb.streak - 1)
    else if (points) sfx('land')
    else if (!zapped && !slipped) sfx('hurt')
    const y = line(0)
    const text = points ? `${perfect ? 'Perfect! ' : ''}+${points}` : zapped ? 'Zapped!' : slipped ? 'Too slow!' : 'Missed!'
    fx.float(W / 2, line(0) - 118, text, points ? perfect ? '#ffe065' : '#fff' : '#ff9d9d', perfect || !points ? 30 : 25)
    if (healed && !arrived) fx.float(W / 2, line(0) - 150, '+1 heart', '#ff8fa6', 24)
    if (points) {
      squash = perfect ? -0.3 : -0.24
      fx.burst(W / 2, y, '#ffffffdd', { count: 10, speed: 110, gravity: 60, size: 6 })
      if (perfect) {
        fx.burst(W / 2, y - 30, ['#ffe065', '#fff', '#ff9ec4', '#9be7ff'], { count: 14 + climb.streak * 2, speed: 190, gravity: 180 })
        fx.ring(W / 2, y - 6, '#fff6b8', 74)
      }
      if (target(before.hops).star) fx.burst(W / 2, y - 50, ['#ffcf3c', '#fff2a8'], { count: 18, speed: 210 })
      mood = { pose: 'squash', age: 0, until: 0.13 }
      if (perfect || arrived) mood = { pose: 'cheer', age: -0.13, until: arrived ? 1.1 : 0.42 }
    } else {
      buzz(50)
      squash = -0.3
      mood = { pose: 'dizzy', age: 0, until: 0.8 }
    }
    if (arrived) banner(SKIES[skyAt(climb.hops)].name, healed ? 'You win back a heart' : 'New sky!')
    score()
    next()
    shell.say(`${text}. Score ${climb.score}. ${climb.hearts} lives left.${arrived ? ` ${SKIES[skyAt(climb.hops)].name}.` : ''}`)
    if (!climb.hearts) shell.showMenu()
  }

  function banner(title: string, line2: string) {
    const box = get('.banner')
    box.innerHTML = `${title}<small>${line2}</small>`
    box.getAnimations().forEach(animation => animation.cancel())
    box.animate([
      { opacity: 0, scale: reduce ? 1 : 0.6 }, { opacity: 1, scale: 1, offset: 0.14 }, { opacity: 1, scale: 1, offset: 0.8 }, { opacity: 0, scale: 1 },
    ], { duration: 1900, easing: 'ease-out' })
  }

  // Pausing mid-jump lands the hop that was already locked in.
  function settle() {
    if (!flight) return
    climb = flight.landing.next
    flight = null
    score()
    next()
  }

  sky.onpointerdown = event => {
    if (event.isPrimary && event.button === 0) hop()
  }
  sky.onclick = event => { if (event.detail === 0) hop() }

  function drawCloud(index: number, center: number, y: number, width: number, alpha: number, shake = 0) {
    const kind = index < 0 ? 'plain' : target(index).kind
    const space = index >= SKIES[4].from
    const art = kind === 'plain' || kind === 'surge' ? space ? 'rock' : 'plain' : kind
    const frame = atlas.frames[art]
    const scale = width / frame[2]
    const bob = reduce ? 0 : Math.sin(clock * 1.7 + index * 2) * 1.6
    drawFrame(ctx, atlas, art, center + (shake && !reduce ? Math.sin(clock * 46) * shake : 0), y + bob, { scale, sy: 0.8, alpha, tilt: space && !reduce ? Math.sin(clock + index) * 0.03 : 0 })
    if (index >= 0 && target(index).star && !(flight && flight.landing.points && index === flight.from && path().up > 0.9) && index >= climb.hops) {
      const size = 38
      const turn = reduce ? 1 : Math.cos(clock * 2.4 + index)
      ctx.save()
      ctx.globalAlpha *= alpha
      ctx.translate(center, y - 34 + bob)
      ctx.scale(Math.max(0.25, Math.abs(turn)), 1)
      ctx.drawImage(star, -size / 2, -size / 2, size, size)
      ctx.restore()
    }
    return bob
  }

  /** Sparks around a live thundercloud, and a glimmer just before it turns live. */
  function drawSparks(center: number, y: number, width: number) {
    const phase = elapsed % ZAP.total
    const live = crackling(climb.hops, elapsed)
    if (!live && phase < ZAP.safe - 0.35) return
    ctx.save()
    ctx.strokeStyle = live ? '#fff48a' : '#fff48a88'
    ctx.shadowColor = '#ffe13c'
    ctx.shadowBlur = live ? 12 : 4
    ctx.lineWidth = live ? 2.8 : 1.5
    ctx.lineJoin = 'round'
    const seed = reduce ? 0 : Math.floor(clock * 14)
    for (let i = 0; i < (live ? 5 : 2); i++) {
      const start = center + ((i * 0.37 + seed * 0.21) % 1 - 0.5) * width * 0.86
      ctx.beginPath()
      ctx.moveTo(start, y + 4)
      for (let k = 1; k < 4; k++) ctx.lineTo(start + Math.sin(seed * 3 + i * 5 + k * 2.4) * 11, y + 4 - k * 9)
      ctx.stroke()
    }
    ctx.restore()
  }

  function drawBunny(y: number, up: number) {
    const helmet = climb.hops >= SKIES[4].from ? 's-' : ''
    const size = Math.min(94, area * 0.175)
    const scale = size / 262
    let pose = 'stand'
    let tilt = 0
    let sx = 1
    let sy = 1
    let lift = 0
    if (flight) {
      const { progress: p, landing, slipped } = flight
      const spin = (from: number, to: number, turns = 1) => {
        pose = 'tuck'
        tilt = Math.max(0, Math.min(1, (p - from) / (to - from))) * Math.PI * 2 * turns
        lift = size * 0.36
      }
      if (slipped) {
        pose = p < 0.25 ? 'wobble' : 'panic'
        tilt = p < 0.25 ? Math.sin(p * 60) * 0.1 : (p - 0.25) * 0.8
      } else if (p < 0.07) {
        pose = 'crouch'
        sy = 0.86
        sx = 1.1
      } else if (p < 0.2) {
        pose = 'spring'
        sy = 1.12
        sx = 0.92
      } else if (!landing.points) {
        if (landing.zapped && p < 0.6 && p > 0.36) {
          pose = 'panic'
          sx = 1 + Math.sin(clock * 70) * 0.1
        } else {
          pose = p < 0.45 ? 'fly' : 'panic'
          tilt = p < 0.45 ? 0 : (p - 0.45) * -0.7
        }
      } else if (sprung()) {
        if (p < 0.34) pose = 'fly'
        else if (p < 0.48) { pose = 'spring'; sy = p < 0.45 ? 0.8 : 1.15 }
        else if (p < 0.82) spin(0.48, 0.82, 2)
        else pose = 'float'
      } else if (climb.streak >= 2 && landing.perfect && p > 0.34 && p < 0.72) spin(0.34, 0.72)
      else pose = p < 0.52 ? 'fly' : p < 0.95 ? 'float' : 'squash'
      if (pose === 'float') tilt = Math.sin(clock * 9) * 0.06
    } else if (mood) {
      pose = mood.age < 0 ? 'squash' : mood.pose
      if (pose === 'cheer') {
        lift = Math.abs(Math.sin(mood.age * 9)) * size * 0.16
        tilt = Math.sin(mood.age * 14) * 0.07
      }
      if (pose === 'dizzy') tilt = Math.sin(mood.age * 11) * 0.07
    } else {
      const left = patience(climb.hops) - elapsed
      if (left < WARNING) {
        pose = 'wobble'
        tilt = Math.sin(clock * 15) * 0.09
      } else {
        const beat = clock % 3.4
        // Blink, breathe and bob on its toes, leaning after the cloud above.
        if (beat < 0.14 || (beat > 0.3 && beat < 0.4)) pose = 'blink'
        sy = 1 + Math.sin(clock * 4.4) * 0.026
        sx = 1 - Math.sin(clock * 4.4) * 0.02
        tilt = Math.max(-0.07, Math.min(0.07, x / 1500))
      }
    }
    if (reduce) {
      lift = pose === 'tuck' ? 0 : lift
      if (pose === 'tuck') pose = 'fly'
      tilt = 0
      sx = sy = 1
    } else {
      sy *= 1 + squash
      sx *= 1 - squash * 0.7
    }
    if (up > 0.15 && climb.streak >= 3 && !reduce) {
      for (const [i, spot] of trail.entries()) {
        ctx.globalAlpha = i / trail.length * 0.5
        ctx.fillStyle = `hsl(${(i * 24 + clock * 220) % 360} 95% 74%)`
        ctx.beginPath()
        ctx.arc(spot.x, spot.y, 4 + i / trail.length * 13, 0, 7)
        ctx.fill()
      }
      ctx.globalAlpha = 1
    }
    if (pose === 'tuck') {
      // Somersaults turn around the bunny's middle, not its feet.
      ctx.save()
      ctx.translate(W / 2, y - lift)
      ctx.rotate(tilt)
      drawFrame(ctx, atlas, `${helmet}tuck`, 0, lift, { scale })
      ctx.restore()
    } else drawFrame(ctx, atlas, helmet + pose, W / 2, y - lift, { scale, tilt, sx, sy })
    if (pose === 'dizzy') {
      for (let i = 0; i < 3; i++) {
        const turn = (reduce ? 0 : clock * 5) + i * 2.1
        ctx.drawImage(star, W / 2 + Math.cos(turn) * 32 - 7, y - size * 0.86 + Math.sin(turn) * 8 - 7, 14, 14)
      }
    }
  }

  function draw() {
    const { up, view } = path()
    const height = climb.hops + view
    fx.begin(ctx)
    scene.draw(ctx, H, height, clock)
    const left = patience(climb.hops) - elapsed
    const warn = !flight && left < WARNING
    // The cloud under the bunny, thinning as its time runs out.
    const under = climb.hops ? target(climb.hops - 1).width : 170
    const worn = Number.isFinite(left) ? Math.max(0, Math.min(1, left / patience(climb.hops))) : 1
    const gone = flight?.slipped ? Math.max(0, 1 - flight.progress * 3) : 1
    let ride = 0
    if (gone > 0) ride = drawCloud(climb.hops - 1, W / 2, line(-view), under * (0.62 + 0.38 * worn) * (0.6 + gone * 0.4), gone * (0.6 + 0.4 * worn), warn ? 2.4 : 0)
    if (flight || view) ride *= Math.max(0, 1 - up)

    const steps = flight?.landing.points ? flight.landing.next.hops - flight.from : 0
    for (let i = climb.hops + steps + 1; i >= climb.hops; i--) {
      const ahead = i - climb.hops
      const live = i === climb.hops
      const width = live ? widthAt(i, elapsed) : target(i).width
      let center = live ? x : offset(i, 0)
      // The cloud being landed on slides under the bunny on the way down.
      if (steps && ahead === steps - 1) center *= 1 - smooth(steps === 2 ? 0.5 : 0.3, 0.92, flight!.progress)
      center += W / 2
      const y = line(ahead + 1 - view)
      const near = ahead + 1 - view
      if (near > 2.9) continue
      const alpha = Math.max(0.5, Math.min(1, 1 - (near - 1) * 0.42)) * (live && target(i).kind === 'fade' ? 0.45 + 0.55 * width / target(i).width : 1)
      if (live && !flight && !crackling(i, elapsed) && Math.abs(x) <= width / 2) {
        const glow = ctx.createRadialGradient(0, 0, 0, 0, 0, 1)
        glow.addColorStop(0, '#d9ff8fcc')
        glow.addColorStop(1, '#d9ff8f00')
        ctx.save()
        ctx.translate(center, y + 6)
        ctx.scale(width * 0.72, 44)
        ctx.fillStyle = glow
        ctx.fillRect(-1, -1, 2, 2)
        ctx.restore()
      }
      drawCloud(i, center, y, width, alpha)
      if (live && target(i).kind === 'zap') drawSparks(center, y, width)
    }
    if (!flight) {
      const over = Math.abs(x) <= widthAt(climb.hops, elapsed) / 2 && !crackling(climb.hops, elapsed)
      ctx.strokeStyle = over ? '#eaffad' : '#ffffffa8'
      ctx.lineWidth = 4
      ctx.lineCap = 'round'
      ctx.setLineDash([0.1, 10])
      ctx.lineDashOffset = reduce ? 0 : clock * 24
      ctx.beginPath()
      ctx.moveTo(W / 2, line(0) - Math.min(94, area * 0.175) - 8)
      ctx.lineTo(W / 2, line(1) + 34)
      ctx.stroke()
      ctx.setLineDash([])
    }
    drawBunny(line(up - view) + ride + 3, up)
    scene.mist(ctx, H, height, clock)
    fx.end(ctx)
  }

  shell.loop(dt => {
    clock += dt
    fx.step(dt)
    // A light spring settles every squash and stretch.
    bounce += (-squash * 420 - bounce * 17) * dt
    squash += bounce * dt
    if (mood) {
      mood.age += dt
      if (mood.age > mood.until) mood = null
    }
    if (flight) {
      const before = flight.progress
      flight.progress = Math.min(1, before + dt / seconds())
      const { up, view } = path()
      trail.push({ x: W / 2, y: line(up - view) - 34 })
      if (trail.length > 16) trail.shift()
      const passed = (at: number) => before < at && flight!.progress >= at
      if (flight.landing.zapped && passed(0.36)) {
        sfx('boom')
        fx.shake(0.5)
        fx.burst(W / 2, line(1), ['#fff48a', '#fff', '#9bb4ff'], { count: 22, speed: 220 })
      }
      if (sprung() && passed(0.45)) {
        sfx('bounce')
        sfx('power')
        fx.burst(W / 2, line(1 - view), ['#ffb3d9', '#fff'], { count: 16, speed: 170 })
      }
      if (flight.progress >= 1) land()
      return
    }
    elapsed += dt
    x = offset(climb.hops, elapsed)
    if (elapsed >= patience(climb.hops)) {
      sfx('hurt')
      take({ next: slip(climb), points: 0, perfect: false, healed: false, zapped: false }, true)
      fx.burst(W / 2, line(0), '#ffffffdd', { count: 20, speed: 130, gravity: 40, size: 7 })
    }
    hint()
  }, draw)
  const watcher = new ResizeObserver(fit)
  watcher.observe(shell.main)
  shell.onDestroy(() => watcher.disconnect())
  next()
  score()
  fit()
  shell.start()
  return shell
}

