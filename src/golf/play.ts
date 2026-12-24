import { sfx } from '../game/audio.ts'
import { cardButton } from '../cards/deck.ts'
import { mountShell } from '../shell.ts'
import backUrl from '../cards/back.webp'
import feltUrl from '../cards/felt.webp'
import { draw, play, startRun } from './game.ts'
import { loadGolf, saveGolf } from './storage.ts'
import '../cards/cards.css'
import '../cards/table.css'
import './play.css'

export function mountGolf(root: HTMLElement) {
  const loaded = loadGolf()
  let run = loaded.saved ?? startRun()
  let record = loaded.best
  let previousBest = loaded.best

  const shell = mountShell(root, {
    id: 'golf',
    name: 'Card Golf',
    body: `
      <div class="hud-row table-stats"><span data-left></span><strong data-score></strong><span data-stock></span></div>
      <div class="felt" data-board></div>`,
    isOver: () => run.over,
    score: () => run.score,
    previousBest: () => previousBest,
    overTitle: () => run.won ? 'Course cleared!' : 'No more moves',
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
    shell.get('[data-board]').innerHTML = `
      <div class="golf-table">${run.columns.map((column, i) => `
        <div class="golf-col" data-col="${i}">${column.map(card => cardButton(card)).join('') || '<span class="card slot"></span>'}</div>`).join('')}</div>
      <div class="golf-foot">
        <button class="card ${run.stock.length ? 'back' : 'slot'}" data-stock aria-label="Draw a card"></button>
        ${cardButton(run.waste[run.waste.length - 1]!)}
      </div>`
    const left = run.columns.reduce((sum, column) => sum + column.length, 0)
    shell.get('[data-score]').textContent = run.score.toLocaleString()
    shell.get('[data-left]').textContent = `${left} cards`
    shell.get('[data-stock]').textContent = `${run.stock.length} left`
  }

  shell.get('[data-board]').onclick = event => {
    if (!shell.playing()) return
    const target = event.target as HTMLElement
    if (target.closest('[data-stock]')) {
      if (draw(run)) sfx('flip')
      else sfx('deny')
    } else {
      const column = target.closest<HTMLElement>('[data-col]')
      if (column && play(run, Number(column.dataset.col))) sfx(run.won ? 'fanfare' : 'place')
      else sfx('deny')
    }
    persist()
    paint()
    if (run.over) window.setTimeout(shell.showMenu, 500)
  }

  function persist() {
    record = saveGolf(run)
  }

  paint()
  shell.start()
  return shell
}
