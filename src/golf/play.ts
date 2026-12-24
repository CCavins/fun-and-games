import { sfx } from '../game/audio.ts'
import { cardButton } from '../cards/deck.ts'
import { glide, shower } from '../cards/motion.ts'
import { mountShell } from '../shell.ts'
import backUrl from '../cards/back.webp'
import feltUrl from '../cards/felt.webp'
import { draw, HOLES, left, nextHole, PAR, play, playable, startRun, total, type Run } from './game.ts'
import { loadGolf, saveGolf } from './storage.ts'
import '../cards/cards.css'
import '../cards/table.css'
import './play.css'

const toPar = (strokes: number) => strokes === 0 ? 'Even' : strokes > 0 ? `+${strokes}` : String(strokes)

export function mountGolf(root: HTMLElement) {
  const loaded = loadGolf()
  let run = loaded.saved ?? startRun()
  let record = loaded.best
  let previousBest = loaded.best
  const history: Run[] = []

  const shell = mountShell(root, {
    id: 'golf',
    name: 'Card Golf',
    body: `
      <div class="hud-row table-stats"><span data-hole></span><strong data-score></strong><span data-left></span></div>
      <ol class="card-score" data-card-score aria-label="Scorecard"></ol>
      <div class="felt" data-board></div>
      <div class="table-tools">
        <button data-undo>Undo</button>
        <button data-hint>Hint</button>
      </div>`,
    isOver: () => run.over,
    score: () => run.score,
    previousBest: () => previousBest,
    overTitle: () => run.won ? 'Under par!' : 'Course complete',
    summary: () => `${run.score.toLocaleString()} points · ${run.strokes.length ? `${total(run)} strokes, par ${PAR * run.strokes.length}` : `Hole ${run.hole}`} · Best ${record.toLocaleString()}`,
    save: persist,
    restart() {
      previousBest = record
      run = startRun()
      history.length = 0
      persist()
      board.innerHTML = ''
      repaint()
    },
  })
  shell.main.classList.add('table-game')
  shell.main.style.setProperty('--felt', `url(${feltUrl})`)
  shell.main.style.setProperty('--card-back', `url(${backUrl})`)
  const board = shell.get('[data-board]')

  function repaint() {
    glide(board, paint, { reduce: shell.reduce, from: '[data-stock]', stagger: board.childElementCount ? 0 : 14 })
  }

  function paint() {
    const ready = new Set(run.done ? [] : playable(run))
    const last = run.strokes[run.strokes.length - 1] ?? 0
    board.innerHTML = `
      <div class="golf-table">${run.columns.map((column, i) => `
        <div class="golf-col" data-col="${i}">${column.map((card, row) => cardButton(card, ready.has(i) && row === column.length - 1 ? 'free' : '').replace('<button ', `<button style="--row:${row}" `)).join('') || '<span class="card slot"></span>'}</div>`).join('')}</div>
      <div class="golf-foot">
        <button class="card ${run.stock.length ? 'back' : 'slot'}" data-stock aria-label="Draw a card, ${run.stock.length} left">${run.stock.length ? `<span class="count">${run.stock.length}</span>` : ''}</button>
        ${cardButton(run.waste[run.waste.length - 1]!)}
      </div>
      ${run.done && !run.over ? `<div class="round-end">
        <h3>${left(run) ? last <= PAR ? 'Nice hole' : 'Hole over' : 'Table cleared!'}</h3>
        <p>Hole ${run.hole}: ${last} ${Math.abs(last) === 1 ? 'stroke' : 'strokes'}, ${toPar(last - PAR)} to par</p>
        <button data-next>Next hole</button>
      </div>` : ''}`
    shell.get('[data-card-score]').innerHTML = Array.from({ length: HOLES }, (_, i) => {
      const strokes = run.strokes[i]
      const kind = strokes === undefined ? i === run.hole - 1 ? 'now' : '' : strokes < PAR ? 'under' : strokes > PAR ? 'over' : 'even'
      return `<li class="${kind}"><small>${i + 1}</small><b>${strokes ?? '·'}</b></li>`
    }).join('')
    shell.get('[data-score]').textContent = run.score.toLocaleString()
    shell.get('[data-hole]').textContent = `Par ${PAR}`
    shell.get('[data-left]').textContent = `${left(run)} cards`
  }

  function act(change: () => boolean, sound: 'place' | 'flip') {
    const before = structuredClone(run)
    if (!change()) return sfx('deny')
    history.push(before)
    const cleared = run.done && !left(run)
    sfx(cleared ? 'fanfare' : sound)
    // A finished hole goes on the card and stays there.
    if (run.done) history.length = 0
    persist()
    repaint()
    if (cleared) shower(shell.main, before.waste.slice(-8).map(card => cardButton(card)), shell.reduce)
    if (run.over) window.setTimeout(shell.showMenu, cleared && !shell.reduce ? 2200 : 900)
  }

  board.onclick = event => {
    if (!shell.playing()) return
    const target = event.target as HTMLElement
    if (target.closest('[data-next]')) {
      nextHole(run)
      sfx('flip')
      persist()
      board.innerHTML = ''
      return repaint()
    }
    if (target.closest('[data-stock]')) return act(() => draw(run), 'flip')
    const column = target.closest<HTMLElement>('[data-col]')
    if (column) act(() => play(run, Number(column.dataset.col)), 'place')
  }

  shell.get('[data-undo]').onclick = () => {
    if (!shell.playing()) return
    const last = history.pop()
    if (!last) return sfx('deny')
    run = last
    sfx('flip')
    persist()
    repaint()
  }

  shell.get('[data-hint]').onclick = () => {
    if (!shell.playing() || run.done) return
    paint()
    // The longest column is usually the one worth thinning first.
    const best = playable(run).sort((a, b) => run.columns[b]!.length - run.columns[a]!.length)[0]
    const target = best === undefined ? board.querySelector('[data-stock]') : board.querySelector(`[data-col="${best}"] .card:last-child`)
    target?.classList.add('hinted')
    sfx('flip')
  }

  function persist() {
    record = saveGolf(run)
  }

  repaint()
  shell.start()
  return shell
}
