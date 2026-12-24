import { sfx } from '../game/audio.ts'
import { cardButton } from '../cards/deck.ts'
import { mountShell } from '../shell.ts'
import backUrl from '../cards/back.webp'
import feltUrl from '../cards/felt.webp'
import { draw, free, play, startRun, stuck } from './game.ts'
import { loadPeaks, savePeaks } from './storage.ts'
import '../cards/cards.css'
import '../cards/table.css'
import './play.css'

const ROWS = [[0, 3], [3, 9], [9, 18], [18, 28]]

export function mountPeaks(root: HTMLElement) {
  const loaded = loadPeaks()
  let run = loaded.saved ?? startRun()
  let record = loaded.best
  let previousBest = loaded.best

  const shell = mountShell(root, {
    id: 'peaks',
    name: 'TriPeaks',
    body: `
      <div class="hud-row table-stats"><span data-streak></span><strong data-score></strong><span data-left></span></div>
      <div class="felt" data-board></div>`,
    isOver: () => run.over,
    score: () => run.score,
    previousBest: () => previousBest,
    overTitle: () => run.won ? 'Peaks cleared!' : 'No more moves',
    summary: () => `${run.score.toLocaleString()} points · Best ${record.toLocaleString()}`,
    save: persist,
    restart() {
      previousBest = record
      run = startRun()
      persist()
      paint()
    },
  })
  shell.main.classList.add('table-game')
  shell.main.style.setProperty('--felt', `url(${feltUrl})`)
  shell.main.style.setProperty('--card-back', `url(${backUrl})`)

  function paint() {
    const board = shell.get('[data-board]')
    board.innerHTML = `
      <div class="peak-board">${ROWS.map(([from, to]) => `
        <div class="peak-row">${run.tableau.slice(from, to).map((card, offset) => {
          const index = from! + offset
          if (!card) return '<span class="peak-gap"></span>'
          return cardButton(card, free(run, index) ? 'free' : '')
        }).join('')}</div>`).join('')}</div>
      <div class="peak-foot">
        <button class="card ${run.stock.length ? 'back' : 'slot'}" data-stock aria-label="Draw a card"></button>
        ${cardButton(run.waste[run.waste.length - 1]!)}
      </div>`
    shell.get('[data-score]').textContent = run.score.toLocaleString()
    shell.get('[data-streak]').textContent = run.streak ? `Streak ${run.streak}` : 'Streak 0'
    shell.get('[data-left]').textContent = `${run.stock.length} left`
  }

  function finish() {
    if (stuck(run) && !run.stock.length && !run.won) run.over = true
    persist()
    paint()
    if (run.over) window.setTimeout(shell.showMenu, 500)
  }

  shell.get('[data-board]').onclick = event => {
    if (!shell.playing()) return
    const target = event.target as HTMLElement
    if (target.closest('[data-stock]')) {
      if (draw(run)) sfx('flip')
      else sfx('deny')
      finish()
      return
    }
    const button = target.closest<HTMLElement>('[data-card]')
    if (!button) return
    const index = run.tableau.findIndex(card => card?.id === Number(button.dataset.card))
    if (index >= 0 && play(run, index)) sfx(run.won ? 'fanfare' : 'place')
    else sfx('deny')
    finish()
  }

  function persist() {
    record = savePeaks(run)
  }

  paint()
  shell.start()
  return shell
}
