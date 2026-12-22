import { icon } from '../icons.ts'
import { buzz, comboNote, sfx } from '../game/audio.ts'
import { mountShell } from '../shell.ts'
import { applyMove, fruitName, highest, startBoard, type Board, type Dir } from './game.ts'
import { fruitArt, fruitTones } from './fruits.ts'
import { loadMerge, saveMerge } from './storage.ts'
import './play.css'

const HINT = 'Swipe to slide the fruit. Matching fruit merge.'
const KEYS: Record<string, Dir> = {
  ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down',
  a: 'left', d: 'right', w: 'up', s: 'down',
}

export function mountMerge(root: HTMLElement) {
  const loaded = loadMerge()
  let board = loaded.saved ?? startBoard()
  let record = loaded.best
  let previousBest = loaded.best
  let previous: Board | null = null
  let settling = 0

  const shell = mountShell(root, {
    id: 'merge',
    name: 'Berry Merge',
    body: `
      <div class="merge-stats">
        <span>${icon('trophy')} <b data-best></b></span>
        <strong data-score></strong>
        <span data-fruit></span>
      </div>
      <div class="orchard">
        <div class="fruit-board" tabindex="0" role="application" aria-label="Fruit board. Swipe or use arrow keys to slide.">
          <div class="slots" aria-hidden="true">${'<i></i>'.repeat(16)}</div>
        </div>
        <p class="hint">${HINT}</p>
        <button class="undo" data-undo type="button" disabled>Undo last slide</button>
      </div>`,
    isOver: () => board.over,
    score: () => board.score,
    previousBest: () => previousBest,
    summary: () => `${board.score.toLocaleString()} points · ${fruitName(highest(board))} · Best ${record.toLocaleString()}`,
    overTitle: () => 'Board full',
    onPause: settle,
    onResume: () => stage.focus({ preventScroll: true }),
    save: () => { record = saveMerge(board).best },
    restart() {
      previousBest = record
      previous = null
      board = startBoard()
      record = saveMerge(board).best
      shell.get('.hint').textContent = HINT
      paint()
    },
    onKey(event) {
      const dir = KEYS[event.key]
      if (!dir) return
      event.preventDefault()
      if (!event.repeat) tryMove(dir)
    },
  })
  const stage = shell.get('.fruit-board')

  function paint(pops: number[] = [], fresh = -1) {
    shell.get('[data-score]').textContent = board.score.toLocaleString()
    shell.get('[data-best]').textContent = record.toLocaleString()
    shell.get('[data-fruit]').textContent = fruitName(highest(board))
    shell.get('[data-undo]').toggleAttribute('disabled', !previous || board.over)
    stage.querySelectorAll('.tile').forEach(tile => tile.remove())
    stage.insertAdjacentHTML('beforeend', board.cells.map((tile, i) => {
      if (!tile) return ''
      const kind = pops.includes(i) ? ' pop' : i === fresh ? ' fresh-fruit' : ''
      return `<div class="tile${kind}" data-cell="${i}" style="--col:${i % 4};--row:${Math.floor(i / 4)};background:${fruitTones[tile.value] ?? '#fff1a6'}">${fruitArt(tile.value)}<span>${tile.value}</span></div>`
    }).join(''))
  }

  let landing: (() => void) | null = null
  function settle() {
    window.clearTimeout(settling)
    settling = 0
    landing?.()
    landing = null
  }

  function tryMove(dir: Dir) {
    // A quick second swipe finishes the first slide instead of being dropped.
    settle()
    if (!shell.playing()) return
    const before = board
    const result = applyMove(board, dir)
    if (!result.moved) {
      sfx('deny')
      return
    }
    previous = before
    board = result.board
    record = saveMerge(board).best
    if (result.gained) {
      comboNote(Math.log2(Math.max(...result.pops.map(at => board.cells[at]?.value ?? 2))) - 2)
      buzz(12)
      shell.say(`Merged for ${result.gained}. Score ${board.score}. ${fruitName(highest(board))}.`)
    } else sfx('slide')
    const crowned = board.crowned && !before.crowned
    if (crowned) sfx('fanfare')
    shell.get('.hint').textContent = crowned ? 'Starfruit! Keep merging for a higher score.' : HINT

    const known = new Set([...before.cells, ...result.pops.map(at => board.cells[at])].map(tile => tile?.id))
    const fresh = board.cells.findIndex(tile => tile && !known.has(tile.id))
    landing = () => {
      paint(result.pops, fresh)
      if (result.gained) {
        const floater = document.createElement('div')
        floater.className = 'merge-float'
        floater.textContent = `+${result.gained}`
        stage.append(floater)
        window.setTimeout(() => floater.remove(), 650)
      }
    }
    if (shell.reduce) settle()
    else {
      for (const shift of result.shifts) {
        const tile = stage.querySelector<HTMLElement>(`.tile[data-cell="${shift.from}"]`)
        tile?.style.setProperty('--col', String(shift.to % 4))
        tile?.style.setProperty('--row', String(Math.floor(shift.to / 4)))
      }
      settling = window.setTimeout(settle, 110)
    }
    if (board.over) window.setTimeout(shell.showMenu, 500)
  }

  let from: { x: number; y: number } | null = null
  stage.onpointerdown = event => {
    if (!event.isPrimary || event.button !== 0) return
    from = { x: event.clientX, y: event.clientY }
    stage.setPointerCapture(event.pointerId)
  }
  stage.onpointermove = event => {
    if (!from) return
    const dx = event.clientX - from.x
    const dy = event.clientY - from.y
    if (Math.hypot(dx, dy) < 26) return
    // One slide per swipe: wait for the finger to lift before the next.
    from = null
    tryMove(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up'))
  }
  stage.onpointerup = stage.onpointercancel = () => { from = null }
  shell.get('[data-undo]').onclick = () => {
    settle()
    if (!previous || !shell.playing()) return
    board = previous
    previous = null
    sfx('slide')
    record = saveMerge(board).best
    paint()
    shell.get('.hint').textContent = 'Undid the last slide.'
  }
  shell.onDestroy(() => window.clearTimeout(settling))
  paint()
  record = saveMerge(board).best
  shell.start()
  return shell
}
