import { icon } from './icons.ts'
import { isMuted, setMuted, sfx } from './game/audio.ts'
import { musicOn, playMusic, setMusic } from './music.ts'
import { loadMuted, saveMuted } from './storage.ts'
import { nextGoal, rewardList, settle } from './results.ts'
import { countDown } from './countdown.ts'
import { isDaily, reseed } from './slot.ts'
import './styles/shell.css'

export interface ShellOptions {
  id: string
  name: string
  /** Markup between the header and the pause menu: stats, board and hint. */
  body: string
  /** Real-time games count down before play starts or resumes. */
  countdown?: boolean | (() => boolean)
  /** A loop that plays during the run, with its own switch in the menu. */
  music?: string
  /** Extra settings shown in the pause menu. */
  menu?: string
  isOver(): boolean
  score(): number
  /** The best score before this run began, used to spot a new record. */
  previousBest(): number
  summary(): string
  overTitle?(): string
  /** Played for as long as the credits last, so the end is never announced as a high score. */
  endless?: boolean
  /** The next thing to aim for, shown on the results screen. */
  goal?(): string
  save(): void
  restart(): void
  onPause?(): void
  onResume?(): void
  onKey?(event: KeyboardEvent): void
}

export interface Shell {
  main: HTMLElement
  reduce: boolean
  get<T extends HTMLElement = HTMLElement>(selector: string): T
  /** True only while the player can act: no menu and no countdown. */
  playing(): boolean
  showMenu(): void
  start(): void
  /** Record a finished run, for games that offer a quick retry of their own. Returns any new rewards as list items. */
  conclude(): string
  /** Get ready for that retry. */
  renew(): void
  say(message: string): void
  hearts(lives: number, max?: number): void
  loop(step: (dt: number, now: number) => void, draw: () => void): void
  listen<K extends keyof DocumentEventMap>(type: K, handler: (event: DocumentEventMap[K]) => void): void
  onDestroy(cleanup: () => void): void
  destroy(): void
}

