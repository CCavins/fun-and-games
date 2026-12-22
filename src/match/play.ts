import { icon } from '../icons.ts'
import { isMuted, setMuted, sfx } from '../game/audio.ts'
import { loadMuted, saveMuted } from '../storage.ts'
import { faceArt } from './faces.ts'
import { advance, cleared, flip, hide, remaining, startRun } from './game.ts'
import { loadMatch, saveMatch } from './storage.ts'
import './play.css'

export function mountMatch(root: HTMLElement) {
  const loaded = loadMatch()
  let run = loaded.saved && !cleared(loaded.saved) ? loaded.saved : loaded.saved ? advance(loaded.saved) : startRun()
  let record = loaded.best
  let previousBest = loaded.best
  let wait = 0
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches
  setMuted(loadMuted())

  root.innerHTML = `
    <main class="match" aria-label="Lantern Match">
      <header>
        <a class="round" href="#/" aria-label="Save and return to games">${icon('back')}</a>
        <strong>Lantern Match</strong>
        <button class="round" data-pause aria-label="Pause">${icon('pause')}</button>
      </header>
      <div class="match-stats">
        <span>${icon('trophy')} <b data-best></b></span>
        <strong data-score></strong>
        <span>Moves <b data-moves></b></span>
      </div>
      <div class="lanterns">
        <div class="match-board" role="grid" aria-label="Lantern cards"></div>
        <p class="hint"></p>
      </div>
      <div class="sr-only" role="status"></div>
      <dialog class="match-menu game-menu" aria-labelledby="match-title">
        <h2 id="match-title"></h2>
        <p></p>
        <button class="launch-btn" data-resume>Resume</button>
        <button class="launch-btn" data-again>Start over</button>
        <button data-audio></button>
        <a href="#/games/match" data-help>How to play</a>
        <a href="#/">Back to games</a>
      </dialog>
    </main>`

  const get = (selector: string) => root.querySelector<HTMLElement>(selector)!
  const board = get('.match-board')
  const menu = root.querySelector('dialog')!

  function paint() {
    get('[data-score]').textContent = run.score.toLocaleString()
    get('[data-best]').textContent = record.toLocaleString()
    get('[data-moves]').textContent = `${remaining(run)} left`
    const pairs = run.cards.length / 2
    const found = run.cards.filter(card => card.matched).length / 2
    get('.hint').textContent = `Round ${run.round}. ${found} of ${pairs} pairs found.`
    board.style.setProperty('--cols', String(run.cols))
    board.style.setProperty('--rows', String(run.rows))
    board.innerHTML = run.cards.map((card, index) => {
      const open = card.matched || run.open.includes(index)
      return `<button class="lantern${open ? ' open' : ''}${card.matched ? ' matched' : ''}" data-card="${index}" aria-label="${open ? 'Face-up lantern' : 'Face-down lantern'}">${open ? faceArt(card.face) : '<span></span>'}</button>`
    }).join('')
  }

  function persist() {
    record = saveMatch(run).best
    paint()
  }

  function settleMiss() {
    wait = 0
    run = hide(run)
    persist()
    if (run.over) showMenu()
  }

  function choose(index: number) {
    if (menu.open || run.over || wait) return
    const result = flip(run, index)
    if (result.event === 'ignore') return
    run = result.run
    if (result.event === 'flip') sfx('flip')
    else if (result.event === 'miss') sfx('deny')
    else sfx(result.event === 'clear' ? 'perfect' : 'merge')
    persist()
    get('[role=status]').textContent = result.event === 'match' ? `Matched. Score ${run.score}.`
      : result.event === 'clear' ? `Round ${run.round} cleared.`
      : result.event === 'miss' ? `${remaining(run)} moves left.` : ''
    if (result.event === 'miss') {
      wait = window.setTimeout(settleMiss, reduce ? 280 : 700)
      return
    }
    if (result.event === 'clear') {
      wait = window.setTimeout(() => {
        wait = 0
        run = advance(run)
        persist()
      }, reduce ? 200 : 650)
    }
  }

  function soundLabel() {
    get('[data-audio]').textContent = isMuted() ? 'Sound off' : 'Sound on'
  }

  function showMenu() {
    if (menu.open) return
    if (wait) {
      clearTimeout(wait)
      wait = 0
      if (run.open.length === 2 && !run.cards[run.open[0]]?.matched) run = hide(run)
      else if (cleared(run)) run = advance(run)
    }
    persist()
    const over = run.over
    get('h2').textContent = !over ? 'Paused' : run.score > previousBest ? 'New high score!' : 'Out of moves'
    get('.match-menu p').textContent = `${run.score.toLocaleString()} points · Round ${run.round} · Best ${record.toLocaleString()}`
    get('[data-resume]').hidden = over
    get('[data-again]').textContent = over ? 'Play again' : 'Start over'
    get('[data-again]').classList.toggle('secondary', !over)
    soundLabel()
    menu.showModal()
  }

  function resume() {
    if (run.over) return
    menu.close()
    board.querySelector<HTMLButtonElement>('button')?.focus({ preventScroll: true })
  }

  function restart() {
    previousBest = record
    if (wait) clearTimeout(wait)
    wait = 0
    run = startRun()
    saveMatch(null)
    record = loadMatch().best
    get('[role=status]').textContent = ''
    paint()
    resume()
  }

  board.onclick = event => {
    const button = (event.target as HTMLElement).closest<HTMLButtonElement>('[data-card]')
    if (!button) return
    choose(Number(button.dataset.card))
  }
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
    }
  }
  function visibility() {
    if (document.hidden) showMenu()
  }
  function leave() {
    if (!run.over) saveMatch(run)
  }
  document.addEventListener('keydown', key)
  document.addEventListener('visibilitychange', visibility)
  window.addEventListener('pagehide', leave)
  paint()
  return {
    destroy() {
      if (wait) clearTimeout(wait)
      if (!run.over) saveMatch(cleared(run) ? advance(run) : hide(run))
      document.removeEventListener('keydown', key)
      document.removeEventListener('visibilitychange', visibility)
      window.removeEventListener('pagehide', leave)
      menu.close()
    },
  }
}
