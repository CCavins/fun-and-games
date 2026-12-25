import { sfx } from '../game/audio.ts'
import { cardButton } from '../cards/deck.ts'
import { glide } from '../cards/motion.ts'
import { mountShell } from '../shell.ts'
import backUrl from '../cards/back.webp'
import feltUrl from '../cards/felt.webp'
import {
  advise, canDouble, canSplit, canSurrender, deal, double, doubleCost, handValue, hit, insuranceCost, insure, MIN_BET, rebet, setBet,
  split, stand, startRun, surrender, type Hand, type Result,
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
  /** How many dealer cards are showing while the dealer plays out the round. Null once it is settled. */
  let staged: number | null = null
  let tip = ''
  let timers: number[] = []

  const shell = mountShell(root, {
    id: 'blackjack',
    name: 'Blackjack',
    body: `
      <div class="felt bj-felt" data-board>
        <span class="bj-shoe card back" aria-hidden="true"></span>
        <section class="bj-side bj-dealer">
          <p class="bj-label" data-dealer-label></p>
          <div class="bj-hand" data-dealer></div>
        </section>
        <p class="bj-banner" data-banner></p>
        <div class="bj-pop" data-pop aria-hidden="true" hidden></div>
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
      settle()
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

  const board = shell.get('[data-board]')

  /** Stop any dealer play still being shown. */
  function settle() {
    timers.forEach(window.clearTimeout)
    timers = []
    staged = null
    tip = ''
    // Its own timer was just cancelled, so the last result has to go now.
    hidePop()
  }

  // Cards arrive from the shoe in the order a dealer would hand them out.
  function cards(list: Hand['cards'], turn: (index: number) => number): string {
    return list.map((card, i) => cardButton(card).replace('<button ', `<button tabindex="-1" data-order="${turn(i)}" `)).join('')
  }

  function repaint() {
    glide(board, paint, { reduce: shell.reduce, from: '.bj-shoe', stagger: 130 })
  }

  function total(list: Hand['cards']): string {
    const { total, soft } = handValue(list)
    return soft && total < 21 && list.length > 1 ? `${total - 10}/${total}` : String(total)
  }

  function paint() {
    const playing = run.phase === 'play'
    const dealer = staged === null ? run.dealer
      : run.dealer.slice(0, Math.max(2, staged)).map((card, i) => i === 1 && staged! < 2 ? { ...card, up: false } : card)
    const shown = dealer.filter(card => card.up)
    shell.get('[data-dealer-label]').innerHTML = run.dealer.length ? `Dealer <b>${total(shown)}</b>` : 'Dealer'
    shell.get('[data-dealer]').innerHTML = cards(dealer, i => i * 2 + 1)

    const hands = shell.get('[data-hands]')
    hands.dataset.count = String(run.hands.length)
    hands.innerHTML = run.hands.map((hand, h) => {
      const result = staged === null ? hand.result : ''
      return `
      <div class="bj-seat ${playing && h === run.active ? 'active' : ''} ${result}">
        <div class="bj-hand">${cards(hand.cards, i => i * 2)}</div>
        <p class="bj-label">
          <b>${total(hand.cards)}</b>
          <span class="bj-stake ${hand.doubled ? 'doubled' : ''}" ${hand.doubled ? 'title="Doubled"' : ''}>${hand.bet}</span>
          ${result ? `<span class="bj-tag">${RESULT[result]}</span>` : ''}
        </p>
      </div>`
    }).join('') || `<div class="bj-wager"><span class="bj-stake">${run.bet}</span>Tap chips to bet, then Deal</div>`

    shell.get('[data-banner]').innerHTML = banner()
    // Winnings wait until the dealer has finished.
    const held = staged === null ? run.chips : run.start - run.insurance - run.hands.reduce((sum, hand) => sum + hand.bet, 0)
    shell.get('[data-score]').textContent = String(held)
    shell.get('[data-bet]').textContent = `Bet ${run.phase === 'bet' ? run.bet : run.hands.reduce((sum, hand) => sum + hand.bet, 0)}`
    paintTools()
  }

  function banner(): string {
    if (staged !== null) return 'Dealer plays…'
    if (run.phase === 'insurance') return `Dealer shows an ace. Insurance costs <b>${insuranceCost(run)}</b> and pays 2 to 1.`
    if (run.phase === 'play') {
      const which = run.hands.length > 1 ? `Hand ${run.active + 1} of ${run.hands.length} ` : ''
      return `${which}<button class="bj-tip" data-tip>${tip ? `Basic strategy: ${tip}` : 'Strategy tip'}</button>`
    }
    if (!run.hands.length) return 'Blackjack pays 3 to 2 · Dealer stands on 17 · Insurance pays 2 to 1'
    if (run.net > 0) return `<span class="up">You win ${run.net}</span>`
    if (run.net < 0) return `<span class="down">You lose ${-run.net}</span>`
    return 'Push'
  }

  function paintTools() {
    const tools = shell.get('[data-tools]')
    tools.dataset.phase = staged === null ? run.phase : 'wait'
    if (staged !== null) {
      tools.innerHTML = ''
    } else if (run.phase === 'bet') {
      tools.innerHTML = `
        <div class="bj-chips">${CHIPS.map(chip => `<button class="bj-chip c${chip}" data-chip="${chip}" ${run.bet >= run.chips ? 'disabled' : ''} aria-label="Add ${chip}">${chip}</button>`).join('')}</div>
        <div class="bj-row">
          <button data-act="clear" ${run.bet ? '' : 'disabled'}>Clear</button>
          <button data-act="rebet" ${run.last && run.bet !== Math.min(run.chips, run.last) ? '' : 'disabled'}>Rebet</button>
          <button data-act="twice" ${run.bet && run.bet < run.chips ? '' : 'disabled'} aria-label="Double the bet">2×</button>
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

  function hidePop() {
    const pop = shell.get('[data-pop]')
    pop.hidden = true
    pop.className = 'bj-pop'
  }

  function showPop() {
    const pop = shell.get('[data-pop]')
    const hasBj = run.hands.some(hand => hand.result === 'blackjack')
    const allBust = run.hands.length > 0 && run.hands.every(hand => hand.result === 'bust')
    if (run.net > 0) {
      pop.innerHTML = `<strong>${hasBj ? 'Blackjack!' : 'You win!'}</strong><b>+${run.net.toLocaleString()} chips</b>`
      pop.className = `bj-pop win${hasBj ? ' big' : ''}`
    } else if (run.net < 0) {
      pop.innerHTML = `<strong>${allBust ? 'Bust' : 'Dealer wins'}</strong><b>−${(-run.net).toLocaleString()} chips</b>`
      pop.className = 'bj-pop lose'
    } else {
      pop.innerHTML = `<strong>Push</strong><b>Bet returned</b>`
      pop.className = 'bj-pop push'
    }
    pop.hidden = false
    if (!shell.reduce) {
      pop.animate([{ opacity: 0, transform: 'translate(-50%, -50%) scale(.75)' }, { opacity: 1, transform: 'translate(-50%, -50%) scale(1.04)' }, { opacity: 1, transform: 'translate(-50%, -50%) scale(1)' }], { duration: 300, easing: 'cubic-bezier(.2, 1.4, .4, 1)' })
      if (run.net > 0) shell.get('[data-score]').animate([{ color: '#ffd257', transform: 'scale(1.25)' }, { color: '', transform: 'scale(1)' }], { duration: 480 })
    }
    timers.push(window.setTimeout(hidePop, 2400))
  }

  function announce() {
    showPop()
    if (run.net > 0) sfx('fanfare')
    else if (run.net < 0) sfx('deny')
    else sfx('place')
    if (run.over) timers.push(window.setTimeout(shell.showMenu, 1400))
  }

  /** Turn the hole card, then take the dealer's cards one at a time. */
  function dealerPlays() {
    staged = 1
    repaint()
    const steps = Math.max(1, run.dealer.length - 1)
    for (let step = 1; step <= steps; step++) {
      timers.push(window.setTimeout(() => {
        staged = step + 1
        sfx('flip')
        repaint()
      }, 350 + step * 520))
    }
    timers.push(window.setTimeout(() => {
      staged = null
      paint()
      announce()
    }, 350 + (steps + 1) * 520))
  }

  function after(dealt: boolean) {
    tip = ''
    persist()
    if (run.phase !== 'bet') {
      sfx('flip')
      return repaint()
    }
    if (shell.reduce) {
      paint()
      return announce()
    }
    if (!dealt) return dealerPlays()
    // A natural ends the round at once, so let the cards land first.
    staged = 1
    repaint()
    timers.push(window.setTimeout(dealerPlays, 750))
  }

  /** A chip hops from the rack to the bet. */
  function toss(chip: HTMLElement) {
    const spot = board.querySelector<HTMLElement>('.bj-wager .bj-stake')
    if (shell.reduce || !spot || !chip.animate) return
    const from = chip.getBoundingClientRect()
    const to = spot.getBoundingClientRect()
    const flying = chip.cloneNode(true) as HTMLElement
    flying.removeAttribute('data-chip')
    flying.classList.add('bj-flying')
    flying.style.left = `${from.left}px`
    flying.style.top = `${from.top}px`
    chip.parentElement!.append(flying)
    flying.animate(
      [{ transform: 'none' }, { transform: `translate(${to.left - from.left + (to.width - from.width) / 2}px, ${to.top - from.top + (to.height - from.height) / 2}px)` }],
      { duration: 280, easing: 'cubic-bezier(.3,.7,.4,1)', fill: 'forwards' },
    ).onfinish = () => flying.remove()
  }

  board.addEventListener('click', event => {
    if (!shell.playing() || staged !== null || !(event.target as HTMLElement).closest('[data-tip]')) return
    const advice = advise(run)
    if (!advice) return
    tip = advice[0]!.toUpperCase() + advice.slice(1)
    paint()
    shell.get(`[data-act="${advice}"]`)?.classList.add('advised')
  })

  shell.get('[data-tools]').onclick = event => {
    if (!shell.playing() || staged !== null) return
    const target = (event.target as HTMLElement).closest<HTMLButtonElement>('button')
    if (!target || target.disabled) return
    const act = target.dataset.act
    if (target.dataset.chip || act === 'clear' || act === 'rebet' || act === 'twice') {
      // Betting clears the last round off the table.
      hidePop()
      if (run.hands.length) {
        run.hands = []
        run.dealer = []
      }
      const amount = Number(target.dataset.chip)
      if (act === 'rebet') rebet(run)
      else setBet(run, act === 'twice' ? run.bet : act === 'clear' ? 0 : amount)
      sfx('place')
      persist()
      paint()
      if (amount) toss(shell.get(`[data-chip="${amount}"]`))
      return
    }
    settle()
    let ok = false
    if (act === 'deal') ok = deal(run)
    else if (act === 'insure') ok = insure(run, true)
    else if (act === 'decline') ok = insure(run, false)
    else if (act === 'hit') ok = hit(run)
    else if (act === 'stand') ok = stand(run)
    else if (act === 'double') ok = double(run)
    else if (act === 'split') ok = split(run)
    else if (act === 'surrender') ok = surrender(run)
    if (ok) after(act === 'deal')
    else sfx('deny')
  }

  function persist() {
    record = saveBlackjack(run)
  }

  shell.onDestroy(settle)
  paint()
  shell.start()
  return shell
}
