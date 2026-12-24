import { sfx } from '../game/audio.ts'
import { cardButton, type Card } from '../cards/deck.ts'
import { dragCards, overlapped } from '../cards/drag.ts'
import { glide, shower } from '../cards/motion.ts'
import { mountShell } from '../shell.ts'
import backUrl from '../cards/back.webp'
import feltUrl from '../cards/felt.webp'
import { canFound, canStack, clone, drawStock, hint, move, startRun, toFoundation, type Run, type Spot } from './game.ts'
import { loadSolitaire, saveSolitaire } from './storage.ts'
import '../cards/cards.css'
import '../cards/table.css'
import './play.css'

const moveCount = (moves: number) => `${moves} ${moves === 1 ? 'move' : 'moves'}`
const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`

export function mountSolitaire(root: HTMLElement) {
  const loaded = loadSolitaire()
  let run = loaded.saved ?? startRun(loaded.draw)
  let record = loaded.best
  let previousBest = loaded.best
  let pick: Spot | null = null
  let confirmDraw = 0
  const history: Run[] = []

  const shell = mountShell(root, {
    id: 'solitaire',
    name: 'Solitaire',
    body: `
      <div class="hud-row table-stats"><span data-time></span><strong data-score></strong><span data-moves></span></div>
      <div class="felt" data-board></div>
      <div class="table-note" data-note hidden><span>No moves left</span><button data-end>End game</button></div>
      <div class="table-tools">
        <button data-undo>Undo</button>
        <button data-hint>Hint</button>
        <button data-draw></button>
        <button class="on" data-auto hidden>Finish</button>
      </div>`,
    isOver: () => run.over,
    score: () => run.score,
    previousBest: () => previousBest,
    overTitle: () => run.won ? 'Cleared!' : 'No more moves',
    summary: () => `${run.score.toLocaleString()} points · ${moveCount(run.moves)} · ${clock(run.time ?? 0)} · Best ${record.toLocaleString()}`,
    save: persist,
    restart() {
      previousBest = record
      deal(run.draw)
    },
  })
  shell.main.classList.add('table-game')
  shell.main.style.setProperty('--felt', `url(${feltUrl})`)
  shell.main.style.setProperty('--card-back', `url(${backUrl})`)
  const board = shell.get('[data-board]')

  function deal(draw: 1 | 3) {
    run = startRun(draw)
    history.length = 0
    pick = null
    persist()
    board.innerHTML = ''
    repaint()
  }

  function remember() {
    history.push(clone(run))
    if (history.length > 100) history.shift()
  }

  function picked(): Card | undefined {
    if (pick?.zone === 'waste') return run.waste.at(-1)
    if (pick?.zone === 'foundation') return run.foundations[pick.pile]!.at(-1)
    if (pick?.zone === 'tableau') return run.tableau[pick.pile]?.[pick.index]
    return undefined
  }

  /** Repaint and let the cards glide to where they now belong. */
  function repaint() {
    glide(board, paint, { reduce: shell.reduce, from: '[data-stock]', stagger: run.moves ? 0 : 18 })
  }

  function paint() {
    const slot = (label: string, extra = '') => `<button class="card slot ${extra}" aria-label="${label}"></button>`
    const moving = picked()
    const single = pick?.zone !== 'tableau' || pick.index === run.tableau[pick.pile]!.length - 1
    const fan = run.waste.slice(run.draw === 3 ? -3 : -1)
    board.innerHTML = `
      <div class="sol-top">
        <button class="card ${run.stock.length ? 'back' : 'slot recycle'}" data-stock aria-label="${run.stock.length ? `Draw from the stock, ${run.stock.length} left` : 'Turn the waste back over'}">${run.stock.length ? `<span class="sol-count">${run.stock.length}</span>` : ''}</button>
        <div class="waste">${fan.length ? fan.map((card, i) => cardButton(card, i === fan.length - 1 && pick?.zone === 'waste' ? 'picked' : '')).join('') : slot('Waste')}</div>
        <div class="foundations">${run.foundations.map((pile, i) => {
          const target = moving && single && pick?.zone !== 'foundation' && canFound(moving, pile) ? 'target' : ''
          const mine = pick?.zone === 'foundation' && pick.pile === i ? 'picked' : ''
          return `<div data-found="${i}">${pile.length ? cardButton(pile[pile.length - 1]!, `${target} ${mine}`) : slot('Suit pile', target)}</div>`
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
    shell.get('[data-moves]').textContent = moveCount(run.moves)
    shell.get('[data-time]').textContent = clock(run.time ?? 0)
    shell.get('[data-draw]').textContent = confirmDraw ? 'New deal?' : `Draw ${run.draw}`
    shell.get('[data-auto]').hidden = !canFinish()
    shell.get('[data-note]').hidden = run.over || run.moves === 0 || hint(run) !== null
    fanPiles()
  }

  /** Spread each column as wide as the felt allows, squeezing face-down cards first. */
  function fanPiles() {
    const sample = board.querySelector<HTMLElement>('.sol-pile .card')
    const table = board.querySelector<HTMLElement>('.sol-table')
    if (!sample || !table) return
    const cardH = sample.offsetHeight
    const room = Math.max(cardH * 2, board.clientHeight - table.offsetTop - 8)
    for (const pile of board.querySelectorAll<HTMLElement>('.sol-pile')) {
      const cards = [...pile.querySelectorAll<HTMLElement>('.card')]
      const backs = cards.filter(card => card.classList.contains('back')).length
      const ups = Math.max(0, cards.length - backs - 1)
      let back = cardH * 0.13
      let up = cardH * 0.33
      const fits = () => cardH + backs * back + ups * up <= room
      if (!fits()) back = cardH * 0.07
      if (!fits() && ups) up = Math.max(cardH * 0.22, (room - cardH - backs * back) / ups)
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

  /** Save, repaint, and end the run once the last card is home. */
  function settle() {
    persist()
    repaint()
    if (!run.over) return
    if (run.won) shower(shell.main, run.foundations.flatMap(pile => pile.slice(-7).map(card => cardButton(card))), shell.reduce)
    window.setTimeout(shell.showMenu, run.won && !shell.reduce ? 2400 : 400)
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
      settle()
      if (!run.over) window.setTimeout(step, shell.reduce ? 0 : 80)
    }
    step()
  }

  function sameSpot(a: Spot, b: Spot): boolean {
    if (a.zone !== b.zone) return false
    if (a.zone === 'waste') return true
    if (a.zone === 'foundation') return a.pile === (b as typeof a).pile
    return a.pile === (b as typeof a).pile && a.index === (b as typeof a).index
  }

  function chosen(button: HTMLElement): Spot | null {
    const id = Number(button.dataset.card)
    if (button.dataset.card === undefined || button.closest('[data-stock]')) return null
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
    settle()
    return ok
  }

  board.onclick = event => {
    if (!shell.playing()) return
    const target = event.target as HTMLElement
    if (target.closest('[data-stock]')) {
      remember()
      if (!drawStock(run)) history.pop()
      else sfx('flip')
      pick = null
      settle()
      return
    }
    const card = target.closest<HTMLElement>('[data-card]')
    const spot = card ? chosen(card) : destination(target)
    if (pick) {
      if (spot && sameSpot(pick, spot)) {
        // A second tap sends the card home.
        act(pick, null)
        return
      }
      if (spot) {
        const before = pick
        const moving = picked()!
        const fits = spot.zone === 'tableau' ? canStack(moving, run.tableau[spot.pile]!.at(-1))
          : spot.zone === 'foundation' && canFound(moving, run.foundations[spot.pile]!)
        if (fits && act(before, spot)) return
        if (card) {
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
    if (spot && card) {
      pick = spot
      paint()
    }
  }

  shell.onDestroy(dragCards(board, shell.main, {
    lift(card) {
      const spot = shell.playing() ? chosen(card) : null
      if (!spot) return null
      pick = spot
      for (const marked of board.querySelectorAll('.picked, .target')) marked.classList.remove('picked', 'target')
      if (spot.zone !== 'tableau') return [card]
      return [...card.parentElement!.querySelectorAll<HTMLElement>('.card')].slice(spot.index)
    },
    drop(box) {
      const from = pick
      pick = null
      if (!from || !shell.playing()) return repaint()
      const targets = [...board.querySelectorAll<HTMLElement>('[data-found] .card, .sol-pile .card:last-child')]
      for (const element of overlapped(box, targets)) {
        const to = destination(element)
        if (!to) continue
        remember()
        if (move(run, from, to)) {
          sfx(run.won ? 'fanfare' : 'place')
          return settle()
        }
        history.pop()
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
    if ('draw' in next) {
      board.querySelector('[data-stock]')!.classList.add('hinted')
      return
    }
    const cards = (spot: Spot): Element[] => {
      if (spot.zone === 'waste') return [...board.querySelectorAll('.waste .card:last-child')]
      if (spot.zone === 'foundation') return [...board.querySelectorAll(`[data-found="${spot.pile}"] .card`)]
      return [...board.querySelectorAll(`[data-pile="${spot.pile}"] .card`)]
    }
    const source = next.from.zone === 'tableau' ? cards(next.from).slice(next.from.index) : cards(next.from)
    for (const element of [...source, ...cards(next.to).slice(-1)]) element.classList.add('hinted')
  }

  shell.get('[data-draw]').onclick = () => {
    if (!shell.playing()) return
    // Changing the rule starts over, so a game in progress asks first.
    if (run.moves && !confirmDraw) {
      confirmDraw = window.setTimeout(() => {
        confirmDraw = 0
        paint()
      }, 3000)
      paint()
      return
    }
    window.clearTimeout(confirmDraw)
    confirmDraw = 0
    sfx('flip')
    previousBest = record
    deal(run.draw === 1 ? 3 : 1)
  }

  shell.get('[data-auto]').onclick = autoFinish
  shell.get('[data-end]').onclick = () => {
    if (!shell.playing()) return
    run.over = true
    persist()
    shell.showMenu()
  }

  function persist() {
    record = saveSolitaire(run)
  }

  const timer = window.setInterval(() => {
    if (!shell.playing() || !run.moves) return
    run.time = (run.time ?? 0) + 1
    shell.get('[data-time]').textContent = clock(run.time)
  }, 1000)
  window.addEventListener('resize', paint)
  shell.onDestroy(() => {
    window.clearInterval(timer)
    window.clearTimeout(confirmDraw)
    window.removeEventListener('resize', paint)
  })

  repaint()
  shell.start()
  return shell
}
