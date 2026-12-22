import { buzz, chime, sfx } from '../game/audio.ts'
import { mountShell } from '../shell.ts'
import { beat, extend, isReverse, padsAt, startRun, tap } from './game.ts'
import { loadEcho, saveEcho } from './storage.ts'
import './play.css'

const TONES = ['#ff6d8a', '#6ec8ff', '#ffe066', '#7ddea2', '#b28cff', '#ffb14a']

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
        <div class="echo-board" role="group" aria-label="Chimes">
          ${TONES.map((tone, pad) => `<button class="chime" data-pad="${pad}" style="--tone:${tone}" aria-label="Chime ${pad + 1}"></button>`).join('')}
        </div>
        <p class="hint"></p>
        <button class="replay" type="button">Hear it again</button>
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
      if (event.repeat || !(pad >= 0 && pad < padsAt(run.round))) return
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
    const reverse = isReverse(run.round)
    const count = padsAt(run.round)
    shell.get('.echo-board').dataset.pads = String(count)
    pads.forEach((pad, i) => { pad.hidden = i >= count })
    shell.main.classList.toggle('reverse', reverse)
    shell.get('.hint').textContent = watching
      ? reverse ? 'Reverse round! Remember it backward.' : 'Watch and listen.'
      : `${reverse ? 'Play it backward' : 'Your turn'} · ${run.step} of ${run.sequence.length}`
    const replay = shell.get<HTMLButtonElement>('.replay')
    replay.disabled = watching || !run.replay || run.over
    replay.textContent = run.replay ? 'Hear it again (1 left)' : 'Replay used'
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
    const tempo = beat(run.round)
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
        timer = window.setTimeout(flash, tempo * 0.35)
      }, tempo * 0.65)
    }
    timer = window.setTimeout(flash, 650)
  }

  function flashNews(text: string) {
    const note = document.createElement('div')
    note.className = 'echo-news'
    note.textContent = text
    shell.get('.chimes').append(note)
    window.setTimeout(() => note.remove(), 1100)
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
      const before = run
      run = extend(run)
      const news = padsAt(run.round) > padsAt(before.round) ? 'A new chime joins!'
        : isReverse(run.round) ? 'Reverse round!' : run.lives > before.lives ? '+1 life' : isReverse(before.round) ? 'Double points!' : ''
      if (news) flashNews(news)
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
  shell.get('.replay').onclick = () => {
    if (watching || !run.replay || !shell.playing()) return
    run = { ...run, replay: false, step: 0 }
    persist()
    playSequence()
  }
  shell.onDestroy(stop)
  hud()
  shell.start()
  return shell
}
