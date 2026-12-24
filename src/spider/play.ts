import { buzz, sfx } from '../game/audio.ts'
import { cardButton, suitIcon } from '../cards/deck.ts'
import { dragCards, overlapped } from '../cards/drag.ts'
import { fanPiles } from '../cards/fan.ts'
import { glide, shower } from '../cards/motion.ts'
import { mountShell } from '../shell.ts'
import backUrl from '../cards/back.webp'
import feltUrl from '../cards/felt.webp'
import { COLUMNS, SEQUENCES, bestTarget, canPlace, dealRow, hint, movable, move, startRun, stuck, type Run, type Suits } from './game.ts'
import { loadSpider, saveSpider } from './storage.ts'
import '../cards/cards.css'
import '../cards/table.css'
import './play.css'

const moveCount = (moves: number) => `${moves} ${moves === 1 ? 'move' : 'moves'}`
const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`
const suitLabel = (suits: Suits) => `${suits} ${suits === 1 ? 'suit' : 'suits'}`

export function mountSpider(root: HTMLElement) {
  const loaded = loadSpider()
  let run = loaded.saved ?? startRun(loaded.suits)
  let record = loaded.best
  let previousBest = loaded.best
  let pick: { from: number; index: number } | null = null
  let confirmSuits = 0
  const history: Run[] = []

  const shell = mountShell(root, {
    id: 'spider',
    name: 'Spider',
    body: `
      <div class="hud-row table-stats"><span data-time></span><strong data-score></strong><span data-moves></span></div>
      <div class="felt" data-board></div>
      <div class="table-note" data-note hidden><span></span><button data-end>End game</button></div>
      <div class="table-tools">
        <button data-undo>Undo</button>
        <button data-hint>Hint</button>
        <button data-suits></button>
      </div>`,
    isOver: () => run.over,
    score: () => run.score,
    previousBest: () => previousBest,
    overTitle: () => run.won ? 'Web cleared!' : 'No more moves',
    summary: () => `${run.score.toLocaleString()} points · ${suitLabel(run.suits)} · ${moveCount(run.moves)} · ${clock(run.time ?? 0)} · Best ${record.toLocaleString()}`,
    save: persist,
    restart() {
      previousBest = record
      deal(run.suits)
    },
  })
  shell.main.classList.add('table-game')
  shell.main.style.setProperty('--felt', `url(${feltUrl})`)
  shell.main.style.setProperty('--card-back', `url(${backUrl})`)
  const board = shell.get('[data-board]')

  function deal(suits: Suits) {
    run = startRun(suits)
    history.length = 0
    pick = null
    persist()
    board.innerHTML = ''
    repaint()
  }

  function remember() {
    history.push(structuredClone(run))
    if (history.length > 200) history.shift()
  }

  function repaint() {
    glide(board, paint, { reduce: shell.reduce, from: '[data-stock]', stagger: 12 })
  }

  function paint() {
    const moving = pick ? run.tableau[pick.from]![pick.index] : undefined
    const rows = Math.ceil(run.stock.length / COLUMNS)
    board.innerHTML = `
      <div class="spi-top">
        <button class="card ${rows ? 'back' : 'slot'}" data-stock aria-label="${rows ? `Deal a row, ${rows} left` : 'The deck is empty'}">${rows ? `<span class="spi-count">${rows}</span>` : ''}</button>
        <div class="spi-done" aria-label="${run.done.length} of ${SEQUENCES} suits finished">${Array.from({ length: SEQUENCES }, (_, i) =>
          `<span class="${run.done[i] ? `full ${run.done[i] === 'hearts' || run.done[i] === 'diamonds' ? 'red' : ''}` : ''}">${run.done[i] ? suitIcon(run.done[i]!) : ''}</span>`).join('')}</div>
      </div>
      <div class="spi-table">${run.tableau.map((pile, p) => {
        const target = moving && pick!.from !== p && canPlace(moving, pile.at(-1)) ? 'target' : ''
        return `<div class="spi-pile" data-pile="${p}">${pile.length ? pile.map((card, index) => cardButton(card, [
          pick && pick.from === p && index >= pick.index ? 'picked' : '',
          index === pile.length - 1 ? target : '',
          // Cards that cannot be lifted are dimmed a little, so the runs stand out.
          card.up && !movable(pile, index) ? 'held' : '',
        ].join(' '))).join('') : `<button class="card slot ${target}" aria-label="Empty column"></button>`}</div>`
      }).join('')}</div>`
    shell.get('[data-score]').textContent = run.score.toLocaleString()
    shell.get('[data-moves]').textContent = moveCount(run.moves)
    shell.get('[data-time]').textContent = clock(run.time ?? 0)
    shell.get('[data-suits]').textContent = confirmSuits ? 'New deal?' : suitLabel(run.suits)
    const dead = stuck(run) || (!run.over && run.moves > 0 && hint(run) === null)
    shell.get('[data-note]').hidden = !dead
    shell.get('[data-note] span').textContent = stuck(run) ? 'No moves left' : 'Out of obvious moves'
    fanPiles(board, '.spi-table', 0.2)
  }

  function settle(before: number) {
    persist()
    repaint()
    if (run.done.length > before) {
      sfx(run.won ? 'fanfare' : 'upgrade')
      buzz(30)
      shell.say(`Suit finished. ${run.done.length} of ${SEQUENCES}.`)
    } else sfx('place')
    if (!run.over) return
    if (run.won) shower(shell.main, run.tableau.flat().concat(history.at(-1)?.tableau.flat() ?? []).filter(card => card.up).slice(-28).map(card => cardButton(card)), shell.reduce)
    window.setTimeout(shell.showMenu, run.won && !shell.reduce ? 2400 : 400)
  }

  function carry(from: number, index: number, to: number): boolean {
    remember()
    const before = run.done.length
    pick = null
    if (!move(run, { from, index, to })) {
      history.pop()
      return false
    }
    settle(before)
    return true
  }

  function dealMore() {
    if (!run.stock.length) return
    remember()
    pick = null
    const before = run.done.length
    if (!dealRow(run)) {
      history.pop()
      sfx('deny')
      shell.get('[data-note]').hidden = false
      shell.get('[data-note] span').textContent = 'Fill every column before dealing'
      shell.say('Fill every column before dealing.')
      return
    }
    sfx('slide')
    settle(before)
  }

  /** Which column and place a card button stands for. */
  function placeOf(card: HTMLElement): { from: number; index: number } | null {
    const pile = card.closest<HTMLElement>('[data-pile]')
    if (!pile || card.dataset.card === undefined) return null
    const from = Number(pile.dataset.pile)
    const index = run.tableau[from]!.findIndex(other => other.id === Number(card.dataset.card))
    return index < 0 ? null : { from, index }
  }

  board.onclick = event => {
    if (!shell.playing()) return
    const target = event.target as HTMLElement
    if (target.closest('[data-stock]')) return dealMore()
    const pile = target.closest<HTMLElement>('[data-pile]')
    const card = target.closest<HTMLElement>('[data-card]')
    const spot = card ? placeOf(card) : null
    if (pick) {
      const to = pile ? Number(pile.dataset.pile) : -1
      if (spot && spot.from === pick.from && spot.index === pick.index) {
        // A second tap sends the run to the best place for it.
        const best = bestTarget(run, pick.from, pick.index)
        if (best >= 0) carry(pick.from, pick.index, best)
        else {
          sfx('deny')
          pick = null
          paint()
        }
        return
      }
      if (to >= 0 && to !== pick.from && carry(pick.from, pick.index, to)) return
      pick = null
    }
    if (spot && movable(run.tableau[spot.from]!, spot.index)) {
      pick = spot
      sfx('flip')
    } else if (card) sfx('deny')
    paint()
  }

  shell.onDestroy(dragCards(board, shell.main, {
    lift(card) {
      const spot = shell.playing() ? placeOf(card) : null
      if (!spot || !movable(run.tableau[spot.from]!, spot.index)) return null
      pick = spot
      for (const marked of board.querySelectorAll('.picked, .target')) marked.classList.remove('picked', 'target')
      return [...card.parentElement!.querySelectorAll<HTMLElement>('.card')].slice(spot.index)
    },
    drop(box) {
      const held = pick
      pick = null
      if (!held || !shell.playing()) return repaint()
      const targets = [...board.querySelectorAll<HTMLElement>('.spi-pile .card:last-child')]
      for (const element of overlapped(box, targets)) {
        const to = Number(element.closest<HTMLElement>('[data-pile]')!.dataset.pile)
        if (to !== held.from && carry(held.from, held.index, to)) return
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
    last.time = run.time
    run = last
    pick = null
    persist()
    repaint()
  }

  shell.get('[data-hint]').onclick = () => {
    if (!shell.playing()) return
    pick = null
    paint()
    const next = hint(run)
    if (!next) return sfx('deny')
    sfx('flip')
    if (next === 'deal') {
      board.querySelector('[data-stock]')!.classList.add('hinted')
      return
    }
    const cards = (pile: number) => [...board.querySelectorAll(`[data-pile="${pile}"] .card`)]
    for (const element of [...cards(next.from).slice(next.index), ...cards(next.to).slice(-1)]) element.classList.add('hinted')
  }

  shell.get('[data-suits]').onclick = () => {
    if (!shell.playing()) return
    // Changing the number of suits starts over, so a game in progress asks first.
    if (run.moves && !confirmSuits) {
      confirmSuits = window.setTimeout(() => {
        confirmSuits = 0
        paint()
      }, 3000)
      paint()
      return
    }
    window.clearTimeout(confirmSuits)
    confirmSuits = 0
    sfx('flip')
    previousBest = record
    deal(run.suits === 1 ? 2 : run.suits === 2 ? 4 : 1)
  }

  shell.get('[data-end]').onclick = () => {
    if (!shell.playing()) return
    run.over = true
    persist()
    shell.showMenu()
  }

  function persist() {
    record = saveSpider(run)
  }

  const timer = window.setInterval(() => {
    if (!shell.playing() || !run.moves) return
    run.time = (run.time ?? 0) + 1
    shell.get('[data-time]').textContent = clock(run.time)
  }, 1000)
  window.addEventListener('resize', paint)
  shell.onDestroy(() => {
    window.clearInterval(timer)
    window.clearTimeout(confirmSuits)
    window.removeEventListener('resize', paint)
  })

  repaint()
  shell.start()
  return shell
}
