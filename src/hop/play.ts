import { icon } from '../icons.ts'
import { buzz, comboNote, sfx } from '../game/audio.ts'
import { mountShell } from '../shell.ts'
import { HEART_STREAK, jump, multiplier, offset, startClimb, target, widthAt } from './game.ts'
import { loadClimb, saveClimb } from './storage.ts'
import './play.css'

export function mountHop(root: HTMLElement) {
  const { saved, best } = loadClimb()
  let climb = saved ?? startClimb()
  let record = best
  let previousBest = best

  const shell = mountShell(root, {
    id: 'hop',
    name: 'Cloud Hop',
    body: `
      <div class="hop-stats">
        <span class="hearts"></span>
        <strong class="points" aria-label="Score"></strong>
        <span class="record">${icon('trophy')} <b></b></span>
      </div>
      <button class="sky" aria-label="Hop straight up. Tap when the cloud is above the bunny.">
        <span class="glints" aria-hidden="true"></span>
        <span class="trail"></span>
        <span class="puff future"></span>
        <span class="puff base"></span>
        <span class="puff target"></span>
        <span class="rabbit"></span>
        <span class="streak"></span>
        <span class="result"></span>
        <span class="prompt">Tap to hop</span>
        <span class="tip">Wait for the cloud to line up above you</span>
      </button>
`,
    isOver: () => !climb.hearts,
    score: () => climb.score,
    previousBest: () => previousBest,
    summary: () => `${climb.score.toLocaleString()} points · ${climb.hops} ${climb.hops === 1 ? 'hop' : 'hops'} · Best ${record.toLocaleString()}`,
    save: () => { record = saveClimb(flight?.next ?? climb) },
    onPause: settle,
    onResume: () => sky.focus({ preventScroll: true }),
    restart() {
      previousBest = record
      flight = null
      climb = startClimb()
      saveClimb(climb)
      sky.classList.remove('jumping')
      positionClouds()
      score()
    },
    onKey(event) {
      if (event.repeat || event.code !== 'Space') return
      event.preventDefault()
      hop()
    },
  })
  const { get, reduce } = shell
  const sky = get('.sky')
  const bunny = get('.rabbit')
  const moving = get('.target')
  const future = get('.future')
  const base = get('.base')
  const result = get('.result')
  let elapsed = 0
  let x = 0
  let flight: ReturnType<typeof jump> | null = null
  let progress = 0
  let sprung = false

  function score() {
    // A new stretch of sky every ten hops, without interrupting the climb.
    shell.main.dataset.sky = ['day', 'sunset', 'twilight', 'night'][Math.floor(climb.hops / 10) % 4]
    get('.points').textContent = climb.score.toLocaleString()
    get('.record b').textContent = record.toLocaleString()
    shell.hearts(climb.hearts)
    const { kind, star } = target(climb.hops)
    get('.streak').textContent = climb.streak >= 3 ? `Streak ${climb.streak} · ×${multiplier(climb.streak)}` : ''
    get('.tip').textContent = climb.hops === 0 ? 'Wait for the cloud to line up above you'
      : kind === 'spring' ? 'Springy cloud: bounce up two at once'
      : kind === 'fade' ? 'Fading cloud: it shrinks while you wait'
      : kind === 'stop' ? 'Stop-start cloud: catch it when it rests'
      : star ? 'Catch the star for 25 extra points'
      : climb.hearts < 3 && climb.streak >= 3 ? `${HEART_STREAK - climb.streak % HEART_STREAK} more perfect for a heart`
      : `${climb.hops} ${climb.hops === 1 ? 'hop' : 'hops'} · Three perfect landings double your points`
  }

  function positionClouds() {
    const { width, star } = target(climb.hops)
    moving.style.width = `${width / 3.6}%`
    moving.dataset.kind = target(climb.hops).kind
    future.dataset.kind = target(climb.hops + 1).kind
    moving.style.opacity = ''
    moving.classList.toggle('with-star', star)
    future.classList.toggle('with-star', target(climb.hops + 1).star)
    future.style.width = `${target(climb.hops + 1).width / 3.6}%`
    base.style.width = `${target(Math.max(0, climb.hops - 1)).width / 3.6}%`
    base.style.transform = ''
    base.style.opacity = ''
    bunny.style.transform = ''
    future.style.top = ''
    future.style.opacity = ''
    future.style.left = `${50 + offset(climb.hops + 1, 0) / 3.6}%`
    moving.style.top = ''
    elapsed = 0
    aim()
  }

  function aim() {
    x = offset(climb.hops, elapsed)
    const width = widthAt(climb.hops, elapsed)
    const aligned = Math.abs(x) <= width / 2
    if (target(climb.hops).kind === 'fade') {
      moving.style.width = `${width / 3.6}%`
      moving.style.opacity = String(0.35 + 0.65 * width / target(climb.hops).width)
    }
    sky.classList.toggle('aligned', aligned)
    moving.style.left = `${50 + x / 3.6}%`
  }

  function hop() {
    if (flight || !shell.playing()) return
    flight = jump(climb, x, widthAt(climb.hops, elapsed))
    sprung = flight.next.hops > climb.hops + 1
    // Persist immediately so exiting mid-jump never loses or repeats the move.
    record = saveClimb(flight.next)
    progress = 0
    sky.classList.add('jumping')
    sfx('hop')
  }

  function animateHop(dt: number) {
    if (!flight) return
    progress = Math.min(1, progress + dt / (reduce ? 0.18 : 0.52))
    const { next, points, perfect, healed } = flight
    const arc = Math.sin(progress * Math.PI)
    if (!reduce) {
      if (points) {
        // Scroll the next cloud into place as the bunny reaches its apex.
        const scroll = Math.max(0, (progress - 0.45) / 0.55)
        moving.style.top = `${40 + 30 * scroll}%`
        moving.style.left = `${50 + (1 - scroll) * x / 3.6}%`
        future.style.top = `${10 + 30 * scroll}%`
        future.style.opacity = String(0.55 + 0.45 * scroll)
        base.style.transform = `translateY(${180 * scroll}%)`
        base.style.opacity = String(1 - scroll)
      }
      bunny.style.transform = `translateY(${-arc * (sprung ? 290 : points ? 205 : 112)}%) rotate(${arc * (sprung ? 360 / Math.max(arc, 0.01) * progress : points ? 10 : -18)}deg)`
    }
    if (progress < 1) return
    const before = climb
    climb = next
    flight = null
    sky.classList.remove('jumping')
    score()
    positionClouds()
    if (healed) sfx('power')
    else if (Math.floor(climb.hops / 10) > Math.floor(before.hops / 10)) sfx('fanfare')
    else if (perfect) comboNote(climb.streak - 1)
    else sfx(points ? 'land' : 'hurt')
    if (!points) buzz(50)
    if (!reduce && points) {
      const sparks = get('.glints')
      sparks.getAnimations().forEach(animation => animation.cancel())
      sparks.animate([
        { scale: 0.4, opacity: 0 },
        { scale: 1, opacity: 1, offset: 0.3 },
        { scale: perfect ? 1.6 : 1.3, opacity: 0 },
      ], 440)
    }
    result.textContent = points ? `${healed ? '+1 ♥ ' : perfect ? 'Perfect! ' : ''}+${points}` : 'Miss! −1 ♥'
    result.classList.toggle('miss', !points)
    result.getAnimations().forEach(animation => animation.cancel())
    result.animate([{ opacity: 1 }, { opacity: 1, offset: 0.65 }, { opacity: 0, translate: reduce ? '0' : '0 -24px' }], 720)
    shell.say(`${result.textContent}. Score ${climb.score}. ${climb.hearts} lives left.`)
    if (!climb.hearts) shell.showMenu()
  }

  // Pausing mid-jump lands the hop that was already locked in.
  function settle() {
    if (!flight) return
    climb = flight.next
    flight = null
    sky.classList.remove('jumping')
    score()
    positionClouds()
  }

  sky.onpointerdown = event => {
    if (event.isPrimary && event.button === 0) hop()
  }
  sky.onclick = event => { if (event.detail === 0) hop() }

  shell.loop(dt => {
    if (flight) animateHop(dt)
    else {
      elapsed += dt
      aim()
    }
  }, () => {})
  positionClouds()
  score()
  shell.start()
  return shell
}
