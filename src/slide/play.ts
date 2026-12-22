import { icon } from '../icons.ts'
import { isMuted, setMuted, sfx } from '../game/audio.ts'
import { loadMuted, saveMuted } from '../storage.ts'
import { slide, startRun } from './game.ts'
import { loadSlide, saveSlide } from './storage.ts'
import './play.css'

export function mountSlide(root: HTMLElement) {
  const loaded = loadSlide()
  let run = loaded.saved ?? startRun()
  let record = loaded.best
  setMuted(loadMuted())

  root.innerHTML = `
    <main class="slide" aria-label="Tile Slide">
      <header>
        <a class="round" href="#/" aria-label="Save and return to games">${icon('back')}</a>
        <strong>Tile Slide</strong>
        <button class="round" data-pause aria-label="Pause">${icon('pause')}</button>
      </header>
      <div class="slide-stats">
        <span>${icon('trophy')} <b data-best></b></span>
        <strong data-score></strong>
        <span>Moves <b data-moves></b></span>
      </div>
      <div class="slide-wrap">
        <div class="slide-board" role="grid" aria-label="Sliding tiles"></div>
        <p class="hint">Tap a tile beside the gap to slide it.</p>
      </div>
      <div class="sr-only" role="status"></div>
      <dialog class="slide-menu game-menu" aria-labelledby="slide-title">
        <h2 id="slide-title"></h2>
        <p></p>
        <button class="launch-btn" data-resume>Resume</button>
        <button class="launch-btn" data-again>Start over</button>
        <button data-audio></button>
        <a href="#/games/slide" data-help>How to play</a>
        <a href="#/">Back to games</a>
      </dialog>
    </main>`

  const get = (selector: string) => root.querySelector<HTMLElement>(selector)!
  const board = get('.slide-board')
  const menu = root.querySelector('dialog')!

  function paint() {
    get('[data-score]').textContent = run.score.toLocaleString()
    get('[data-best]').textContent = record.toLocaleString()
    get('[data-moves]').textContent = String(run.moves)
    board.style.setProperty('--size', String(run.size))
    board.innerHTML = run.tiles.map((tile, index) => tile
      ? `<button class="piece" data-tile="${index}">${tile}</button>`
      : `<span class="gap" data-tile="${index}"></span>`).join('')
  }

  function persist() {
    record = saveSlide(run).best
    paint()
  }

  function choose(index: number) {
    if (menu.open) return
    const result = slide(run, index)
    if (!result.moved) {
      sfx('deny')
      return
    }
    run = result.run
    sfx(result.solvedNow ? 'perfect' : 'slide')
    persist()
    if (result.solvedNow) {
      get('.hint').textContent = run.size === 4 ? 'Solved! A bigger board is next.' : 'Solved! Another board is ready.'
      get('[role=status]').textContent = `Board solved. Score ${run.score}.`
    }
  }

  function soundLabel() {
    get('[data-audio]').textContent = isMuted() ? 'Sound off' : 'Sound on'
  }

  function showMenu() {
    if (menu.open) return
    persist()
    get('h2').textContent = 'Paused'
    get('.slide-menu p').textContent = `${run.score.toLocaleString()} points · ${run.solvedCount} solved · Best ${record.toLocaleString()}`
    get('[data-resume]').hidden = false
    soundLabel()
    menu.showModal()
  }

  function resume() {
    menu.close()
  }

  function restart() {
    run = startRun()
    saveSlide(run)
    get('.hint').textContent = 'Tap a tile beside the gap to slide it.'
    paint()
    resume()
  }

  board.onclick = event => {
    const button = (event.target as HTMLElement).closest<HTMLElement>('[data-tile]')
    if (button) choose(Number(button.dataset.tile))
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
    resume()
  }
  function key(event: KeyboardEvent) {
    if (event.key === 'Escape' && !menu.open) {
      event.preventDefault()
      showMenu()
    }
  }
  function visibility() { if (document.hidden) showMenu() }
  function leave() { saveSlide(run) }
  document.addEventListener('keydown', key)
  document.addEventListener('visibilitychange', visibility)
  window.addEventListener('pagehide', leave)
  paint()
  return {
    destroy() {
      saveSlide(run)
      document.removeEventListener('keydown', key)
      document.removeEventListener('visibilitychange', visibility)
      window.removeEventListener('pagehide', leave)
      menu.close()
    },
  }
}
