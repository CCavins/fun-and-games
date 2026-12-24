import { sfx } from '../game/audio.ts'
import { cardButton } from '../cards/deck.ts'
import { glide, shower } from '../cards/motion.ts'
import { mountShell } from '../shell.ts'
import backUrl from '../cards/back.webp'
import feltUrl from '../cards/felt.webp'
import { draw, nextRound, play, playable, PLACES, ROUNDS, startRun, useWild, WILD_STREAK, type Run } from './game.ts'
import { loadPeaks, savePeaks } from './storage.ts'
import '../cards/cards.css'
import '../cards/table.css'
import './play.css'

export function mountPeaks(root: HTMLElement) {
  const loaded = loadPeaks()
  let run = loaded.saved ?? startRun()
  let record = loaded.best
  let previousBest = loaded.best
  const history: Run[] = []

  const shell = mountShell(root, {
    id: 'peaks',
    name: 'TriPeaks',
    body: `
      <div class="hud-row table-stats"><span data-round></span><strong data-score></strong><span data-left></span></div>
      <div class="felt" data-board></div>
      <div class="table-tools">
        <button data-undo>Undo</button>
        <button data-hint>Hint</button>
      </div>`,
    isOver: () => run.over,
    score: () => run.score,
    previousBest: () => previousBest,
    overTitle: () => run.won ? 'All peaks cleared!' : 'Game complete',
    summary: () => `${run.score.toLocaleString()} points · ${run.cleared} of ${ROUNDS} rounds cleared · Best ${record.toLocaleString()}`,
    save: persist,
    restart() {
      previousBest = record
      run = startRun()
      history.length = 0
      persist()
      board.innerHTML = ''
      repaint()
    },
  })
  shell.main.classList.add('table-game')
  shell.main.style.setProperty('--felt', `url(${feltUrl})`)
  shell.main.style.setProperty('--card-back', `url(${backUrl})`)
  const board = shell.get('[data-board]')

  function repaint() {
    glide(board, paint, { reduce: shell.reduce, from: '[data-stock]', stagger: board.childElementCount ? 0 : 14 })
  }

  function paint() {
    const ready = new Set(playable(run))
    const filled = run.streak ? (run.streak - 1) % WILD_STREAK + 1 : 0
    board.innerHTML = `
      <div class="peak-board">${run.tableau.map((card, index) => {
        if (!card) return ''
        const [x, row] = PLACES[index]!
        return cardButton(card, ready.has(index) && !run.done ? 'free' : '').replace('<button ', `<button style="--x:${x};--row:${row}" `)
      }).join('')}</div>
      <div class="streak-bar" role="img" aria-label="Streak ${run.streak}. ${WILD_STREAK} in a row earns a wild card.">
        ${Array.from({ length: WILD_STREAK }, (_, i) => `<i class="${i < filled ? 'lit' : ''}"></i>`).join('')}
        <span>${run.streak > 1 ? `${run.streak} in a row` : `${WILD_STREAK} in a row earns a wild`}</span>
      </div>
      <div class="peak-foot">
        <button class="card ${run.stock.length ? 'back' : 'slot'}" data-stock aria-label="Draw a card, ${run.stock.length} left">${run.stock.length ? `<span class="count">${run.stock.length}</span>` : ''}</button>
        ${cardButton(run.waste[run.waste.length - 1]!)}
        <button class="card wild ${run.wilds ? '' : 'spent'}" data-wild aria-label="Play a wild card, ${run.wilds} held"><b>★</b><span class="wild-face">WILD</span><span class="count">${run.wilds}</span></button>
      </div>
      ${run.done && !run.over ? `<div class="round-end">
        <h3>${run.done === 'cleared' ? 'Peaks cleared!' : 'Out of moves'}</h3>
        <p>Round ${run.round} of ${ROUNDS} · ${run.score.toLocaleString()} points</p>
        <button data-next>Next round</button>
      </div>` : ''}`
    shell.get('[data-score]').textContent = run.score.toLocaleString()
    shell.get('[data-round]').textContent = `Round ${run.round}/${ROUNDS}`
    shell.get('[data-left]').textContent = `${run.tableau.filter(Boolean).length} to go`
  }

  function act(change: () => boolean, sound: 'place' | 'flip' | 'upgrade') {
    const before = structuredClone(run)
    if (!change()) return sfx('deny')
    history.push(before)
    const wild = run.wilds > before.wilds
    sfx(run.done === 'cleared' ? 'fanfare' : wild ? 'upgrade' : sound)
    // A finished round cannot be taken back once it has been scored.
    if (run.done === 'cleared') history.length = 0
    persist()
    repaint()
    if (run.done === 'cleared') shower(shell.main, before.waste.slice(-8).filter(card => card.rank).map(card => cardButton(card)), shell.reduce)
    if (run.over) window.setTimeout(shell.showMenu, run.won && !shell.reduce ? 2200 : 700)
  }

  board.onclick = event => {
    if (!shell.playing()) return
    const target = event.target as HTMLElement
    if (target.closest('[data-next]')) {
      history.length = 0
      nextRound(run)
      sfx('flip')
      persist()
      board.innerHTML = ''
      return repaint()
    }
    if (target.closest('[data-stock]')) return act(() => draw(run), 'flip')
    if (target.closest('[data-wild]')) return act(() => useWild(run), 'upgrade')
    const button = target.closest<HTMLElement>('.peak-board [data-card]')
    if (!button) return
    const index = run.tableau.findIndex(card => card?.id === Number(button.dataset.card))
    act(() => play(run, index), 'place')
  }

  shell.get('[data-undo]').onclick = () => {
    if (!shell.playing()) return
    const last = history.pop()
    if (!last) return sfx('deny')
    run = last
    sfx('flip')
    persist()
    repaint()
  }

  shell.get('[data-hint]').onclick = () => {
    if (!shell.playing() || run.done) return
    paint()
    const index = playable(run)[0]
    const id = index === undefined ? undefined : run.tableau[index]!.id
    const target = id !== undefined ? board.querySelector(`.peak-board [data-card="${id}"]`)
      : board.querySelector(run.stock.length ? '[data-stock]' : '[data-wild]')
    target?.classList.add('hinted')
    sfx('flip')
  }

  function persist() {
    record = savePeaks(run)
  }

  repaint()
  shell.start()
  return shell
}
