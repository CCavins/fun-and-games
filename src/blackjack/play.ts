import { sfx } from '../game/audio.ts'
import { cardButton } from '../cards/deck.ts'
import { mountShell } from '../shell.ts'
import backUrl from '../cards/back.webp'
import feltUrl from '../cards/felt.webp'
import { deal, double, handValue, hit, stand, startRun } from './game.ts'
import { loadBlackjack, saveBlackjack } from './storage.ts'
import '../cards/cards.css'
import '../cards/table.css'
import './play.css'

const RESULT = { win: 'You win', lose: 'Dealer wins', push: 'Push', blackjack: 'Blackjack!', '': '' }

export function mountBlackjack(root: HTMLElement) {
  const loaded = loadBlackjack()
  let run = loaded.saved ?? startRun()
  let record = loaded.best
  let previousBest = loaded.best

  const shell = mountShell(root, {
    id: 'blackjack',
    name: 'Blackjack',
    body: `
      <div class="table-stats"><span data-bet></span><strong data-score></strong><span data-result></span></div>
      <div class="felt" data-board></div>
      <div class="table-tools">
        <button data-hit>Hit</button>
        <button data-stand>Stand</button>
        <button data-double>Double</button>
        <button data-deal>Deal</button>
      </div>`,
    isOver: () => run.over,
    score: () => run.score,
    previousBest: () => previousBest,
    overTitle: () => 'Out of chips',
    summary: () => `${run.chips} chips · Best ${record.toLocaleString()}`,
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
    const dealer = run.dealer.map(card => cardButton(card)).join('')
    const player = run.player.map(card => cardButton(card)).join('')
    const shown = run.dealer.filter(card => card.up)
    shell.get('[data-board]').innerHTML = `
      <p class="bj-label">Dealer ${run.done ? handValue(run.dealer).total : handValue(shown).total}</p>
      <div class="bj-hand">${dealer}</div>
      <p class="bj-label">You ${handValue(run.player).total}</p>
      <div class="bj-hand">${player}</div>`
    shell.get('[data-score]').textContent = String(run.chips)
    shell.get('[data-bet]').textContent = `Bet ${run.bet}`
    shell.get('[data-result]').textContent = RESULT[run.result]
    shell.get<HTMLButtonElement>('[data-hit]').disabled = run.done
    shell.get<HTMLButtonElement>('[data-stand]').disabled = run.done
    shell.get<HTMLButtonElement>('[data-double]').disabled = run.done || run.player.length !== 2 || run.chips < run.bet
    shell.get<HTMLButtonElement>('[data-deal]').disabled = !run.done || run.over
  }

  function after() {
    if (run.result === 'win' || run.result === 'blackjack') sfx('fanfare')
    else if (run.result === 'lose') sfx('deny')
    persist()
    paint()
    if (run.over) window.setTimeout(shell.showMenu, 600)
  }

  shell.get('[data-hit]').onclick = () => { hit(run); after() }
  shell.get('[data-stand]').onclick = () => { stand(run); after() }
  shell.get('[data-double]').onclick = () => { if (double(run)) after() }
  shell.get('[data-deal]').onclick = () => { deal(run); sfx('flip'); persist(); paint() }

  function persist() {
    record = saveBlackjack(run)
  }

  paint()
  shell.start()
  return shell
}
