import { icon } from '../icons.ts'
import { buzz, comboNote, sfx } from '../game/audio.ts'
import { mountShell } from '../shell.ts'
import { faceArt } from './faces.ts'
import { advance, cleared, flip, hide, remaining, startRun, type Run } from './game.ts'
import { loadMatch, saveMatch } from './storage.ts'
import './play.css'

export function mountMatch(root: HTMLElement) {
  const loaded = loadMatch()
  let run = loaded.saved ? cleared(loaded.saved) ? advance(loaded.saved) : loaded.saved : startRun()
  let record = loaded.best
  let previousBest = loaded.best
  let wait = 0
  let cards: HTMLButtonElement[] = []

  const shell = mountShell(root, {
    id: 'match',
    name: 'Lantern Match',
    body: `
      <div class="match-stats">
        <span>${icon('trophy')} <b data-best></b></span>
        <strong data-score></strong>
        <span>Moves <b data-moves></b></span>
      </div>
      <div class="lanterns">
        <div class="match-board" role="group" aria-label="Lantern cards"></div>
        <p class="hint"></p>
      </div>`,
    isOver: () => run.over,
    score: () => run.score,
    previousBest: () => previousBest,
    summary: () => `${run.score.toLocaleString()} points · Round ${run.round} · Best ${record.toLocaleString()}`,
    overTitle: () => 'Out of moves',
    onPause: settle,
    save: persist,
    restart() {
      previousBest = record
      run = startRun()
      deal()
      persist()
    },
    onKey(event) {
      const move = ({ ArrowLeft: -1, ArrowRight: 1, ArrowUp: -run.cols, ArrowDown: run.cols } as Record<string, number>)[event.key]
      if (!move) return
      event.preventDefault()
      const at = cards.indexOf(document.activeElement as HTMLButtonElement)
      const sameRow = Math.floor((at + move) / run.cols) === Math.floor(at / run.cols)
      if (at < 0) cards[0].focus()
      else if (Math.abs(move) > 1 || sameRow) cards[at + move]?.focus()
    },
  })
  const board = shell.get('.match-board')

  /** Build the cards once per round so flips animate and focus stays put. */
  function deal() {
    board.style.setProperty('--cols', String(run.cols))
    board.style.setProperty('--rows', String(run.rows))
    board.innerHTML = run.cards.map((card, i) => `<button class="lantern" data-card="${i}">
      <span class="turn"><span class="back"></span><span class="front">${faceArt(card.face)}</span></span></button>`).join('')
    cards = [...board.querySelectorAll<HTMLButtonElement>('.lantern')]
    if (!shell.reduce) {
      cards.forEach((card, i) => card.animate([{ scale: 0, opacity: 0 }, { scale: 1, opacity: 1 }],
        { duration: 220, delay: i * 18, fill: 'backwards', easing: 'ease-out' }))
    }
    paint()
  }

  function paint() {
    shell.get('[data-score]').textContent = run.score.toLocaleString()
    shell.get('[data-best]').textContent = record.toLocaleString()
    shell.get('[data-moves]').textContent = `${remaining(run)} left`
    const found = run.cards.filter(card => card.matched).length / 2
    shell.get('.hint').textContent = `Round ${run.round}. ${found} of ${run.cards.length / 2} pairs found.`
    run.cards.forEach((card, i) => {
      const open = card.matched || run.open.includes(i)
      cards[i].classList.toggle('open', open)
      cards[i].classList.toggle('matched', card.matched)
      cards[i].ariaLabel = `${open ? `Lantern picture ${card.face + 1}` : 'Face-down lantern'}${card.matched ? ', matched' : ''}, row ${Math.floor(i / run.cols) + 1}, column ${(i % run.cols) + 1}`
    })
  }

  function persist() {
    record = saveMatch(run).best
    paint()
  }

  function next(state: Run) {
    run = advance(state)
    deal()
  }

  function settle() {
    if (!wait) return
    window.clearTimeout(wait)
    wait = 0
    if (cleared(run)) next(run)
    else run = hide(run)
  }

  function choose(index: number) {
    if (wait || !shell.playing()) return
    const before = run
    const result = flip(run, index)
    if (result.event === 'ignore') return
    run = result.run
    if (result.event === 'flip') sfx('flip')
    else if (result.event === 'miss') sfx('deny')
    else {
      comboNote(run.combo - 1)
      buzz(15)
      for (const i of [...before.open, index]) {
        if (!shell.reduce) cards[i].animate([{ scale: 1 }, { scale: 1.14 }, { scale: 1 }], { duration: 320, delay: 160 })
      }
    }
    persist()
    shell.say(result.event === 'match' ? `Matched. Score ${run.score}.`
      : result.event === 'clear' ? `Round ${run.round} cleared.`
      : result.event === 'miss' ? `No match. ${remaining(run)} moves left.` : '')
    if (result.event === 'clear') window.setTimeout(() => sfx('fanfare'), 200)
    if (result.event === 'miss' || result.event === 'clear') {
      wait = window.setTimeout(() => {
        settle()
        persist()
        if (run.over) shell.showMenu()
      }, result.event === 'clear' ? 900 : 750)
    }
  }

  board.onclick = event => {
    const button = (event.target as HTMLElement).closest<HTMLButtonElement>('[data-card]')
    if (button) choose(Number(button.dataset.card))
  }
  shell.onDestroy(() => window.clearTimeout(wait))
  deal()
  shell.start()
  return shell
}
