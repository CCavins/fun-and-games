import { icon } from '../icons.ts'
import { buzz, comboNote, sfx } from '../game/audio.ts'
import { mountShell } from '../shell.ts'
import { applyMove, canMove, fruitName, highest, orderAt, removeFruit, startBoard, swapFruit, type Board, type Dir, type Power } from './game.ts'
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
  let armed: Power | null = null
  let picked = -1
  let cursor = -1

  const shell = mountShell(root, {
    id: 'merge',
    name: 'Berry Merge',
    body: `
      <div class="hud-row merge-stats">
        <span>${icon('trophy')} <b data-best></b></span>
        <strong data-score></strong>
        <span data-fruit></span>
      </div>
      <div class="orchard">
        <div class="order"></div>
        <div class="fit">
        <div class="fruit-board sized" tabindex="0" role="application" aria-label="Fruit board. Swipe or use arrow keys to slide.">
          <div class="slots" aria-hidden="true">${'<i></i>'.repeat(16)}</div>
        </div>
        </div>
        <p class="hint">${HINT}</p>
        <div class="powers">
          <button data-power="remove" type="button"></button>
          <button data-power="swap" type="button"></button>
          <button class="undo" data-undo type="button" disabled>Undo</button>
        </div>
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
      disarm()
      board = startBoard()
      record = saveMerge(board).best
      shell.get('.hint').textContent = HINT
      paint()
    },
    onKey(event) {
      const dir = KEYS[event.key]
      if (armed && (dir || event.key === 'Enter' || event.key === ' ' || event.key === 'Escape')) {
        event.preventDefault()
        if (event.key === 'Escape') disarm()
        else if (!dir) usePower(cursor)
        else {
          const at = Math.max(0, cursor)
          const col = Math.max(0, Math.min(3, at % 4 + (dir === 'left' ? -1 : dir === 'right' ? 1 : 0)))
          const row = Math.max(0, Math.min(3, Math.floor(at / 4) + (dir === 'up' ? -1 : dir === 'down' ? 1 : 0)))
          cursor = row * 4 + col
        }
        paint()
        return
      }
      if (!dir) return
      event.preventDefault()
      if (!event.repeat) tryMove(dir)
    },
  })
  const stage = shell.get('.fruit-board')

  function disarm() {
    armed = null
    picked = cursor = -1
  }

  /** Remove takes one tap. Swap takes two. */
  function usePower(at: number) {
    if (!armed || !board.cells[at]) return
    if (armed === 'swap' && picked < 0) {
      picked = at
      shell.get('.hint').textContent = 'Now choose the fruit to swap it with.'
      paint()
      return
    }
    const next = armed === 'remove' ? removeFruit(board, at) : swapFruit(board, picked, at)
    if (next === board) {
      sfx('deny')
      picked = -1
      shell.get('.hint').textContent = armed === 'swap' ? 'Choose two different fruits.' : 'That fruit has to stay.'
      paint()
      return
    }
    previous = board
    board = next
    const changed = armed === 'swap' ? [picked, at] : []
    sfx('power')
    buzz(15)
    disarm()
    record = saveMerge(board).best
    shell.get('.hint').textContent = HINT
    paint(changed)
    if (board.over) window.setTimeout(shell.showMenu, 500)
  }

  function paint(pops: number[] = [], fresh = -1) {
    shell.get('[data-score]').textContent = board.score.toLocaleString()
    shell.get('[data-best]').textContent = record.toLocaleString()
    shell.get('[data-fruit]').textContent = fruitName(highest(board))
    shell.get('[data-undo]').toggleAttribute('disabled', !previous || board.over)
    const order = orderAt(board.order)
    shell.get('.order').innerHTML = `<span class="want" style="background:${fruitTones[order.value] ?? '#fff1a6'}">${fruitArt(order.value)}</span>
      <span>Order: ${order.count > 1 ? `${board.made} of ${order.count}` : 'make a'} <b>${fruitName(order.value)}</b></span><span class="pay">+1 ${order.reward === 'swap' ? 'Swap' : 'Remove'}</span>`
    for (const power of ['remove', 'swap'] as const) {
      const button = shell.get<HTMLButtonElement>(`[data-power="${power}"]`)
      button.innerHTML = `${power === 'swap' ? 'Swap' : 'Remove'} <b>${board[power]}</b>`
      button.disabled = !board[power] || board.over
      button.ariaPressed = String(armed === power)
    }
    stage.classList.toggle('choosing', Boolean(armed))
    stage.querySelectorAll('.tile').forEach(tile => tile.remove())
    stage.insertAdjacentHTML('beforeend', board.cells.map((tile, i) => {
      if (!tile) return ''
      const kind = pops.includes(i) ? ' pop' : i === fresh ? ' fresh-fruit' : i === picked || (armed && i === cursor) ? ' picked' : ''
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
    if (armed) {
      disarm()
      shell.get('.hint').textContent = HINT
    }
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
    if (result.earned) sfx('coin')
    shell.get('.hint').textContent = crowned ? 'Starfruit! Keep merging for a higher score.'
      : result.earned ? `Order filled! You earned a ${result.earned === 'swap' ? 'Swap' : 'Remove'}.`
      : !canMove(board) && !board.over ? 'The board is full. Use a power to keep going.' : HINT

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
  stage.onpointerup = event => {
    // Still held means it was a tap, which only matters while a power is ready.
    if (from && armed && shell.playing()) {
      const box = stage.getBoundingClientRect()
      const cell = (value: number, size: number) => Math.max(0, Math.min(3, Math.floor(value / size * 4)))
      usePower(cell(event.clientY - box.top, box.height) * 4 + cell(event.clientX - box.left, box.width))
    }
    from = null
  }
  stage.onpointercancel = () => { from = null }
  for (const button of shell.main.querySelectorAll<HTMLButtonElement>('[data-power]')) {
    button.onclick = () => {
      settle()
      if (!shell.playing()) return
      const power = button.dataset.power as Power
      const off = armed === power
      disarm()
      if (!off) {
        armed = power
        cursor = board.cells.findIndex(Boolean)
        stage.focus({ preventScroll: true })
      }
      sfx('flip')
      shell.get('.hint').textContent = off ? HINT : power === 'remove' ? 'Tap a fruit to remove it.' : 'Tap two fruits to swap them.'
      paint()
    }
  }
  shell.get('[data-undo]').onclick = () => {
    settle()
    if (!previous || !shell.playing()) return
    disarm()
    board = previous
    previous = null
    sfx('slide')
    record = saveMerge(board).best
    paint()
    shell.get('.hint').textContent = 'Undid the last move.'
  }
  shell.onDestroy(() => window.clearTimeout(settling))
  paint()
  record = saveMerge(board).best
  shell.start()
  return shell
}
