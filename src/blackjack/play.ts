import { sfx } from '../game/audio.ts'
import { cardButton } from '../cards/deck.ts'
import { mountShell } from '../shell.ts'
import backUrl from '../cards/back.webp'
import feltUrl from '../cards/felt.webp'
import {
  canDouble, canSplit, canSurrender, deal, double, doubleCost, handValue, hit, insuranceCost, insure, MIN_BET, setBet, split, stand,
  startRun, surrender, type Hand, type Result,
} from './game.ts'
import { loadBlackjack, saveBlackjack } from './storage.ts'
import '../cards/cards.css'
import '../cards/table.css'
import './play.css'

const CHIPS = [5, 10, 25, 100]
const RESULT: Record<Result, string> = {
  '': '', blackjack: 'Blackjack', win: 'Win', push: 'Push', lose: 'Lose', bust: 'Bust', surrender: 'Surrender',
}

export function mountBlackjack(root: HTMLElement) {
  const loaded = loadBlackjack()
  let run = loaded.saved ?? startRun()
  let record = loaded.best
  let previousBest = loaded.best
  const seen = new Set<string>()

  const shell = mountShell(root, {
    id: 'blackjack',
    name: 'Blackjack',
    body: `
      <div class="felt bj-felt" data-board>
        <section class="bj-side bj-dealer">
          <p class="bj-label" data-dealer-label></p>
          <div class="bj-hand" data-dealer></div>
        </section>
        <p class="bj-banner" data-banner></p>
        <section class="bj-side bj-you">
          <div class="bj-hands" data-hands></div>
        </section>
      </div>
      <div class="bj-bar">
        <div class="bj-bank" aria-live="polite">
          <small>Chips</small>
          <strong data-score></strong>
          <span data-bet></span>
        </div>
        <div class="table-tools bj-tools" data-tools></div>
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
      seen.clear()
      persist()
      paint()
    },
    onKey(event) {
      const key = event.key.toLowerCase()
      const press = (selector: string) => {
        const button = shell.main.querySelector<HTMLButtonElement>(selector)
        if (!button || button.disabled) return
        event.preventDefault()
        button.click()
      }
      if (key === 'h') press('[data-act="hit"]')
      else if (key === 's') press('[data-act="stand"]')
      else if (key === 'd') press('[data-act="double"]')
      else if (key === 'p') press('[data-act="split"]')
      else if (key === 'r') press('[data-act="surrender"]')
      else if (key === 'y') press('[data-act="insure"]')
      else if (key === 'n') press('[data-act="decline"]')
      else if (key === 'enter' || key === ' ') press('[data-act="deal"]')
    },
  })
  shell.main.classList.add('table-game')
  shell.main.style.setProperty('--felt', `url(${feltUrl})`)
  shell.main.style.setProperty('--card-back', `url(${backUrl})`)

  function cards(list: Hand['cards'], zone: string): string {
    return list.map((card, i) => {
      const key = `${zone}-${i}-${card.id}-${card.up}`
      const fresh = !seen.has(key)
      seen.add(key)
      return cardButton(card, fresh && !shell.reduce ? 'deal-in' : '')
    }).join('')
  }

  function total(list: Hand['cards']): string {
    const { total, soft } = handValue(list)
    return soft && total < 21 && list.length > 1 ? `${total - 10}/${total}` : String(total)
  }

  function paint() {
    const playing = run.phase === 'play'
    const shown = run.dealer.filter(card => card.up)
    shell.get('[data-dealer-label]').innerHTML = run.dealer.length ? `Dealer <b>${total(shown)}</b>` : 'Dealer'
    shell.get('[data-dealer]').innerHTML = cards(run.dealer, 'd')

    const hands = shell.get('[data-hands]')
    hands.dataset.count = String(run.hands.length)
    hands.innerHTML = run.hands.map((hand, h) => `
      <div class="bj-seat ${playing && h === run.active ? 'active' : ''} ${hand.result}">
        <div class="bj-hand">${cards(hand.cards, `p${h}`)}</div>
        <p class="bj-label">
          <b>${total(hand.cards)}</b>
          <span class="bj-stake ${hand.doubled ? 'doubled' : ''}" ${hand.doubled ? 'title="Doubled"' : ''}>${hand.bet}</span>
          ${hand.result ? `<span class="bj-tag">${RESULT[hand.result]}</span>` : ''}
        </p>
      </div>`).join('') || `<div class="bj-wager"><span class="bj-stake">${run.bet}</span>Tap chips to bet, then Deal</div>`

    shell.get('[data-banner]').innerHTML = banner()
    shell.get('[data-score]').textContent = String(run.chips)
    shell.get('[data-bet]').textContent = `Bet ${run.phase === 'bet' ? run.bet : run.hands.reduce((sum, hand) => sum + hand.bet, 0)}`
    paintTools()
  }

  function banner(): string {
    if (run.phase === 'insurance') return `Dealer shows an ace. Insurance costs <b>${insuranceCost(run)}</b> and pays 2 to 1.`
    if (run.phase === 'play') return run.hands.length > 1 ? `Playing hand ${run.active + 1} of ${run.hands.length}` : ''
    if (!run.hands.length) return 'Blackjack pays 3 to 2 · Dealer stands on 17 · Insurance pays 2 to 1'
    if (run.net > 0) return `<span class="up">You win ${run.net}</span>`
    if (run.net < 0) return `<span class="down">You lose ${-run.net}</span>`
    return 'Push'
  }

  function paintTools() {
    const tools = shell.get('[data-tools]')
    tools.dataset.phase = run.phase
    if (run.phase === 'bet') {
      tools.innerHTML = `
        <div class="bj-chips">${CHIPS.map(chip => `<button class="bj-chip c${chip}" data-chip="${chip}" ${run.bet >= run.chips ? 'disabled' : ''} aria-label="Add ${chip}">${chip}</button>`).join('')}</div>
        <div class="bj-row">
          <button data-act="clear" ${run.bet ? '' : 'disabled'}>Clear</button>
          <button class="on" data-act="deal" ${run.bet >= MIN_BET && run.bet <= run.chips && !run.over ? '' : 'disabled'}>Deal ${run.bet}</button>
        </div>`
    } else if (run.phase === 'insurance') {
      tools.innerHTML = `
        <div class="bj-row">
          <button data-act="insure" ${insuranceCost(run) >= 1 && insuranceCost(run) <= run.chips ? '' : 'disabled'}>Insurance</button>
          <button class="on" data-act="decline">No thanks</button>
        </div>`
    } else {
      tools.innerHTML = `
        <div class="bj-acts">
          <button data-act="hit">Hit</button>
          <button data-act="stand">Stand</button>
          <button data-act="double" ${canDouble(run) ? '' : 'disabled'}>Double${canDouble(run) ? `<small>+${doubleCost(run)}</small>` : ''}</button>
          <button data-act="split" ${canSplit(run) ? '' : 'disabled'}>Split</button>
          <button data-act="surrender" ${canSurrender(run) ? '' : 'disabled'}>Surrender</button>
        </div>`
    }
  }

  function after() {
    if (run.phase === 'bet') {
      if (run.net > 0) sfx('fanfare')
      else if (run.net < 0) sfx('deny')
      else sfx('place')
    } else sfx('flip')
    persist()
    paint()
    if (run.over) window.setTimeout(shell.showMenu, 900)
  }

  shell.get('[data-tools]').onclick = event => {
    if (!shell.playing()) return
    const target = (event.target as HTMLElement).closest<HTMLButtonElement>('button')
    if (!target || target.disabled) return
    if (target.dataset.chip) {
      setBet(run, Number(target.dataset.chip))
      sfx('place')
      paint()
      return
    }
    const act = target.dataset.act
    if (act === 'clear') {
      setBet(run, 0)
      paint()
      return
    }
    let ok = false
    if (act === 'deal') {
      seen.clear()
      ok = deal(run)
    } else if (act === 'insure') ok = insure(run, true)
    else if (act === 'decline') ok = insure(run, false)
    else if (act === 'hit') ok = hit(run)
    else if (act === 'stand') ok = stand(run)
    else if (act === 'double') ok = double(run)
    else if (act === 'split') ok = split(run)
    else if (act === 'surrender') ok = surrender(run)
    if (ok) after()
    else sfx('deny')
  }

  function persist() {
    record = saveBlackjack(run)
  }

  paint()
  shell.start()
  return shell
}
