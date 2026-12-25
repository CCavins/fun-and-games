import { buzz, comboNote, sfx } from '../game/audio.ts'
import { cardButton } from '../cards/deck.ts'
import { mountShell } from '../shell.ts'
import backUrl from '../cards/back.webp'
import feltUrl from '../cards/felt.webp'
import { HANDS, MAX_BET, bestHold, deal, draw, payout, startRun } from './game.ts'
import { loadPoker, savePoker } from './storage.ts'
import '../cards/cards.css'
import '../cards/table.css'
import './play.css'

export function mountPoker(root: HTMLElement) {
  const loaded = loadPoker()
  let run = loaded.saved ?? startRun()
  let record = loaded.best
  let previousBest = loaded.best
  let dealt = 0

  const shell = mountShell(root, {
    id: 'poker',
    name: 'Video Poker',
    body: `
      <div class="hud-row table-stats"><span>Credits <strong data-credits></strong></span><span>Most <b data-peak></b></span></div>
      <div class="vp-pays" data-pays role="table" aria-label="Pay table"></div>
      <p class="vp-result" data-result role="status"></p>
      <div class="felt" data-board></div>
      <div class="vp-pop" data-pop aria-hidden="true" hidden></div>
      <div class="table-tools vp-bets">
        <button data-less aria-label="Bet less">−</button>
        <span>Bet <b data-bet></b></span>
        <button data-more aria-label="Bet more">+</button>
        <button data-hint>Hint</button>
      </div>
      <button class="vp-deal" data-deal></button>`,
    isOver: () => run.over,
    score: () => run.hands ? run.score : 0,
    previousBest: () => previousBest,
    endless: true,
    overTitle: () => 'Out of credits',
    summary: () => `${run.over ? '' : `${run.credits.toLocaleString()} credits · `}Most this time ${run.score.toLocaleString()} · ${run.hands} ${run.hands === 1 ? 'hand' : 'hands'} · All time ${record.toLocaleString()}`,
    save: persist,
    restart() {
      previousBest = record
      run = startRun()
      persist()
      board.innerHTML = ''
      paint()
    },
    onKey(event) {
      const n = Number(event.key)
      if (n >= 1 && n <= 5 && run.phase === 'hold') hold(n - 1)
      else return
      event.preventDefault()
    },
  })
  shell.main.classList.add('table-game')
  shell.main.style.setProperty('--felt', `url(${feltUrl})`)
  shell.main.style.setProperty('--card-back', `url(${backUrl})`)
  const board = shell.get('[data-board]')
  const pop = shell.get('[data-pop]')

  function hidePop() {
    pop.hidden = true
    pop.className = 'vp-pop'
  }

  function showPop(title: string, amount: number, big: boolean) {
    pop.innerHTML = `<strong>${title}!</strong><b>+${amount.toLocaleString()} credits</b>`
    pop.className = `vp-pop${big ? ' big' : ''}`
    pop.hidden = false
    if (!shell.reduce) {
      pop.animate([{ opacity: 0, transform: 'translate(-50%, -50%) scale(.72)' }, { opacity: 1, transform: 'translate(-50%, -50%) scale(1.05)' }, { opacity: 1, transform: 'translate(-50%, -50%) scale(1)' }], { duration: 320, easing: 'cubic-bezier(.2, 1.4, .4, 1)' })
      shell.get('[data-credits]').animate([{ color: '#ffd257', transform: 'scale(1.25)' }, { color: '', transform: 'scale(1)' }], { duration: 480 })
    }
  }

  function paintCards() {
    const holding = run.phase === 'hold'
    board.innerHTML = `<div class="vp-hand">${Array.from({ length: 5 }, (_, i) => {
      const card = run.hand[i]
      // A new id for every deal, so fresh cards fly in and held ones stay put.
      const face = card ? cardButton({ ...card, id: dealt * 100 + card.id }) : '<button class="card back" aria-label="Face-down card"></button>'
      return `<div class="vp-slot ${holding && run.held[i] ? 'held' : ''}" data-slot="${i}"><span>${holding && run.held[i] ? 'HELD' : ''}</span>${face}</div>`
    }).join('')}</div>`
  }

  /** Cards that were not there a moment ago turn over one after another. */
  function turnOver() {
    const before = new Set([...board.querySelectorAll<HTMLElement>('[data-card]')].map(card => card.dataset.card))
    paintCards()
    if (shell.reduce) return
    let turn = 0
    for (const card of board.querySelectorAll<HTMLElement>('[data-card]')) {
      if (!before.has(card.dataset.card)) card.animate([{ scale: '0 1' }, { scale: '1 1' }], { duration: 160, delay: turn++ * 80, easing: 'ease-out', fill: 'backwards' })
    }
  }

  function paint() {
    turnOver()
    const holding = run.phase === 'hold'
    const lit = holding || run.win ? run.made : -1
    shell.get('[data-pays]').innerHTML = HANDS.map((hand, line) =>
      `<div role="row" class="${line === lit ? 'lit' : ''}"><span role="cell">${hand.name}</span>${[1, 2, 3, 4, 5].map(bet =>
        `<b role="cell" class="${bet === run.bet ? 'on' : ''}">${payout(line, bet)}</b>`).join('')}</div>`).join('')
    shell.get('[data-result]').textContent = holding
      ? run.made >= 0 ? `${HANDS[run.made]!.name} dealt. Tap cards to hold.` : 'Tap the cards to keep, then Draw.'
      : run.win ? `${HANDS[run.made]!.name} · you win ${run.win.toLocaleString()}!` : run.hands ? 'No win this time.' : 'Bet 1 to 5 credits and deal. A pair of jacks or better pays.'
    shell.get('[data-result]').classList.toggle('won', !holding && run.win > 0)
    shell.get('[data-credits]').textContent = run.credits.toLocaleString()
    shell.get('[data-peak]').textContent = Math.max(record, run.hands ? run.score : 0).toLocaleString()
    shell.get('[data-bet]').textContent = String(run.bet)
    shell.get<HTMLButtonElement>('[data-less]').disabled = holding || run.bet <= 1
    shell.get<HTMLButtonElement>('[data-more]').disabled = holding || run.bet >= Math.min(MAX_BET, run.credits)
    shell.get<HTMLButtonElement>('[data-hint]').disabled = !holding
    shell.get('[data-deal]').textContent = holding ? 'Draw' : 'Deal'
  }

  function hold(i: number) {
    if (!shell.playing() || run.phase !== 'hold') return
    run.held[i] = !run.held[i]
    sfx('flip')
    persist()
    paintCards()
  }

  board.onclick = event => {
    const slot = (event.target as HTMLElement).closest<HTMLElement>('[data-slot]')
    if (slot) hold(Number(slot.dataset.slot))
  }

  shell.get('[data-deal]').onclick = () => {
    if (!shell.playing()) return
    if (run.phase === 'bet') {
      hidePop()
      dealt++
      if (!deal(run)) return sfx('deny')
      sfx('slide')
      persist()
      return paint()
    }
    if (!draw(run)) return
    persist()
    paint()
    if (run.win) {
      const big = run.made < 4
      showPop(HANDS[run.made]!.name, run.win, big)
      sfx(big ? 'fanfare' : 'place')
      for (let i = 0; i < Math.min(6, 9 - run.made); i++) window.setTimeout(() => comboNote(i), 150 + i * 110)
      buzz(big ? 40 : 15)
      shell.say(`${HANDS[run.made]!.name}. You win ${run.win}.`)
    } else {
      hidePop()
      sfx('deny')
    }
    if (run.over) window.setTimeout(shell.showMenu, 1600)
  }

  function changeBet(by: number) {
    if (!shell.playing() || run.phase !== 'bet') return
    hidePop()
    run.bet = Math.max(1, Math.min(MAX_BET, run.credits, run.bet + by))
    run.win = 0
    sfx('flip')
    persist()
    paint()
  }
  shell.get('[data-less]').onclick = () => changeBet(-1)
  shell.get('[data-more]').onclick = () => changeBet(1)

  shell.get('[data-hint]').onclick = () => {
    if (!shell.playing() || run.phase !== 'hold') return
    run.held = bestHold(run.hand)
    sfx('upgrade')
    persist()
    paintCards()
    shell.get('[data-result]').textContent = run.held.some(Boolean) ? 'Best hold marked. Press Draw.' : 'Best to throw all five away. Press Draw.'
  }

  function persist() {
    record = savePoker(run)
  }

  paint()
  shell.start()
  return shell
}
