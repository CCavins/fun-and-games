import { icon } from '../icons.ts'
import { buzz, comboNote, sfx } from '../game/audio.ts'
import { mountShell } from '../shell.ts'
import { COLS, ROWS, STONE, colorOf, group, markOf, plan, pop, startRun, type Popped } from './game.ts'
import { loadPop, savePop } from './storage.ts'
import padSheet from './pads.webp'
import './play.css'

const TONES = ['#7d8794', '#ff6d8a', '#58b7f5', '#ffd84d', '#5fce8b', '#b28cff']
const NAMES = ['Blocked', 'Rose', 'Sky', 'Sun', 'Leaf', 'Violet']
const HINT = 'Pop six or more to make a special pad.'

export function mountPop(root: HTMLElement) {
  const loaded = loadPop()
  let run = loaded.saved ?? startRun()
  let record = loaded.best
  let previousBest = loaded.best
  let busy = 0

  const shell = mountShell(root, {
    id: 'pop',
    name: 'Pond Pop',
    body: `
      <div class="hud-row pop-stats">
        <span>${icon('trophy')} <b data-best></b></span>
        <strong data-score></strong>
        <span><b data-pops></b> pops left</span>
      </div>
      <div class="pop-goal"><span data-level></span><i><b data-bar></b></i><span data-goal></span></div>
      <div class="pond">
        <div class="fit"><div class="pop-board sized" role="group" aria-label="Lily pads. Tap a group of three or more."></div></div>
        <p class="hint">${HINT}</p>
      </div>`,
    isOver: () => run.over,
    score: () => run.score,
    previousBest: () => previousBest,
    summary: () => `${run.score.toLocaleString()} points · Level ${run.level} · Best ${record.toLocaleString()}`,
    overTitle: () => 'Out of pops',
    save: persist,
    onPause() {
      window.clearTimeout(busy)
      busy = 0
      pads.forEach(pad => pad.classList.remove('chosen', 'popping'))
    },
    restart() {
      previousBest = record
      run = startRun()
      shell.get('.hint').textContent = HINT
      persist()
      paint()
    },
    onKey(event) {
      const move = ({ ArrowLeft: -1, ArrowRight: 1, ArrowUp: -COLS, ArrowDown: COLS } as Record<string, number>)[event.key]
      if (!move) return
      event.preventDefault()
      const at = pads.indexOf(document.activeElement as HTMLButtonElement)
      const sameRow = Math.floor((at + move) / COLS) === Math.floor(at / COLS)
      if (at < 0) pads[0].focus()
      else if (Math.abs(move) > 1 || sameRow) pads[at + move]?.focus()
    },
  })

  // Pads are built once and recolored, so focus and animation survive a move.
  const board = shell.get('.pop-board')
  board.style.setProperty('--pads', `url(${padSheet})`)
  board.style.setProperty('--cols', String(COLS))
  board.innerHTML = run.cells.map((_, i) => `<button class="lily" data-cell="${i}"></button>`).join('')
  const pads = [...board.querySelectorAll<HTMLButtonElement>('.lily')]

  function paint() {
    run.cells.forEach((cell, i) => {
      const color = colorOf(cell)
      const mark = markOf(cell)
      pads[i].dataset.mark = mark
      pads[i].dataset.color = String(color)
      pads[i].classList.toggle('blocked', cell === STONE)
      pads[i].classList.remove('chosen', 'popping')
      pads[i].style.setProperty('--tone', TONES[color])
      pads[i].ariaLabel = `${NAMES[color]} pad${mark === 'row' ? ', clears its row' : mark === 'color' ? ', clears its color' : ''}, row ${Math.floor(i / COLS) + 1}, column ${(i % COLS) + 1}`
    })
  }

  function persist() {
    record = savePop(run).best
    shell.get('[data-score]').textContent = run.score.toLocaleString()
    shell.get('[data-best]').textContent = record.toLocaleString()
    const { target } = plan(run.level)
    shell.get('[data-pops]').textContent = String(run.left)
    shell.get('.pop-stats').classList.toggle('low', run.left <= 3)
    shell.get('[data-level]').textContent = `Level ${run.level}`
    shell.get('[data-goal]').textContent = `${run.progress.toLocaleString()} / ${target.toLocaleString()}`
    shell.get('[data-bar]').style.width = `${Math.min(100, run.progress / target * 100)}%`
  }

  /** Drop every pad from where it was, with new pads falling in from above. */
  function animateFall(removed: number[]) {
    if (shell.reduce) return
    const gone = new Set(removed)
    for (let x = 0; x < COLS; x++) {
      const sources: number[] = []
      for (let y = ROWS - 1; y >= 0; y--) if (!gone.has(y * COLS + x)) sources.push(y)
      for (let i = 0; i < ROWS; i++) {
        const y = ROWS - 1 - i
        const fall = y - (sources[i] ?? sources.length - 1 - i)
        if (!fall) continue
        pads[y * COLS + x].animate(
          [{ translate: `0 ${-fall * 112}%` }, { translate: '0 0', offset: 0.75 }, { translate: '0 -7%', offset: 0.88 }, { translate: '0 0' }],
          { duration: 220 + fall * 45, easing: 'ease-in' },
        )
      }
    }
  }

  function dealIn() {
    if (shell.reduce) return
    pads.forEach((pad, i) => pad.animate([{ translate: '0 -120%', opacity: 0 }, { translate: '0 0', opacity: 1 }],
      { duration: 320, delay: (ROWS - Math.floor(i / COLS)) * 28, fill: 'backwards', easing: 'ease-out' }))
  }

  function banner(text: string, big = false) {
    const floater = document.createElement('div')
    floater.className = big ? 'pop-float big' : 'pop-float'
    floater.textContent = text
    shell.get('.pond').append(floater)
    window.setTimeout(() => floater.remove(), big ? 1300 : 620)
  }

  function announce(result: Popped) {
    if (result.cleared) {
      sfx('fanfare')
      banner(`Level ${run.level - 1} clear!${result.bonus ? ` +${result.bonus}` : ''}`, true)
      return run.level === 3 ? 'Stones block the pond. Pop beside one to break it.' : run.level === 4 ? 'A fifth color joins the pond.' : `Level ${run.level}. The target goes up.`
    }
    if (result.shuffled) return 'No groups left, so the pond was shuffled.'
    if (result.made === 'row') return 'Row pad! Pop it to clear its whole row.'
    if (result.made === 'color') return 'Color pad! Pop it to clear its color.'
    return HINT
  }

  function choose(index: number) {
    if (busy || !shell.playing()) return
    const found = group(run.cells, index)
    if (found.length < 3) {
      sfx('deny')
      shell.get('.hint').textContent = 'That group is too small. Tap three or more matching pads.'
      return
    }
    found.forEach(cell => pads[cell].classList.add('chosen'))
    const finish = () => {
      busy = 0
      const result = pop(run, index)
      run = result.run
      comboNote(found.length - 3)
      if (result.made) sfx('power')
      else if (result.removed.length > found.length + 3) sfx('boom')
      buzz(Math.min(40, found.length * 4))
      paint()
      if (result.cleared || result.shuffled) dealIn()
      else animateFall(result.removed)
      persist()
      banner(`+${result.gained}`)
      shell.say(`Popped ${result.removed.length} for ${result.gained}. Score ${run.score}.`)
      shell.get('.hint').textContent = announce(result)
      if (run.over) shell.showMenu()
    }
    if (shell.reduce) return finish()
    busy = window.setTimeout(() => {
      found.forEach(cell => pads[cell].classList.add('popping'))
      busy = window.setTimeout(finish, 150)
    }, 70)
  }

  board.onclick = event => {
    const button = (event.target as HTMLElement).closest<HTMLButtonElement>('[data-cell]')
    if (button) choose(Number(button.dataset.cell))
  }
  shell.onDestroy(() => window.clearTimeout(busy))
  paint()
  persist()
  shell.start()
  return shell
}
