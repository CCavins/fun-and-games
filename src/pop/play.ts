import { icon } from '../icons.ts'
import { isMuted, setMuted, sfx } from '../game/audio.ts'
import { loadMuted, saveMuted } from '../storage.ts'
import { COLS, pop, startRun } from './game.ts'
import { loadPop, savePop } from './storage.ts'
import './play.css'

const TONES = ['', '#ff6d8a', '#6ec8ff', '#ffe066', '#7ddea2']
const NAMES = ['', 'Rose', 'Sky', 'Sun', 'Leaf']

export function mountPop(root: HTMLElement) {
  const loaded = loadPop()
  let run = loaded.saved ?? startRun()
  let record = loaded.best
  let previousBest = loaded.best
  setMuted(loadMuted())

  root.innerHTML = `
    <main class="pop" aria-label="Pond Pop">
      <header>
        <a class="round" href="#/" aria-label="Save and return to games">${icon('back')}</a>
        <strong>Pond Pop</strong>
        <button class="round" data-pause aria-label="Pause">${icon('pause')}</button>
      </header>
      <div class="pop-stats">
        <span>${icon('trophy')} <b data-best></b></span>
        <strong data-score></strong>
        <span>Pops <b data-pops></b></span>
      </div>
      <div class="pond">
        <div class="pop-board" role="grid" aria-label="Lily pads. Tap a group of three or more."></div>
        <p class="hint">Tap a group of three or more matching pads.</p>
      </div>
      <div class="sr-only" role="status"></div>
      <dialog class="pop-menu game-menu" aria-labelledby="pop-title">
        <h2 id="pop-title"></h2>
        <p></p>
        <button class="launch-btn" data-resume>Resume</button>
        <button class="launch-btn" data-again>Start over</button>
        <button data-audio></button>
        <a href="#/games/pop" data-help>How to play</a>
        <a href="#/">Back to games</a>
      </dialog>
    </main>`

  const get = (selector: string) => root.querySelector<HTMLElement>(selector)!
  const board = get('.pop-board')
  const menu = root.querySelector('dialog')!

  function paint() {
    get('[data-score]').textContent = run.score.toLocaleString()
    get('[data-best]').textContent = record.toLocaleString()
    get('[data-pops]').textContent = String(run.pops)
    board.style.setProperty('--cols', String(COLS))
    board.innerHTML = run.cells.map((color, index) => {
      const row = Math.floor(index / COLS) + 1
      const col = (index % COLS) + 1
      return `<button class="pad" data-cell="${index}" style="--tone:${TONES[color]}" aria-label="${NAMES[color]} pad, row ${row}, column ${col}"></button>`
    }).join('')
  }

  function persist() {
    record = savePop(run).best
    paint()
  }

  function choose(index: number) {
    if (menu.open || run.over) return
    const result = pop(run, index)
    if (!result.removed) {
      sfx('deny')
      get('.hint').textContent = 'That group is too small. Tap three or more matching pads.'
      return
    }
    run = result.run
    sfx(result.removed >= 6 ? 'perfect' : 'merge')
    persist()
    get('[role=status]').textContent = `Popped ${result.removed} for ${result.gained}. Score ${run.score}.`
    get('.hint').textContent = run.over ? 'No groups of three left.' : 'Tap a group of three or more matching pads.'
    if (run.over) showMenu()
  }

  function soundLabel() {
    get('[data-audio]').textContent = isMuted() ? 'Sound off' : 'Sound on'
  }

  function showMenu() {
    if (menu.open) return
    persist()
    const over = run.over
    get('h2').textContent = !over ? 'Paused' : run.score > previousBest ? 'New high score!' : 'Pond cleared'
    get('.pop-menu p').textContent = `${run.score.toLocaleString()} points · ${run.pops} pops · Best ${record.toLocaleString()}`
    get('[data-resume]').hidden = over
    get('[data-again]').textContent = over ? 'Play again' : 'Start over'
    get('[data-again]').classList.toggle('secondary', !over)
    soundLabel()
    menu.showModal()
  }

  function resume() {
    if (run.over) return
    menu.close()
  }

  function restart() {
    previousBest = record
    run = startRun()
    savePop(run)
    get('.hint').textContent = 'Tap a group of three or more matching pads.'
    paint()
    resume()
  }

  board.onclick = event => {
    const button = (event.target as HTMLElement).closest<HTMLButtonElement>('[data-cell]')
    if (button) choose(Number(button.dataset.cell))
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
    if (!run.over) savePop(run)
  }
  document.addEventListener('keydown', key)
  document.addEventListener('visibilitychange', visibility)
  window.addEventListener('pagehide', leave)
  paint()
  return {
    destroy() {
      if (!run.over) savePop(run)
      document.removeEventListener('keydown', key)
      document.removeEventListener('visibilitychange', visibility)
      window.removeEventListener('pagehide', leave)
      menu.close()
    },
  }
}
