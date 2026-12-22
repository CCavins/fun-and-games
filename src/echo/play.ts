import { buzz, chime, sfx } from '../game/audio.ts'
import { mountShell } from '../shell.ts'
import { PADS, extend, startRun, tap } from './game.ts'
import { loadEcho, saveEcho } from './storage.ts'
import './play.css'

const TONES = ['#ff6d8a', '#6ec8ff', '#ffe066', '#7ddea2']

export function mountEcho(root: HTMLElement) {
  const loaded = loadEcho()
  let run = loaded.saved ?? startRun()
  let record = loaded.best
  let previousBest = loaded.best
  let watching = true
  let timer = 0
  let glow = 0

  const shell = mountShell(root, {
    id: 'echo',
    name: 'Echo Chime',
    body: `
      <div class="echo-stats">
        <span class="hearts"></span>
        <strong data-score></strong>
        <span>Round <b data-round></b></span>
      </div>
      <div class="chimes">
        <div class="echo-board" role="group" aria-label="Four chimes">
          ${TONES.map((tone, pad) => `<button class="chime" data-pad="${pad}" style="--tone:${tone}" aria-label="Chime ${pad + 1}"></button>`).join('')}
        </div>
        <p class="hint">Watch the chimes, then repeat the pattern.</p>
      </div>`,
    isOver: () => run.over,
    score: () => run.score,
    previousBest: () => previousBest,
    summary: () => `${run.score.toLocaleString()} points · Round ${run.round} · Best ${record.toLocaleString()}`,
    save: persist,
    onPause() {
      stop()
      if (!run.over) run = { ...run, step: 0 }
    },
    onResume: playSequence,
    restart() {
      previousBest = record
      run = startRun()
      persist()
    },
    onKey(event) {
      const pad = Number(event.key) - 1
      if (event.repeat || !(pad >= 0 && pad < PADS)) return
      event.preventDefault()
      choose(pad)
    },
  })
  const pads = [...shell.main.querySelectorAll<HTMLButtonElement>('.chime')]

  function light(pad: number) {
    pads.forEach((button, i) => button.classList.toggle('lit', i === pad))
  }

  function hud() {
    shell.get('[data-score]').textContent = run.score.toLocaleString()
    shell.get('[data-round]').textContent = String(run.round)
    shell.hearts(run.lives)
    shell.get('.hint').textContent = watching ? 'Watch and listen.' : `Your turn · ${run.step} of ${run.sequence.length}`
    shell.main.classList.toggle('watching', watching)
  }

  function persist() {
    record = saveEcho(run).best
    hud()
  }

  function stop() {
    window.clearTimeout(timer)
    window.clearTimeout(glow)
    timer = 0
    light(-1)
  }

  function playSequence() {
    stop()
    watching = true
    hud()
    let index = 0
    const beat = Math.max(320, 640 - run.round * 18)
    const flash = () => {
      if (index >= run.sequence.length) {
        watching = false
        hud()
        return
      }
      const pad = run.sequence[index++]
      light(pad)
      chime(pad)
      timer = window.setTimeout(() => {
        light(-1)
        timer = window.setTimeout(flash, beat * 0.35)
      }, beat * 0.65)
    }
    timer = window.setTimeout(flash, 650)
  }

  function choose(pad: number) {
    if (watching || !shell.playing()) return
    const result = tap(run, pad)
    if (result.event === 'ignore') return
    run = result.run
    light(pad)
    window.clearTimeout(glow)
    glow = window.setTimeout(() => light(-1), 240)
    if (result.event === 'miss') {
      watching = true
      sfx('hurt')
      buzz(70)
      persist()
      shell.say(`Wrong chime. ${run.lives} lives left.`)
      if (run.over) shell.showMenu()
      else timer = window.setTimeout(playSequence, 600)
      return
    }
    chime(pad)
    if (result.event === 'round') {
      watching = true
      run = extend(run)
      persist()
      shell.say(`Round ${run.round - 1} cleared.`)
      timer = window.setTimeout(() => {
        sfx('perfect')
        playSequence()
      }, 380)
      return
    }
    hud()
  }

  for (const [pad, button] of pads.entries()) {
    button.onpointerdown = event => { if (event.isPrimary) choose(pad) }
    button.onclick = event => { if (event.detail === 0) choose(pad) }
  }
  shell.onDestroy(stop)
  hud()
  shell.start()
  return shell
}
