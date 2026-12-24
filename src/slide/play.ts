import { icon } from '../icons.ts'
import { buzz, comboNote, sfx } from '../game/audio.ts'
import { mountShell } from '../shell.ts'
import { BOARDS, PICTURES, advance, slide, solved, starsFor, startRun } from './game.ts'
import { loadSlide, saveSlide } from './storage.ts'
import './play.css'

const HINT = 'Tap any tile in line with the gap to slide the whole row.'
/** Twelve square paintings, numbered so they stay in the same order. */
const PICTURE_URLS = Object.entries(import.meta.glob<string>('./scene*.webp', { eager: true, query: '?url', import: 'default' }))
  .sort(([a], [b]) => a.localeCompare(b)).map(([, url]) => url).slice(0, PICTURES)

export function mountSlide(root: HTMLElement) {
  const loaded = loadSlide()
  let run = loaded.saved ? advance(loaded.saved) : startRun()
  let record = loaded.best
  let previousBest = loaded.best
  let pieces = new Map<number, HTMLButtonElement>()
  let showing = 0

  const shell = mountShell(root, {
    id: 'slide',
    name: 'Tile Slide',
    body: `
      <div class="hud-row slide-stats">
        <span>${icon('trophy')} <b data-best></b></span>
        <strong data-score></strong>
        <span>Board <b data-board></b></span>
      </div>
      <div class="slide-wrap">
        <div class="slide-top"><i class="slide-goal" role="img" aria-label="The finished picture"></i>
          <div><b class="slide-stars"></b><span data-moves></span></div></div>
        <div class="fit"><div class="slide-board sized" role="group" aria-label="Sliding tiles"></div></div>
        <p class="hint">${HINT}</p>
      </div>`,
    isOver: () => run.over,
    score: () => run.score,
    previousBest: () => previousBest,
    summary: () => `${run.score.toLocaleString()} points · ${run.stars.reduce((sum, count) => sum + count, 0)} of ${BOARDS.length * 3} stars · Best ${record.toLocaleString()}`,
    overTitle: () => 'Gallery complete!',
    save: persist,
    onPause: settle,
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
    const { size } = run
    shell.main.style.setProperty('--picture', `url("${PICTURE_URLS[run.picture]}")`)
    board.classList.remove('done')
    board.style.setProperty('--size', String(size))
    board.innerHTML = Array.from({ length: size * size }, (_, i) => {
      const x = i % size / (size - 1) * 100
      const y = Math.floor(i / size) / (size - 1) * 100
      const last = i === size * size - 1
      return `<${last ? 'i' : 'button'} class="piece${last ? ' last' : ''}" data-tile="${last ? 0 : i + 1}" style="background-size:${size * 100}% ${size * 100}%;background-position:${x}% ${y}%">${last ? '' : `<span>${i + 1}</span>`}</${last ? 'i' : 'button'}>`
    }).join('')
    pieces = new Map([...board.querySelectorAll<HTMLButtonElement>('.piece')].map(piece => [Number(piece.dataset.tile), piece]))
    paint()
  }

  function paint() {
    run.tiles.forEach((tile, i) => {
      const piece = pieces.get(tile)!
      const row = Math.floor(i / run.size)
      const col = i % run.size
      piece.style.setProperty('--row', String(row))
      piece.style.setProperty('--col', String(col))
      piece.classList.toggle('home', tile === i + 1)
      if (tile) piece.ariaLabel = `Tile ${tile}, row ${row + 1}, column ${col + 1}`
    })
  }

  function persist() {
    record = saveSlide(run).best
    const stars = starsFor(Math.max(1, run.moves), run.par)
    shell.get('[data-score]').textContent = run.score.toLocaleString()
    shell.get('[data-best]').textContent = record.toLocaleString()
    shell.get('[data-board]').textContent = `${Math.min(BOARDS.length, run.stars.length + (solved(run.tiles) ? 0 : 1))} of ${BOARDS.length}`
    shell.get('.slide-stars').textContent = '★'.repeat(stars) + '☆'.repeat(3 - stars)
    const limit = stars === 3 ? run.par * 1.4 : run.par * 2.6
    shell.get('[data-moves]').textContent = `${run.moves} ${run.moves === 1 ? 'move' : 'moves'}${stars > 1 ? ` · ${stars} stars up to ${Math.floor(limit)}` : ''}`
  }

  /** Move on from a finished picture, right away if the player pauses. */
  function settle() {
    if (!showing) return
    window.clearTimeout(showing)
    showing = 0
    if (run.over) return
    run = advance(run)
    shell.get('.hint').textContent = run.size > BOARDS[run.stars.length - 1].size ? 'A bigger board. Take your time.' : HINT
    deal()
    persist()
  }

  function choose(index: number) {
    if (showing || !shell.playing()) return
    const result = slide(run, index)
    if (!result.moved) {
      sfx('deny')
      return
    }
    run = result.run
    paint()
    if (result.solvedNow) {
      const stars = run.stars[run.stars.length - 1]
      board.classList.add('done')
      sfx('fanfare')
      buzz(30)
      for (let i = 0; i < stars; i++) window.setTimeout(() => comboNote(i * 2), 300 + i * 160)
      shell.get('.hint').textContent = `${['', 'Solved!', 'Nicely done!', 'Brilliant!'][stars]} ${'★'.repeat(stars)} +${result.gained}`
      shell.say(`Board solved with ${stars} stars. Score ${run.score}.`)
      if (run.over) window.setTimeout(shell.showMenu, 1500)
      else showing = window.setTimeout(settle, 1700)
    } else sfx('slide')
    persist()
  }

  board.onclick = event => {
    const button = (event.target as HTMLElement).closest<HTMLElement>('button[data-tile]')
    if (button) choose(run.tiles.indexOf(Number(button.dataset.tile)))
  }
  shell.onDestroy(() => window.clearTimeout(showing))
  deal()
  persist()
  shell.start()
  return shell
}