export function mountShell(root: HTMLElement, options: ShellOptions): Shell {
  const { id, name } = options
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches
  const cleanups: (() => void)[] = []
  let frame = 0
  let last = 0
  let stopTimer: (() => void) | null = null
  let destroyed = false
  let settled = false
  let step: ((dt: number, now: number) => void) | null = null
  let draw: (() => void) | null = null
  setMuted(loadMuted())

  root.innerHTML = `
    <main class="${id} game-shell" aria-label="${name}">
      <header>
        <a class="round" href="#/" aria-label="Save and return to games">${icon('back')}</a>
        <strong>${name}${isDaily() ? '<small class="daily-mark">Daily challenge</small>' : ''}</strong>
        <button class="round" data-pause aria-label="Pause">${icon('pause')}</button>
      </header>
      ${options.body}
      <div class="sr-only" role="status"></div>
      <div class="countdown" aria-hidden="true" hidden></div>
      <dialog class="${id}-menu game-menu" aria-labelledby="${id}-title">
        <h2 id="${id}-title"></h2>
        <p data-summary></p>
        <ul class="rewards" data-rewards hidden></ul>
        <p class="goal" data-goal hidden></p>
        <button class="launch-btn" data-resume>Resume</button>
        <button class="launch-btn" data-again>Start over</button>
        <button data-audio></button>
        ${options.music ? '<button data-music></button>' : ''}
        ${options.menu ?? ''}
        <a href="#/games/${id}" data-help>How to play</a>
        <a href="#/">Back to games</a>
      </dialog>
    </main>`

  const main = root.querySelector<HTMLElement>('main')!
  const get = <T extends HTMLElement = HTMLElement>(selector: string) => main.querySelector<T>(selector)!
  const menu = main.querySelector<HTMLDialogElement>('dialog.game-menu')!
  const counter = get('.countdown')
  // Games are played with fast, repeated touches, so the browser's own zoom and menus stay out of the way.
  for (const type of ['contextmenu', 'gesturestart', 'dblclick']) main.addEventListener(type, event => event.preventDefault())

  function playing(): boolean {
    return !destroyed && !menu.open && !stopTimer && !options.isOver()
  }

  function tick(now: number): void {
    const dt = Math.min(0.032, Math.max(0, (now - last) / 1000))
    last = now
    if (playing()) step?.(dt, now)
    if (destroyed) return
    draw?.()
    if (!menu.open) frame = requestAnimationFrame(tick)
  }

  function run(): void {
    cancelAnimationFrame(frame)
    if (!step) return
    last = performance.now()
    frame = requestAnimationFrame(tick)
  }

  function stopCount(): void {
    stopTimer?.()
    stopTimer = null
  }

  function begin(): void {
    stopCount()
    if (options.music) playMusic(options.music)
    const counts = typeof options.countdown === 'function' ? options.countdown() : options.countdown
    if (!counts) {
      options.onResume?.()
      run()
      return
    }
    stopTimer = countDown(counter, reduce, () => {
      stopTimer = null
      options.onResume?.()
    })
    run()
  }

  function soundLabel(): void {
    get('[data-audio]').textContent = isMuted() ? 'Sound off' : 'Sound on'
    const music = main.querySelector<HTMLButtonElement>('[data-music]')
    if (!music) return
    music.textContent = musicOn() && !isMuted() ? 'Music on' : 'Music off'
    music.disabled = isMuted()
  }

  function showMenu(): void {
    if (menu.open || destroyed) return
    stopCount()
    cancelAnimationFrame(frame)
    playMusic(null)
    options.onPause?.()
    options.save()
    draw?.()
    const over = options.isOver()
    const record = over && !options.endless && options.score() > options.previousBest()
    get(`#${id}-title`).textContent = !over ? 'Paused' : record ? 'New high score!' : options.overTitle?.() ?? 'Nice try!'
    get('[data-summary]').textContent = options.summary()
    const rewards = over && settled ? [] : settle(id, options.score(), options.previousBest(), over)
    settled = over
    get('[data-rewards]').innerHTML = rewardList(rewards)
    get('[data-rewards]').hidden = !rewards.length
    const goal = options.goal?.() || (over && !options.endless ? nextGoal(id, options.score(), options.previousBest()) : '')
    get('[data-goal]').textContent = goal
    get('[data-goal]').hidden = !goal
    get('[data-resume]').hidden = over
    get('[data-again]').textContent = over ? 'Play again' : 'Start over'
    get('[data-again]').classList.toggle('secondary', !over)
    soundLabel()
    if (record || rewards.length) sfx('fanfare')
    menu.showModal()
  }

  function resume(): void {
    if (options.isOver()) return
    menu.close()
    begin()
  }

  get('[data-pause]').onclick = showMenu
  get('[data-resume]').onclick = resume
  get('[data-again]').onclick = () => {
    settled = false
    reseed()
    options.restart()
    menu.close()
    begin()
  }
  get('[data-audio]').onclick = () => {
    setMuted(!isMuted())
    saveMuted(isMuted())
    soundLabel()
    sfx('land')
  }
  if (options.music) get('[data-music]').onclick = () => {
    setMusic(!musicOn())
    soundLabel()
  }
  menu.oncancel = event => {
    event.preventDefault()
    resume()
  }

  function listen<K extends keyof DocumentEventMap>(type: K, handler: (event: DocumentEventMap[K]) => void): void {
    document.addEventListener(type, handler)
    cleanups.push(() => document.removeEventListener(type, handler))
  }

  listen('keydown', event => {
    if (menu.open) return
    if (event.key === 'Escape') {
      event.preventDefault()
      showMenu()
      return
    }
    // Space and Enter on a header button should press that button, not play.
    if ((event.target as Element | null)?.closest?.('header') && (event.key === ' ' || event.key === 'Enter')) return
    if (playing()) options.onKey?.(event)
  })
  listen('visibilitychange', () => { if (document.hidden) showMenu() })
  const leave = () => options.save()
  window.addEventListener('pagehide', leave)
  cleanups.push(() => window.removeEventListener('pagehide', leave))

  return {
    main,
    reduce,
    get,
    playing,
    showMenu,
    start: begin,
    conclude() {
      const rewards = settled ? [] : settle(id, options.score(), options.previousBest(), true)
      settled = true
      if (rewards.length) sfx('fanfare')
      return rewardList(rewards)
    },
    renew() {
      settled = false
      reseed()
    },
    say(message) { get('[role=status]').textContent = message },
    hearts(lives, max = 3) {
      const box = get('.hearts')
      if (box.dataset.lives === String(lives)) return
      box.dataset.lives = String(lives)
      box.innerHTML = Array.from({ length: max }, (_, i) => `<span class="${i >= lives ? 'lost' : ''}">${icon('heart')}</span>`).join('')
      box.ariaLabel = `${lives} lives left`
    },
    loop(nextStep, nextDraw) {
      step = nextStep
      draw = nextDraw
      draw()
    },
    listen,
    onDestroy(cleanup) { cleanups.push(cleanup) },
    destroy() {
      if (destroyed) return
      options.save()
      if (!settled) settle(id, options.score(), options.previousBest(), options.isOver())
      destroyed = true
      playMusic(null)
      stopCount()
      cancelAnimationFrame(frame)
      cleanups.forEach(cleanup => cleanup())
      if (menu.open) menu.close()
    },
  }
}

const watched = new WeakMap<HTMLCanvasElement, ResizeObserver>()

/**
 * Size a canvas for sharp drawing while keeping game coordinates fixed. It is
 * resized when the board grows or shrinks, as on iPad or when a phone browser
 * hides its toolbars.
 */
export function sharpCanvas(canvas: HTMLCanvasElement, width: number, height: number): CanvasRenderingContext2D {
  const ctx = canvas.getContext('2d')!
  const fit = () => {
    const dpr = Math.min(2, window.devicePixelRatio || 1)
    // Enough pixels for the size on screen, within what a phone can redraw each frame.
    const scale = Math.min(4, dpr * Math.max(1, canvas.clientWidth / width))
    const wide = Math.round(width * scale)
    const tall = Math.round(height * scale)
    if (canvas.width === wide && canvas.height === tall && ctx.getTransform().a === scale) return
    // Resizing wipes a canvas, and a paused game will not draw it again.
    const old = document.createElement('canvas')
    old.width = canvas.width
    old.height = canvas.height
    old.getContext('2d')!.drawImage(canvas, 0, 0)
    canvas.width = wide
    canvas.height = tall
    ctx.setTransform(scale, 0, 0, scale, 0, 0)
    if (old.width && old.height) ctx.drawImage(old, 0, 0, width, height)
  }
  watched.get(canvas)?.disconnect()
  canvas.width = width
  canvas.height = height
  fit()
  const observer = new ResizeObserver(fit)
  observer.observe(canvas)
  watched.set(canvas, observer)
  return ctx
}
