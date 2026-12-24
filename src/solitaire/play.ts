import { sfx } from '../game/audio.ts'
import { cardButton, type Card } from '../cards/deck.ts'
import { mountShell } from '../shell.ts'
import backUrl from '../cards/back.webp'
import feltUrl from '../cards/felt.webp'
import { canFound, canStack, clone, drawStock, move, startRun, toFoundation, type Run, type Spot } from './game.ts'
import { loadSolitaire, saveSolitaire } from './storage.ts'
import '../cards/cards.css'
import '../cards/table.css'
import './play.css'

export function mountSolitaire(root: HTMLElement) {
  const loaded = loadSolitaire()
  let run = loaded.saved ?? startRun()
  let record = loaded.best
  let previousBest = loaded.best
  let pick: Spot | null = null
  const history: Run[] = []

  const shell = mountShell(root, {
    id: 'solitaire',
    name: 'Solitaire',
    body: `
      <div class="hud-row table-stats"><span data-moves></span><strong data-score></strong><span data-left></span></div>
      <div class="felt" data-board></div>
      <div class="table-tools">
        <button data-undo>Undo</button>
        <button data-draw>Draw ${run.draw}</button>
        <button class="on" data-auto hidden>Finish</button>
      </div>`,
    isOver: () => run.over,
    score: () => run.score,
    previousBest: () => previousBest,
    overTitle: () => run.won ? 'Cleared!' : 'No more moves',
    summary: () => `${run.score.toLocaleString()} points · ${run.moves} moves · Best ${record.toLocaleString()}`,
    save: persist,
    restart() {
      previousBest = record
      run = startRun(run.draw)
      history.length = 0
      pick = null
      persist()
      paint()
    },
  })
  shell.main.classList.add('table-game')
  shell.main.style.setProperty('--felt', `url(${feltUrl})`)
  shell.main.style.setProperty('--card-back', `url(${backUrl})`)

  function remember() {
    history.push(clone(run))
    if (history.length > 40) history.shift()
  }

  function picked(): Card | undefined {
    if (pick?.zone === 'waste') return run.waste.at(-1)
    if (pick?.zone === 'tableau') return run.tableau[pick.pile]?.[pick.index]
    return undefined
  }

  function paint() {
    const board = shell.get('[data-board]')
    const slot = (label: string, extra = '') => `<button class="card slot ${extra}" aria-label="${label}"></button>`
    const moving = picked()
    const single = pick?.zone === 'waste' || (pick?.zone === 'tableau' && pick.index === run.tableau[pick.pile]!.length - 1)
    const fan = run.waste.slice(run.draw === 3 ? -3 : -1)
    board.innerHTML = `
      <div class="sol-top">
        <button class="card ${run.stock.length ? 'back' : 'slot recycle'}" data-stock aria-label="${run.stock.length ? 'Draw from the stock' : 'Recycle the waste'}"></button>
        <div class="waste">${fan.length ? fan.map((card, i) => cardButton(card, i === fan.length - 1 && pick?.zone === 'waste' ? 'picked' : '')).join('') : slot('Waste')}</div>
        <div class="foundations">${run.foundations.map((pile, i) => {
          const target = moving && single && canFound(moving, pile) ? 'target' : ''
          return `<div data-found="${i}">${pile.length ? cardButton(pile[pile.length - 1]!, target) : slot('Foundation', target)}</div>`
        }).join('')}</div>
      </div>
      <div class="sol-table">${run.tableau.map((pile, p) => {
        const target = moving && !(pick?.zone === 'tableau' && pick.pile === p) && canStack(moving, pile.at(-1)) ? 'target' : ''
        return `
        <div class="sol-pile" data-pile="${p}">
          ${pile.length ? pile.map((card, index) => cardButton(card, [
            pick?.zone === 'tableau' && pick.pile === p && index >= pick.index ? 'picked' : '',
            index === pile.length - 1 ? target : '',
          ].join(' '))).join('') : slot('Empty pile', target)}
        </div>`
      }).join('')}</div>`
    shell.get('[data-score]').textContent = run.score.toLocaleString()
    shell.get('[data-moves]').textContent = `${run.moves} moves`
    shell.get('[data-left]').textContent = `${run.stock.length} left`
    shell.get('[data-draw]').textContent = `Draw ${run.draw}`
    shell.get('[data-auto]').hidden = !canFinish()
    fanPiles(board)
  }

  /** Spread each column as wide as the felt allows, squeezing face-down cards first. */
  function fanPiles(board: HTMLElement) {
    const sample = board.querySelector<HTMLElement>('.sol-pile .card')
    const table = board.querySelector<HTMLElement>('.sol-table')
    if (!sample || !table) return
    const cardH = sample.offsetHeight
    const room = Math.max(cardH * 2, board.clientHeight - table.offsetTop - 8)
    for (const pile of board.querySelectorAll<HTMLElement>('.sol-pile')) {
      const cards = [...pile.querySelectorAll<HTMLElement>('.card')]
      const backs = cards.filter(card => card.classList.contains('back')).length
      const ups = Math.max(0, cards.length - backs - 1)
      let back = cardH * 0.12
      let up = cardH * 0.3
      const fits = () => cardH + backs * back + ups * up <= room
      if (!fits()) back = cardH * 0.06
      if (!fits() && ups) up = Math.max(cardH * 0.2, (room - cardH - backs * back) / ups)
      let top = 0
      cards.forEach((card, index) => {
        card.style.top = `${top}px`
        if (index < cards.length - 1) top += card.classList.contains('back') ? back : up
      })
      pile.style.height = `${cardH + top}px`
    }
  }

  function canFinish(): boolean {
    return !run.over && !run.stock.length && !run.waste.length && run.tableau.every(pile => pile.every(card => card.up))
  }

  function autoFinish() {
    if (!shell.playing() || !canFinish()) return
    remember()
    pick = null
    const step = () => {
      if (run.over || !shell.playing()) return
      const pile = run.tableau
        .map((cards, p) => ({ p, card: cards.at(-1) }))
        .filter(entry => entry.card)
        .sort((a, b) => a.card!.rank - b.card!.rank)[0]
      if (!pile) return
      const index = run.tableau[pile.p]!.length - 1
      if (!toFoundation(run, { zone: 'tableau', pile: pile.p, index })) return
      sfx(run.won ? 'fanfare' : 'place')
      persist()
      paint()
      if (run.over) window.setTimeout(shell.showMenu, 500)
      else window.setTimeout(step, shell.reduce ? 0 : 70)
    }
    step()
  }

  function sameSpot(a: Spot, b: Spot): boolean {
    if (a.zone !== b.zone) return false
    if (a.zone === 'waste' && b.zone === 'waste') return true
    if (a.zone === 'foundation' && b.zone === 'foundation') return a.pile === b.pile
    if (a.zone === 'tableau' && b.zone === 'tableau') return a.pile === b.pile && a.index === b.index
    return false
  }

  function chosen(button: HTMLElement): Spot | null {
    const id = Number(button.dataset.card)
    if (button.closest('[data-stock]')) return null
    if (run.waste.at(-1)?.id === id) return { zone: 'waste' }
    const foundation = run.foundations.findIndex(pile => pile.at(-1)?.id === id)
    if (foundation >= 0) return { zone: 'foundation', pile: foundation }
    for (let pile = 0; pile < 7; pile++) {
      const index = run.tableau[pile]!.findIndex(card => card.id === id)
      if (index >= 0) return run.tableau[pile]![index]!.up ? { zone: 'tableau', pile, index } : null
    }
    return null
  }

  function destination(target: HTMLElement): Spot | null {
    const found = target.closest<HTMLElement>('[data-found]')
    if (found) return { zone: 'foundation', pile: Number(found.dataset.found) }
    const pile = target.closest<HTMLElement>('[data-pile]')
    if (pile) return { zone: 'tableau', pile: Number(pile.dataset.pile), index: 0 }
    return null
  }

  function act(from: Spot, to: Spot | null): boolean {
    remember()
    const ok = to ? move(run, from, to) : toFoundation(run, from)
    if (!ok) history.pop()
    else sfx(run.won ? 'fanfare' : 'place')
    pick = null
    persist()
    paint()
    if (run.over) window.setTimeout(shell.showMenu, 500)
    return ok
  }

  shell.get('[data-board]').onclick = event => {
    if (!shell.playing()) return
    const target = event.target as HTMLElement
    if (target.closest('[data-stock]')) {
      remember()
      if (!drawStock(run)) history.pop()
      else sfx('flip')
      pick = null
      persist()
      paint()
      return
    }
    const card = target.closest<HTMLElement>('[data-card]')
    const spot = card ? chosen(card) : destination(target)
    if (pick) {
      if (spot && sameSpot(pick, spot)) {
        act(pick, null)
        return
      }
      if (spot) {
        if (act(pick, spot)) return
        if (card && spot.zone !== 'foundation') {
          pick = spot
          paint()
          return
        }
        sfx('deny')
        return
      }
      pick = null
      paint()
      return
    }
    if (spot && (spot.zone === 'waste' || spot.zone === 'tableau' && card)) {
      pick = spot
      paint()
    }
  }

  shell.get('[data-board]').ondblclick = event => {
    const card = (event.target as HTMLElement).closest<HTMLElement>('[data-card]')
    const spot = card ? chosen(card) : null
    if (spot) act(spot, null)
  }

  shell.get('[data-undo]').onclick = () => {
    const last = history.pop()
    if (!last) return sfx('deny')
    run = last
    pick = null
    persist()
    paint()
  }
  shell.get('[data-draw]').onclick = () => {
    run.draw = run.draw === 1 ? 3 : 1
    paint()
  }
  shell.get('[data-auto]').onclick = autoFinish

  function persist() {
    record = saveSolitaire(run)
  }

  const resize = () => paint()
  window.addEventListener('resize', resize)
  shell.onDestroy(() => window.removeEventListener('resize', resize))

  paint()
  shell.start()
  return shell
}
