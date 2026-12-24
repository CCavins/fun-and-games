import { sfx } from '../game/audio.ts'
import { SUITS, cardButton, suitIcon } from '../cards/deck.ts'
import { dragCards, overlapped } from '../cards/drag.ts'
import { fanPiles } from '../cards/fan.ts'
import { glide, shower } from '../cards/motion.ts'
import { mountShell } from '../shell.ts'
import backUrl from '../cards/back.webp'
import feltUrl from '../cards/felt.webp'
import { autoHome, bestTarget, canMove, isRun, move, solve, startRun, stuck, type Move, type Run, type Spot } from './game.ts'
import { loadFreecell, saveFreecell } from './storage.ts'
import '../cards/cards.css'
import '../cards/table.css'
import './play.css'

const moveCount = (moves: number) => `${moves} ${moves === 1 ? 'move' : 'moves'}`
const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`

export function mountFreecell(root: HTMLElement) {
  const loaded = loadFreecell()
  let run = loaded.saved ?? startRun()
  let record = loaded.best
  let previousBest = loaded.best
  let pick: Spot | null = null
  let homing = 0
  /** The rest of a way home found by Hint, kept while the player follows it. */
  let plan: { position: string; path: Move[] } | null = null
  const history: Run[] = []

  const shell = mountShell(root, {
    id: 'freecell',
    name: 'FreeCell',
    body: `
      <div class="hud-row table-stats"><span data-time></span><strong data-score></strong><span data-moves></span></div>
      <div class="felt" data-board></div>
      <div class="table-note" data-note hidden><span>No moves left</span><button data-end>End game</button></div>
      <div class="table-tools">
        <button data-undo>Undo</button>
        <button data-hint>Hint</button>
        <button data-new>New deal</button>
      </div>`,
    isOver: () => run.over,
    score: () => run.score,
    previousBest: () => previousBest,
    overTitle: () => run.won ? 'Cleared!' : 'No more moves',
    summary: () => `${run.score.toLocaleString()} points · ${moveCount(run.moves)} · ${clock(run.time ?? 0)} · Best ${record.toLocaleString()}`,
    save: persist,
    restart() {
      previousBest = record
      deal()
    },
  })
  shell.main.classList.add('table-game')
  shell.main.style.setProperty('--felt', `url(${feltUrl})`)
  shell.main.style.setProperty('--card-back', `url(${backUrl})`)
  const board = shell.get('[data-board]')

  function deal() {
    window.clearTimeout(homing)
    run = startRun()
    history.length = 0
    pick = null
    plan = null
    persist()
    board.innerHTML = ''
    repaint()
    tidy()
  }

  function repaint() {
    glide(board, paint, { reduce: shell.reduce, stagger: run.moves ? 0 : 10 })
  }

  function paint() {
    const fits = (to: Spot) => pick && canMove(run, pick, to) ? 'target' : ''
    board.innerHTML = `
      <div class="fc-top">
        ${run.cells.map((card, i) => `<div data-cell="${i}">${card
          ? cardButton(card, pick?.zone === 'cell' && pick.pile === i ? 'picked' : '')
          : `<button class="card slot cell ${fits({ zone: 'cell', pile: i })}" aria-label="Free cell"></button>`}</div>`).join('')}
        ${run.foundations.map((pile, s) => {
          const target = fits({ zone: 'foundation', pile: s })
          const mine = target && pick && SUITS.indexOf(cardOf(pick)!.suit) === s ? 'target' : ''
          return `<div data-found="${s}">${pile.length ? cardButton(pile.at(-1)!, mine)
            : `<button class="card slot home ${mine}" aria-label="${SUITS[s]} pile">${suitIcon(SUITS[s]!)}</button>`}</div>`
        }).join('')}
      </div>
      <div class="fc-table">${run.tableau.map((pile, p) => {
        const target = fits({ zone: 'tableau', pile: p, index: pile.length })
        return `<div class="fc-pile" data-pile="${p}">${pile.length ? pile.map((card, index) => cardButton(card, [
          pick?.zone === 'tableau' && pick.pile === p && index >= pick.index ? 'picked' : '',
          index === pile.length - 1 ? target : '',
        ].join(' '))).join('') : `<button class="card slot ${target}" aria-label="Empty column"></button>`}</div>`
      }).join('')}</div>`
    shell.get('[data-score]').textContent = run.score.toLocaleString()
    shell.get('[data-moves]').textContent = moveCount(run.moves)
    shell.get('[data-time]').textContent = clock(run.time ?? 0)
    shell.get('[data-note]').hidden = !stuck(run)
    fanPiles(board, '.fc-table', 0.22)
  }

  function cardOf(spot: Spot) {
    if (spot.zone === 'cell') return run.cells[spot.pile] ?? undefined
    if (spot.zone === 'foundation') return run.foundations[spot.pile]!.at(-1)
    return run.tableau[spot.pile]![spot.index]
  }

  function settle() {
    persist()
    repaint()
    if (!run.over) return tidy()
    sfx('fanfare')
    shower(shell.main, run.foundations.flatMap(pile => pile.slice(-7).map(card => cardButton(card))), shell.reduce)
    window.setTimeout(shell.showMenu, shell.reduce ? 400 : 2400)
  }

  /** Cards that can never be needed again go home on their own, one at a time. */
  function tidy() {
    window.clearTimeout(homing)
    homing = window.setTimeout(() => {
      if (run.over) return
      if (!shell.playing()) return tidy()
      if (!autoHome(run)) return
      sfx('place')
      pick = null
      settle()
    }, shell.reduce ? 60 : 240)
  }

  function sameSpot(a: Spot, b: Spot): boolean {
    return a.zone === b.zone && a.pile === b.pile && (a.zone !== 'tableau' || a.index === (b as typeof a).index)
  }

  function spotOf(card: HTMLElement): Spot | null {
    const id = Number(card.dataset.card)
    const cell = run.cells.findIndex(other => other?.id === id)
    if (cell >= 0) return { zone: 'cell', pile: cell }
    for (let pile = 0; pile < run.tableau.length; pile++) {
      const index = run.tableau[pile]!.findIndex(other => other.id === id)
      if (index >= 0) return { zone: 'tableau', pile, index }
    }
    return null
  }

  function destination(target: HTMLElement): Spot | null {
    const cell = target.closest<HTMLElement>('[data-cell]')
    if (cell) return { zone: 'cell', pile: Number(cell.dataset.cell) }
    const found = target.closest<HTMLElement>('[data-found]')
    if (found) return { zone: 'foundation', pile: Number(found.dataset.found) }
    const pile = target.closest<HTMLElement>('[data-pile]')
    if (pile) return { zone: 'tableau', pile: Number(pile.dataset.pile), index: run.tableau[Number(pile.dataset.pile)]!.length }
    return null
  }

  /** A card can be picked up when everything on top of it can travel with it. */
  const liftable = (spot: Spot) => spot.zone === 'cell' || (spot.zone === 'tableau' && isRun(run.tableau[spot.pile]!.slice(spot.index)))

  function act(from: Spot, to: Spot): boolean {
    const before = structuredClone(run)
    if (!move(run, from, to)) return false
    history.push(before)
    if (history.length > 200) history.shift()
    sfx(run.won ? 'fanfare' : 'place')
    pick = null
    settle()
    return true
  }

  board.onclick = event => {
    if (!shell.playing()) return
    const target = event.target as HTMLElement
    const card = target.closest<HTMLElement>('[data-card]')
    const spot = card ? spotOf(card) : null
    if (pick) {
      if (spot && sameSpot(pick, spot)) {
        const to = bestTarget(run, pick)
        if (to && act(pick, to)) return
        sfx('deny')
      } else {
        const to = destination(target)
        if (to && act(pick, to)) return
        if (spot && liftable(spot)) {
          pick = spot
          sfx('flip')
          return paint()
        }
        sfx('deny')
      }
      pick = null
      return paint()
    }
    if (spot && liftable(spot)) {
      pick = spot
      sfx('flip')
      paint()
    } else if (card) sfx('deny')
  }

  shell.onDestroy(dragCards(board, shell.main, {
    lift(card) {
      const spot = shell.playing() ? spotOf(card) : null
      if (!spot || !liftable(spot)) return null
      pick = spot
      for (const marked of board.querySelectorAll('.picked, .target')) marked.classList.remove('picked', 'target')
      return spot.zone === 'tableau' ? [...card.parentElement!.querySelectorAll<HTMLElement>('.card')].slice(spot.index) : [card]
    },
    drop(box) {
      const from = pick
      pick = null
      if (!from || !shell.playing()) return repaint()
      const targets = [...board.querySelectorAll<HTMLElement>('[data-cell] .card, [data-found] .card, .fc-pile .card:last-child')]
      for (const element of overlapped(box, targets)) {
        const to = destination(element)
        if (to && act(from, to)) return
      }
      sfx('deny')
      repaint()
    },
    cancel() {
      pick = null
      paint()
    },
  }))

  shell.get('[data-undo]').onclick = () => {
    if (!shell.playing()) return
    const last = history.pop()
    if (!last) return sfx('deny')
    window.clearTimeout(homing)
    last.time = run.time
    run = last
    pick = null
    persist()
    repaint()
  }

  const position = () => JSON.stringify([run.cells, run.tableau])

  shell.get('[data-hint]').onclick = () => {
    if (!shell.playing()) return
    pick = null
    paint()
    if (plan?.position !== position() || !plan.path.length || !canMove(run, plan.path[0]!.from, plan.path[0]!.to)) {
      plan = { position: position(), path: solve(run).path }
    }
    const next = plan.path[0]
    if (!next) return sfx('deny')
    sfx('flip')
    const cards = (spot: Spot, card = false): Element[] => {
      if (spot.zone === 'cell') return [...board.querySelectorAll(`[data-cell="${spot.pile}"] .card`)]
      if (spot.zone === 'foundation') return [...board.querySelectorAll(`[data-found="${SUITS.indexOf(cardOf(next.from)!.suit)}"] .card`)]
      const all = [...board.querySelectorAll(`[data-pile="${spot.pile}"] .card`)]
      return card ? all.slice(spot.index) : all.slice(-1)
    }
    for (const element of [...cards(next.from, true), ...cards(next.to)]) element.classList.add('hinted')
    // Remember where following the hint leads, so the next hint carries on from there.
    const after = structuredClone(run)
    move(after, next.from, next.to)
    while (autoHome(after)) { /* as in play */ }
    plan = { position: JSON.stringify([after.cells, after.tableau]), path: plan.path.slice(1) }
    shell.say('A helpful move is marked.')
  }

  shell.get('[data-new]').onclick = () => {
    if (!shell.playing()) return
    const button = shell.get('[data-new]')
    // A game in progress asks first.
    if (run.moves && button.textContent === 'New deal') {
      button.textContent = 'Sure?'
      window.setTimeout(() => { button.textContent = 'New deal' }, 3000)
      return
    }
    button.textContent = 'New deal'
    sfx('flip')
    previousBest = record
    deal()
  }

  shell.get('[data-end]').onclick = () => {
    if (!shell.playing()) return
    run.over = true
    persist()
    shell.showMenu()
  }

  function persist() {
    record = saveFreecell(run)
  }

  const timer = window.setInterval(() => {
    if (!shell.playing() || !run.moves) return
    run.time = (run.time ?? 0) + 1
    shell.get('[data-time]').textContent = clock(run.time)
  }, 1000)
  window.addEventListener('resize', paint)
  shell.onDestroy(() => {
    window.clearInterval(timer)
    window.clearTimeout(homing)
    window.removeEventListener('resize', paint)
  })

  repaint()
  shell.start()
  tidy()
  return shell
}
