import { sfx } from '../game/audio.ts'
import { cardButton } from '../cards/deck.ts'
import { mountShell } from '../shell.ts'
import backUrl from '../cards/back.webp'
import feltUrl from '../cards/felt.webp'
import { clone, drawStock, move, startRun, toFoundation, type Run, type Spot } from './game.ts'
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
      <div class="table-stats"><span data-moves></span><strong data-score></strong><span data-left></span></div>
      <div class="felt" data-board></div>
      <div class="table-tools">
        <button data-undo>Undo</button>
        <button data-draw>Draw ${run.draw}</button>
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

  function paint() {
    const board = shell.get('[data-board]')
    const slot = (label: string) => `<button class="card slot" aria-label="${label}"></button>`
    board.innerHTML = `
      <div class="sol-top">
        <button class="card ${run.stock.length ? 'back' : 'slot'}" data-stock aria-label="${run.stock.length ? 'Draw from the stock' : 'Recycle the waste'}"></button>
        <div class="waste">${run.waste.length ? cardButton(run.waste[run.waste.length - 1]!, pick?.zone === 'waste' ? 'picked' : '') : slot('Waste')}</div>
        <div class="foundations">${run.foundations.map((pile, i) => `<div data-found="${i}">${pile.length ? cardButton(pile[pile.length - 1]!) : slot('Foundation')}</div>`).join('')}</div>
      </div>
      <div class="sol-table">${run.tableau.map((pile, p) => `
        <div class="sol-pile" data-pile="${p}">
          ${pile.length ? pile.map((card, index) => cardButton(card, pick?.zone === 'tableau' && pick.pile === p && index >= pick.index ? 'picked' : '')).join('') : slot('Empty pile')}
        </div>`).join('')}</div>`
    shell.get('[data-score]').textContent = run.score.toLocaleString()
    shell.get('[data-moves]').textContent = `${run.moves} moves`
    shell.get('[data-left]').textContent = `${run.stock.length} left`
    shell.get('[data-draw]').textContent = `Draw ${run.draw}`
    for (const pile of board.querySelectorAll<HTMLElement>('.sol-pile')) {
      const cards = [...pile.querySelectorAll<HTMLElement>('.card')]
      let top = 0
      cards.forEach((card, index) => {
        card.style.top = `${top}px`
        if (index < cards.length - 1) top += card.classList.contains('back') ? 10 : 22
      })
      pile.style.height = `${66 + top}px`
    }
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

  function persist() {
    record = saveSolitaire(run)
  }

  paint()
  shell.start()
  return shell
}
