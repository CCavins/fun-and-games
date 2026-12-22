import { icon } from '../icons.ts'
import { sfx } from '../game/audio.ts'
import { mountShell } from '../shell.ts'
import { slide, startRun } from './game.ts'
import { loadSlide, saveSlide } from './storage.ts'
import './play.css'

const HINT = 'Tap a tile beside the gap, or use the arrow keys.'

export function mountSlide(root: HTMLElement) {
  const loaded = loadSlide()
  let run = loaded.saved ?? startRun()
  let record = loaded.best
  let previousBest = loaded.best
  let pieces = new Map<number, HTMLButtonElement>()

  const shell = mountShell(root, {
    id: 'slide',
    name: 'Tile Slide',
    body: `
      <div class="slide-stats">
        <span>${icon('trophy')} <b data-best></b></span>
        <strong data-score></strong>
        <span>Moves <b data-moves></b></span>
      </div>
      <div class="slide-wrap">
        <div class="slide-board" role="group" aria-label="Sliding tiles"></div>
        <p class="hint">${HINT}</p>
      </div>`,
    isOver: () => run.over,
    score: () => run.score,
    previousBest: () => previousBest,
    summary: () => `${run.score.toLocaleString()} points · ${run.solvedCount} solved · Best ${record.toLocaleString()}`,
    save: persist,
    restart() {
      previousBest = record
      run = startRun()
      shell.get('.hint').textContent = HINT
      deal()
      persist()
    },
    onKey(event) {
      // An arrow pushes the tile next to the gap in that direction.
      const { size } = run
      const gap = run.tiles.indexOf(0)
      const col = gap % size
      const row = Math.floor(gap / size)
      const from = event.key === 'ArrowLeft' ? col < size - 1 ? gap + 1 : -1
        : event.key === 'ArrowRight' ? col > 0 ? gap - 1 : -1
        : event.key === 'ArrowUp' ? row < size - 1 ? gap + size : -1
        : event.key === 'ArrowDown' ? row > 0 ? gap - size : -1
        : null
      if (from === null) return
      event.preventDefault()
      if (from < 0) sfx('deny')
      else choose(from)
    },
  })
  const board = shell.get('.slide-board')

  /** Each tile keeps its own element, so moves glide and focus follows. */
  function deal() {
    board.style.setProperty('--size', String(run.size))
    board.innerHTML = Array.from({ length: run.tiles.length - 1 }, (_, i) => `<button class="piece" data-tile="${i + 1}">${i + 1}</button>`).join('')
    pieces = new Map([...board.querySelectorAll<HTMLButtonElement>('.piece')].map(piece => [Number(piece.dataset.tile), piece]))
    paint()
  }

  function paint() {
    run.tiles.forEach((tile, i) => {
      const piece = pieces.get(tile)
      if (!piece) return
      const row = Math.floor(i / run.size)
      const col = i % run.size
      piece.style.setProperty('--row', String(row))
      piece.style.setProperty('--col', String(col))
      piece.classList.toggle('home', tile === i + 1)
      piece.ariaLabel = `Tile ${tile}, row ${row + 1}, column ${col + 1}`
    })
  }

  function persist() {
    record = saveSlide(run).best
    shell.get('[data-score]').textContent = run.score.toLocaleString()
    shell.get('[data-best]').textContent = record.toLocaleString()
    shell.get('[data-moves]').textContent = String(run.moves)
  }

  function choose(index: number) {
    if (!shell.playing()) return
    const result = slide(run, index)
    if (!result.moved) {
      sfx('deny')
      return
    }
    run = result.run
    if (result.solvedNow) {
      sfx('fanfare')
      deal()
      shell.get('.hint').textContent = run.size === 4 ? 'Solved! A bigger board is next.' : 'Solved! Another board is ready.'
      shell.say(`Board solved. Score ${run.score}.`)
    } else {
      sfx('slide')
      paint()
    }
    persist()
  }

  board.onclick = event => {
    const button = (event.target as HTMLElement).closest<HTMLElement>('[data-tile]')
    if (button) choose(run.tiles.indexOf(Number(button.dataset.tile)))
  }
  deal()
  persist()
  shell.start()
  return shell
}
