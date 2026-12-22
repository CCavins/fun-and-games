import { icon } from '../icons.ts'
import { isMuted, setMuted, sfx } from '../game/audio.ts'
import { loadMuted, saveMuted } from '../storage.ts'
import { applyMove, fruitName, highest, startBoard, type Board, type Dir } from './game.ts'
import { fruitArt, fruitTones } from './fruits.ts'
import { loadMerge, saveMerge } from './storage.ts'
import './play.css'

export function mountMerge(root: HTMLElement) {
  const loaded = loadMerge()
  let board = loaded.saved ?? startBoard()
  let record = loaded.best
  let previousBest = loaded.best
  let previous: Board | null = null
  let busy = false
  let startX = 0
  let startY = 0
  let tracking = false
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches
  setMuted(loadMuted())

  root.innerHTML = `
    <main class="merge" aria-label="Berry Merge">
      <header>
        <a class="round" href="#/" aria-label="Save and return to games">${icon('back')}</a>
        <strong>Berry Merge</strong>
        <button class="round" data-pause aria-label="Pause">${icon('pause')}</button>
      </header>
      <div class="merge-stats">
        <span>${icon('trophy')} <b data-best></b></span>
        <strong data-score></strong>
        <span data-fruit></span>
      </div>
      <div class="orchard">
        <div class="fruit-board" role="application" aria-label="Fruit board. Swipe or use arrow keys to slide.">
          <div class="slots" aria-hidden="true">${'<i></i>'.repeat(16)}</div>
        </div>
        <p class="hint">Swipe to slide the fruit. Matching fruit merge.</p>
        <button class="undo" data-undo type="button" disabled>Undo last slide</button>
      </div>
      <div class="sr-only" role="status"></div>
      <dialog class="merge-menu game-menu" aria-labelledby="merge-title">
        <h2 id="merge-title"></h2>
        <p></p>
        <button class="launch-btn" data-resume>Resume</button>
        <button class="launch-btn" data-again>Start over</button>
        <button data-audio></button>
        <a href="#/games/merge" data-help>How to play</a>
        <a href="#/">Back to games</a>
      </dialog>
    </main>`

  const get = (selector: string) => root.querySelector<HTMLElement>(selector)!
  const stage = get('.fruit-board')
  const menu = root.querySelector('dialog')!

  function paint(current = board, pops: number[] = []) {
    get('[data-score]').textContent = current.score.toLocaleString()
    get('[data-best]').textContent = record.toLocaleString()
    get('[data-fruit]').textContent = fruitName(highest(current))
    get('[data-undo]').toggleAttribute('disabled', !previous || busy || board.over)
    stage.querySelectorAll('.tile').forEach(tile => tile.remove())
    stage.insertAdjacentHTML('beforeend', current.cells.map((tile, index) => {
      if (!tile) return ''
      const tone = fruitTones[tile.value] ?? '#fff1a6'
      return `<div class="tile${pops.includes(index) ? ' pop' : ''}" data-cell="${index}" style="--col:${index % 4};--row:${Math.floor(index / 4)};background:${tone}">${fruitArt(tile.value)}<span>${tile.value}</span></div>`
    }).join(''))
  }

  function persist() {
    record = saveMerge(board).best
    paint()
  }

  function finish(next: Board, gained: number, crownedNow: boolean) {
    board = next
    persist()
    if (gained) {
      get('[role=status]').textContent = `Merged for ${gained}. Score ${board.score}. ${fruitName(highest(board))}.`
    }
    if (crownedNow) get('.hint').textContent = 'Starfruit! Keep merging for a higher score.'
    else if (!board.over) get('.hint').textContent = 'Swipe to slide the fruit. Matching fruit merge.'
    busy = false
    paint()
    if (board.over) showMenu()
  }

  function tryMove(dir: Dir) {
    if (busy || menu.open || board.over) return
    const beforeCrown = board.crowned
    const snapshot = board
    const result = applyMove(board, dir)
    if (!result.moved) {
      sfx('deny')
      return
    }
    previous = snapshot
    busy = true
    sfx(result.gained ? 'merge' : 'slide')
    if (reduce) {
      finish(result.board, result.gained, result.board.crowned && !beforeCrown)
      return
    }
    for (const shift of result.shifts) {
      const tile = stage.querySelector<HTMLElement>(`.tile[data-cell="${shift.from}"]`)
      if (!tile) continue
      tile.style.setProperty('--col', String(shift.to % 4))
      tile.style.setProperty('--row', String(Math.floor(shift.to / 4)))
    }
    window.setTimeout(() => finish(result.board, result.gained, result.board.crowned && !beforeCrown), 130)
  }

  function soundLabel() {
    get('[data-audio]').textContent = isMuted() ? 'Sound off' : 'Sound on'
  }

  function showMenu() {
    if (menu.open) return
    const over = board.over
    get('h2').textContent = !over ? 'Paused' : board.score > previousBest ? 'New high score!' : 'Board full'
    get('.merge-menu p').textContent = `${board.score.toLocaleString()} points · ${fruitName(highest(board))} · Best ${record.toLocaleString()}`
    get('[data-resume]').hidden = over
    get('[data-again]').textContent = over ? 'Play again' : 'Start over'
    get('[data-again]').classList.toggle('secondary', !over)
    soundLabel()
    menu.showModal()
  }

  function resume() {
    menu.close()
    stage.focus({ preventScroll: true })
  }

  function restart() {
    previousBest = record
    previous = null
    board = startBoard()
    record = saveMerge(board).best
    get('.hint').textContent = 'Swipe to slide the fruit. Matching fruit merge.'
    paint()
    resume()
  }

  stage.tabIndex = 0
  stage.onpointerdown = event => {
    if (!event.isPrimary || event.button !== 0 || menu.open) return
    tracking = true
    startX = event.clientX
    startY = event.clientY
    stage.setPointerCapture(event.pointerId)
  }
  stage.onpointerup = event => {
    if (!tracking) return
    tracking = false
    const dx = event.clientX - startX
    const dy = event.clientY - startY
    if (Math.hypot(dx, dy) < 24) return
    tryMove(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up'))
  }
  get('[data-undo]').onclick = () => {
    if (!previous || busy || menu.open || board.over) return
    board = previous
    previous = null
    sfx('slide')
    persist()
    get('.hint').textContent = 'Undid the last slide.'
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
    if (!board.over) resume()
  }
  function key(event: KeyboardEvent) {
    if (menu.open || event.repeat) return
    const dir = ({ ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down', a: 'left', d: 'right', w: 'up', s: 'down' } as Record<string, Dir>)[event.key]
    if (dir) {
      event.preventDefault()
      tryMove(dir)
    } else if (event.key === 'Escape') {
      event.preventDefault()
      showMenu()
    }
  }
  function visibility() {
    if (document.hidden) showMenu()
  }
  function leave() {
    saveMerge(board)
  }
  document.addEventListener('keydown', key)
  document.addEventListener('visibilitychange', visibility)
  window.addEventListener('pagehide', leave)
  paint()
  if (!loaded.saved) saveMerge(board)
  return {
    destroy() {
      saveMerge(board)
      document.removeEventListener('keydown', key)
      document.removeEventListener('visibilitychange', visibility)
      window.removeEventListener('pagehide', leave)
      menu.close()
    },
  }
}
