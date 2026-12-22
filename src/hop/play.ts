import { icon } from '../icons.ts'
import { isMuted, setMuted, sfx } from '../game/audio.ts'
import { loadMuted, saveMuted } from '../storage.ts'
import { jump, offset, startClimb, target } from './game.ts'
import { loadClimb, saveClimb } from './storage.ts'
import './play.css'

export function mountHop(root: HTMLElement) {
  const { saved, best } = loadClimb()
  let climb = saved ?? startClimb()
  let record = best
  let previousBest = best
  setMuted(loadMuted())
  root.innerHTML = `
    <main class="hop" aria-label="Cloud Hop">
      <header>
        <a class="round" href="#/" aria-label="Save and return to games">${icon('back')}</a>
        <strong>Cloud Hop</strong>
        <button class="round" data-pause aria-label="Pause">${icon('pause')}</button>
      </header>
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
        <span class="result"></span>
        <span class="prompt">Tap to hop</span>
        <span class="tip">Wait for the cloud to line up above you</span>
      </button>
      <div class="sr-only" role="status"></div>
      <dialog class="hop-menu game-menu" aria-labelledby="hop-title">
        <h2 id="hop-title"></h2>
        <p></p>
        <button class="launch-btn" data-resume>Resume</button>
        <button class="launch-btn" data-again>Start over</button>
        <button data-audio></button>
        <a href="#/games/hop" data-help>How to play</a>
        <a href="#/">Back to games</a>
      </dialog>
    </main>`

  const get = (selector: string) => root.querySelector<HTMLElement>(selector)!
  const sky = get('.sky')
  const bunny = get('.rabbit')
  const moving = get('.target')
  const future = get('.future')
  const base = get('.base')
  const result = get('.result')
  const menu = root.querySelector('dialog')!
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches
  let elapsed = 0
  let x = 0
  let flight: ReturnType<typeof jump> | null = null
  let progress = 0
  let last = performance.now()
  let frame = 0

  function score() {
    // A new stretch of sky every ten hops, without interrupting the climb.
    get('.hop').dataset.sky = ['day', 'sunset', 'twilight'][Math.floor(climb.hops / 10) % 3]
    get('.points').textContent = climb.score.toLocaleString()
    get('.record b').textContent = record.toLocaleString()
    get('.hearts').innerHTML = [1, 2, 3].map(i =>
      `<span class="${i > climb.hearts ? 'lost' : ''}">${icon('heart')}</span>`).join('')
    get('.hearts').ariaLabel = `${climb.hearts} lives left`
    get('.tip').textContent = climb.hops === 0 ? 'Wait for the cloud to line up above you'
      : target(climb.hops).star ? 'Catch the star for 25 extra points'
      : `${climb.hops} ${climb.hops === 1 ? 'hop' : 'hops'} · Land in the middle for +5`
  }

  function positionClouds() {
    const { width, star } = target(climb.hops)
    moving.style.width = `${width / 3.6}%`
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
    const aligned = Math.abs(x) <= target(climb.hops).width / 2
    sky.classList.toggle('aligned', aligned)
    moving.style.left = `${50 + x / 3.6}%`
  }

  function hop() {
    if (flight || menu.open || !climb.hearts) return
    flight = jump(climb, x)
    // Persist immediately so exiting mid-jump never loses or repeats the move.
    record = saveClimb(flight.next)
    progress = 0
    sky.classList.add('jumping')
    sfx('hop')
  }

  function animateHop(dt: number) {
    if (!flight) return
    progress = Math.min(1, progress + dt / (reduce ? 0.18 : 0.52))
    const { next, points, perfect } = flight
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
      bunny.style.transform = `translateY(${-arc * (points ? 205 : 112)}%) rotate(${arc * (points ? 10 : -18)}deg)`
    }
    if (progress < 1) return
    climb = next
    flight = null
    sky.classList.remove('jumping')
    score()
    positionClouds()
    sfx(points ? perfect ? 'perfect' : 'land' : 'deny')
    if (!reduce && points) {
      const sparks = get('.glints')
      sparks.getAnimations().forEach(animation => animation.cancel())
      sparks.animate([
        { scale: 0.4, opacity: 0 },
        { scale: 1, opacity: 1, offset: 0.3 },
        { scale: perfect ? 1.6 : 1.3, opacity: 0 },
      ], 440)
    }
    result.textContent = points ? `${perfect ? 'Perfect! ' : ''}+${points}` : 'Miss! −1 ♥'
    result.classList.toggle('miss', !points)
    result.getAnimations().forEach(animation => animation.cancel())
    result.animate([{ opacity: 1 }, { opacity: 1, offset: 0.65 }, { opacity: 0, translate: reduce ? '0' : '0 -24px' }], 720)
    get('[role=status]').textContent = `${result.textContent}. Score ${climb.score}. ${climb.hearts} lives left.`
    if (!climb.hearts) showMenu()
  }

  function tick(now: number) {
    const dt = Math.min(0.05, (now - last) / 1000)
    last = now
    if (flight) animateHop(dt)
    else {
      elapsed += dt
      aim()
    }
    if (!menu.open) frame = requestAnimationFrame(tick)
  }

  function soundLabel() {
    get('[data-audio]').textContent = isMuted() ? 'Sound off' : 'Sound on'
  }

  function showMenu() {
    if (menu.open) return
    cancelAnimationFrame(frame)
    if (flight) {
      climb = flight.next
      flight = null
      sky.classList.remove('jumping')
      score()
      positionClouds()
    }
    const over = !climb.hearts
    get('h2').textContent = !over ? 'Paused' : climb.score > previousBest ? 'New high score!' : 'Nice try!'
    get('.hop-menu p').textContent = `${climb.score.toLocaleString()} points · ${climb.hops} ${climb.hops === 1 ? 'hop' : 'hops'} · Best ${record.toLocaleString()}`
    get('[data-resume]').hidden = over
    get('[data-again]').textContent = over ? 'Play again' : 'Start over'
    get('[data-again]').classList.toggle('secondary', !over)
    soundLabel()
    menu.showModal()
  }

  function resume() {
    menu.close()
    sky.focus({ preventScroll: true })
    last = performance.now()
    frame = requestAnimationFrame(tick)
  }

  function restart() {
    previousBest = record
    flight = null
    climb = startClimb()
    saveClimb(climb)
    sky.classList.remove('jumping')
    positionClouds()
    score()
    resume()
  }

  sky.onpointerdown = event => {
    if (event.isPrimary && event.button === 0) hop()
  }
  sky.onclick = event => { if (event.detail === 0) hop() }
  get('[data-pause]').onclick = showMenu
  get('[data-resume]').onclick = resume
  get('[data-again]').onclick = restart
  get('[data-audio]').onclick = () => {
    setMuted(!isMuted())
    saveMuted(isMuted())
    soundLabel()
    sfx('land')
  }
  menu.oncancel = event => {
    event.preventDefault()
    if (climb.hearts) resume()
  }
  function key(event: KeyboardEvent) {
    if (menu.open || event.repeat) return
    if (event.code === 'Space' && event.target !== get('[data-pause]')) {
      event.preventDefault()
      hop()
    } else if (event.key === 'Escape') {
      event.preventDefault()
      showMenu()
    }
  }
  function visibility() {
    if (document.hidden) showMenu()
  }
  document.addEventListener('keydown', key)
  document.addEventListener('visibilitychange', visibility)
  positionClouds()
  score()
  frame = requestAnimationFrame(tick)
  return {
    destroy() {
      cancelAnimationFrame(frame)
      document.removeEventListener('keydown', key)
      document.removeEventListener('visibilitychange', visibility)
      menu.close()
    },
  }
}
