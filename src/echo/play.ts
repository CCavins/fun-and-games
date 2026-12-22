import { icon } from '../icons.ts'
import { isMuted, setMuted, sfx } from '../game/audio.ts'
import { loadMuted, saveMuted } from '../storage.ts'
import { extend, startRun, tap } from './game.ts'
import { loadEcho, saveEcho } from './storage.ts'
import './play.css'

const TONES = ['#ff6d8a', '#6ec8ff', '#ffe066', '#7ddea2']

export function mountEcho(root: HTMLElement) {
  const loaded = loadEcho()
  let run = loaded.saved ?? startRun()
  let record = loaded.best
  let previousBest = loaded.best
  let watching = true
  let lit = -1
  let timer = 0
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches
  setMuted(loadMuted())

  root.innerHTML = `
    <main class="echo" aria-label="Echo Chime">
      <header>
        <a class="round" href="#/" aria-label="Save and return to games">${icon('back')}</a>
        <strong>Echo Chime</strong>
        <button class="round" data-pause aria-label="Pause">${icon('pause')}</button>
      </header>
      <div class="echo-stats">
        <span class="hearts"></span>
        <strong data-score></strong>
        <span>Round <b data-round></b></span>
      </div>
      <div class="chimes">
        <div class="echo-board" aria-label="Four chimes">
          ${TONES.map((tone, pad) => `<button class="chime" data-pad="${pad}" style="--tone:${tone}" aria-label="Chime ${pad + 1}"></button>`).join('')}
        </div>
        <p class="hint">Watch the chimes, then repeat the pattern.</p>
      </div>
      <div class="sr-only" role="status"></div>
      <dialog class="echo-menu game-menu" aria-labelledby="echo-title">
        <h2 id="echo-title"></h2>
        <p></p>
        <button class="launch-btn" data-resume>Resume</button>
        <button class="launch-btn" data-again>Start over</button>
        <button data-audio></button>
        <a href="#/games/echo" data-help>How to play</a>
        <a href="#/">Back to games</a>
      </dialog>
    </main>`

  const get = (selector: string) => root.querySelector<HTMLElement>(selector)!
  const menu = root.querySelector('dialog')!

  function hud() {
    get('[data-score]').textContent = run.score.toLocaleString()
    get('[data-round]').textContent = String(run.round)
    get('.hearts').innerHTML = [1, 2, 3].map(i => `<span class="${i > run.lives ? 'lost' : ''}">${icon('heart')}</span>`).join('')
    get('.hearts').ariaLabel = `${run.lives} lives left`
    get('.hint').textContent = watching ? 'Watch the pattern.' : 'Repeat the pattern.'
    root.querySelectorAll<HTMLElement>('.chime').forEach((button, pad) => {
      button.classList.toggle('lit', pad === lit)
    })
  }

  function persist() {
    const saved = saveEcho(run)
    record = saved.best
    hud()
  }

  function stopWatch() {
    window.clearTimeout(timer)
    timer = 0
    lit = -1
  }

  function playSequence() {
    stopWatch()
    watching = true
    hud()
    const gap = reduce ? 280 : 520
    let index = 0
    const flash = () => {
      if (menu.open || run.over) return
      if (index >= run.sequence.length) {
        lit = -1
        watching = false
        hud()
        return
      }
      lit = run.sequence[index]
      sfx('flip')
      hud()
      timer = window.setTimeout(() => {
        lit = -1
        hud()
        index++
        timer = window.setTimeout(flash, gap * 0.35)
      }, gap * 0.65)
    }
    timer = window.setTimeout(flash, 350)
  }

  function choose(pad: number) {
    if (menu.open || run.over || watching) return
    const result = tap(run, pad)
    run = result.run
    lit = pad
    hud()
    window.setTimeout(() => {
      if (lit === pad) {
        lit = -1
        hud()
      }
    }, 160)
    if (result.event === 'miss') {
      sfx('deny')
      persist()
      get('[role=status]').textContent = `${run.lives} lives left.`
      if (run.over) showMenu()
      else playSequence()
      return
    }
    sfx('land')
    if (result.event === 'round') {
      sfx('perfect')
      run = extend(run)
      persist()
      get('[role=status]').textContent = `Round ${run.round - 1} cleared.`
      playSequence()
      return
    }
    persist()
  }

  function soundLabel() {
    get('[data-audio]').textContent = isMuted() ? 'Sound off' : 'Sound on'
  }

  function showMenu() {
    if (menu.open) return
    stopWatch()
    persist()
    const over = run.over
    get('h2').textContent = !over ? 'Paused' : run.score > previousBest ? 'New high score!' : 'Nice try!'
    get('.echo-menu p').textContent = `${run.score.toLocaleString()} points · Round ${run.round} · Best ${record.toLocaleString()}`
    get('[data-resume]').hidden = over
    get('[data-again]').textContent = over ? 'Play again' : 'Start over'
    get('[data-again]').classList.toggle('secondary', !over)
    soundLabel()
    menu.showModal()
  }

  function resume() {
    if (run.over) return
    menu.close()
    playSequence()
  }

  function restart() {
    previousBest = record
    run = startRun()
    saveEcho(run)
    resume()
  }

  root.querySelector('.echo-board')!.addEventListener('click', event => {
    const button = (event.target as HTMLElement).closest<HTMLButtonElement>('[data-pad]')
    if (button) choose(Number(button.dataset.pad))
  })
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
    if (!run.over) resume()
  }
  function key(event: KeyboardEvent) {
    if (event.key === 'Escape') {
      event.preventDefault()
      if (!menu.open) showMenu()
      return
    }
    if (menu.open || watching || run.over) return
    const pad = Number(event.key) - 1
    if (pad >= 0 && pad < 4) {
      event.preventDefault()
      choose(pad)
    }
  }
  function visibility() {
    if (document.hidden) showMenu()
  }
  function leave() {
    if (!run.over) saveEcho(run)
  }
  document.addEventListener('keydown', key)
  document.addEventListener('visibilitychange', visibility)
  window.addEventListener('pagehide', leave)
  hud()
  playSequence()
  return {
    destroy() {
      stopWatch()
      if (!run.over) saveEcho(run)
      document.removeEventListener('keydown', key)
      document.removeEventListener('visibilitychange', visibility)
      window.removeEventListener('pagehide', leave)
      menu.close()
    },
  }
}
