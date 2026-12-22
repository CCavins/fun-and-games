import { icon } from '../icons.ts'
import { buzz, comboNote, sfx } from '../game/audio.ts'
import { mountShell } from '../shell.ts'
import { COLS, ROWS, group, pop, startRun } from './game.ts'
import { loadPop, savePop } from './storage.ts'
import './play.css'

const TONES = ['', '#ff6d8a', '#6ec8ff', '#ffe066', '#7ddea2']
const NAMES = ['', 'Rose', 'Sky', 'Sun', 'Leaf']
const HINT = 'Tap a group of three or more matching pads.'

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
      <div class="pop-stats">
        <span>${icon('trophy')} <b data-best></b></span>
        <strong data-score></strong>
        <span>Pops <b data-pops></b></span>
      </div>
      <div class="pond">
        <div class="pop-board" role="group" aria-label="Lily pads. Tap a group of three or more."></div>
        <p class="hint">${HINT}</p>
      </div>`,
    isOver: () => run.over,
    score: () => run.score,
    previousBest: () => previousBest,
    summary: () => `${run.score.toLocaleString()} points · ${run.pops} pops · Best ${record.toLocaleString()}`,
    overTitle: () => 'No moves left',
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
  board.style.setProperty('--cols', String(COLS))
  board.innerHTML = run.cells.map((_, i) => `<button class="lily" data-cell="${i}"></button>`).join('')
  const pads = [...board.querySelectorAll<HTMLButtonElement>('.lily')]

  function paint() {
    run.cells.forEach((color, i) => {
      pads[i].classList.remove('chosen', 'popping')
      pads[i].style.setProperty('--tone', TONES[color])
      pads[i].ariaLabel = `${NAMES[color]} pad, row ${Math.floor(i / COLS) + 1}, column ${(i % COLS) + 1}`
    })
  }

  function persist() {
    record = savePop(run).best
    shell.get('[data-score]').textContent = run.score.toLocaleString()
    shell.get('[data-best]').textContent = record.toLocaleString()
    shell.get('[data-pops]').textContent = String(run.pops)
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
      if (found.length >= 6) sfx('power')
      buzz(Math.min(40, found.length * 4))
      paint()
      animateFall(found)
      persist()
      const floater = document.createElement('div')
      floater.className = 'pop-float'
      floater.textContent = `+${result.gained}`
      shell.get('.pond').append(floater)
      window.setTimeout(() => floater.remove(), 620)
      shell.say(`Popped ${result.removed} for ${result.gained}. Score ${run.score}.`)
      shell.get('.hint').textContent = HINT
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
