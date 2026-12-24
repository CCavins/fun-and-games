import { icon } from '../icons.ts'
import { buzz, drum, sfx, sing } from '../game/audio.ts'
import { mountShell } from '../shell.ts'
import {
  GROOVE, PADS, VERSES, advance, beatOf, expected, gapBefore, startRun, swapSeats, tap, twistOf, type Twist,
} from './game.ts'
import { loadEcho, saveEcho } from './storage.ts'
import singersUrl from './singers.webp'
import venue0 from './venue0.webp'
import venue1 from './venue1.webp'
import venue2 from './venue2.webp'
import './play.css'

const NAMES = ['Frog', 'Fox', 'Bluebird', 'Piglet', 'Duckling', 'Bat']
const COLORS = ['#7ee05a', '#ff9a4a', '#5cc2ff', '#ff9ec4', '#ffd93d', '#b78bff']
const VENUES = [venue0, venue1, venue2]
const PLACES = ['Forest clearing', 'Sunset beach', 'Snowy village']
const TWISTS: Record<Twist, [title: string, text: string]> = {
  plain: ['Warm-up', 'Listen, then tap the singers in the same order'],
  duet: ['Duets', 'Two sing at once? Tap them both'],
  swap: ['Musical chairs', 'They change places. Follow the singer, not the spot'],
  backward: ['Backward', 'Echo the tune from the last note to the first'],
  dark: ['Lights out', 'Listen closely, it’s dark on stage'],
}

export async function mountEcho(root: HTMLElement) {
  await Promise.all([singersUrl, ...VENUES].map(url => { const image = new Image(); image.src = url; return image.decode().catch(() => {}) }))
  const loaded = loadEcho()
  let run = loaded.saved ?? startRun()
  let record = loaded.best
  let previousBest = loaded.best
  let phase: 'card' | 'listen' | 'yours' | 'wait' = 'wait'
  let clock = 0
  /** Things due to happen, in game time, so a pause holds them all. */
  let agenda: { at: number; act: () => void }[] = []
  /** When the last echoed note was tapped. */
  let tapped = 0
  let beatAt = 0
  let beats = 0
  let shownSong = 0
  let carded = 0

  const shell = mountShell(root, {
    id: 'echo',
    name: 'Echo Chime',
    body: `
      <div class="venue" aria-hidden="true"></div>
      <div class="hud-row echo-stats">
        <span class="hearts"></span>
        <strong data-score></strong>
        <span>${icon('trophy')} <b data-best></b></span>
      </div>
      <div class="echo-song"><span data-song></span><span class="verses" data-verses></span></div>
      <ol class="tune" aria-hidden="true"></ol>
      <p class="turn" data-turn></p>
      <div class="band" role="group" aria-label="Singers">
        ${NAMES.map((name, pad) => `<button class="singer" type="button" data-pad="${pad}" style="--tone:${COLORS[pad]};--row:${pad * 20}%;--lag:${pad * -0.13}s"><i class="spot"></i><i class="pic"></i><kbd aria-hidden="true"></kbd><span class="sr-only">${name}</span></button>`).join('')}
        <div class="song-card" hidden></div>
      </div>
      <div class="echo-foot">
        <div class="groove" aria-hidden="true"><span>In time</span><i><b></b></i></div>
        <button class="replay" type="button">${icon('sound')}<span></span></button>
      </div>`,
    isOver: () => run.over,
    score: () => run.score,
    previousBest: () => previousBest,
    overTitle: () => 'The show’s over',
    summary: () => `${run.score.toLocaleString()} points · Song ${run.song}, verse ${run.verse + 1} · Best ${record.toLocaleString()}`,
    save: persist,
    onPause() {
      hush()
      run.step = 0
      run.held = []
    },
    onResume: begin,
    restart() {
      previousBest = record
      run = startRun()
      carded = 0
      hush()
      persist()
    },
    onKey(event) {
      const seat = Number(event.key) - 1
      if (event.repeat || !(seat >= 0 && seat < run.seats.length)) return
      event.preventDefault()
      choose(run.seats[seat])
    },
  })
  const { get, reduce } = shell
  const singers = [...shell.main.querySelectorAll<HTMLButtonElement>('.singer')]
  const band = get('.band')
  const card = get('.song-card')
  const tune = get('.tune')
  const replay = get<HTMLButtonElement>('.replay')

  const later = (seconds: number, act: () => void) => { agenda.push({ at: clock + seconds, act }) }
  function hush() {
    agenda = []
    phase = 'wait'
    card.hidden = true
    singers.forEach(singer => singer.classList.remove('sing', 'wince', 'cheer'))
  }

  /** Stand the singers in two rows, or three on a tall screen with a full band. */
  function arrange() {
    const count = run.seats.length
    const wide = band.clientWidth > band.clientHeight * 1.05
    const columns = count <= 4 ? wide ? 4 : 2 : wide ? count : band.clientHeight > band.clientWidth * 1.12 ? 2 : 3
    const rows = Math.ceil(count / columns)
    const size = Math.min(band.clientWidth / columns, band.clientHeight / rows * 1.04, 210)
    run.seats.forEach((pad, seat) => {
      const row = Math.floor(seat / columns)
      const inRow = Math.min(columns, count - row * columns)
      const x = (seat % columns + 0.5 - inRow / 2) * Math.min(size * 1.12, band.clientWidth / columns)
      const y = (row + 0.5 - rows / 2) * Math.min(size * 1.05, band.clientHeight / rows)
      const { style } = singers[pad]
      style.setProperty('--size', `${size}px`)
      style.setProperty('--x', `${x}px`)
      style.setProperty('--y', `${y}px`)
      style.zIndex = String(row + 1)
      singers[pad].querySelector('kbd')!.textContent = String(seat + 1)
    })
    singers.forEach((singer, pad) => { singer.hidden = !run.seats.includes(pad) })
  }

  function hud() {
    const twist = twistOf(run.song)
    get('[data-score]').textContent = run.score.toLocaleString()
    get('[data-best]').textContent = record.toLocaleString()
    shell.hearts(run.lives)
    get('[data-song]').textContent = `Song ${run.song} · ${TWISTS[twist][0]}`
    get('[data-verses]').innerHTML = Array.from({ length: VERSES }, (_, i) => `<i class="${i < run.verse ? 'done' : i === run.verse ? 'now' : ''}"></i>`).join('')
    get('[data-verses]').ariaLabel = `Verse ${run.verse + 1} of ${VERSES}`
    const { classList, style } = shell.main
    classList.toggle('dark', twist === 'dark' && phase !== 'card')
    classList.toggle('listening', phase === 'listen')
    classList.toggle('yours', phase === 'yours')
    classList.toggle('grooving', run.groove >= GROOVE)
    style.setProperty('--beat', `${beatOf(run.song)}s`)
    const turn = get('[data-turn]')
    turn.textContent = phase === 'listen' ? twist === 'backward' ? 'Listen… you’ll sing it backward' : 'Listen…'
      : phase === 'yours' ? run.held.length ? 'And who else?' : twist === 'backward' ? 'Your turn, backward!' : 'Your turn!' : ''
    get('.groove b').style.width = `${Math.min(1, run.groove / GROOVE) * 100}%`
    get('.groove span').textContent = run.groove >= GROOVE ? 'In the groove! ×2' : 'In time'
    replay.disabled = phase !== 'yours' || !run.replay
    replay.querySelector('span')!.textContent = run.replay ? 'Listen again' : 'Used this song'
    if (shownSong !== run.song) {
      shownSong = run.song
      get('.venue').style.backgroundImage = `url("${VENUES[(run.song - 1) % VENUES.length]}")`
      if (document.body.dataset.backdrop === 'echo') document.body.style.setProperty('--backdrop', `url("${VENUES[(run.song - 1) % VENUES.length]}")`)
      arrange()
    }
  }

  /** One dot per note. Short notes sit closer together. */
  function drawTune(lit = -1) {
    const backward = twistOf(run.song) === 'backward'
    const mine = phase === 'yours' || phase === 'wait'
    tune.innerHTML = run.phrase.map((note, i) => {
      const done = mine && (backward ? i >= run.phrase.length - run.step : i < run.step)
      const next = phase === 'yours' && i === (backward ? run.phrase.length - 1 - run.step : run.step)
      const color = (at: number) => COLORS[note.pads[at] ?? note.pads[0]]
      return `<li class="${note.beats < 1 ? 'short ' : ''}${note.pads.length > 1 ? 'two ' : ''}${done ? 'done ' : ''}${next ? 'next ' : ''}${i === lit ? 'lit' : ''}" style="--a:${color(0)};--b:${color(1)}"></li>`
    }).join('')
  }

  function voice(pad: number, long = 0.42) {
    sing(pad, long)
    const singer = singers[pad]
    singer.classList.remove('wince', 'sing')
    void singer.offsetWidth
    singer.classList.add('sing')
    const mark = document.createElement('b')
    mark.className = 'note'
    mark.textContent = Math.random() < 0.5 ? '♪' : '♫'
    mark.style.setProperty('--drift', `${Math.round(Math.random() * 60 - 30)}px`)
    singer.append(mark)
    window.setTimeout(() => mark.remove(), 900)
    later(Math.min(0.36, beatOf(run.song) * 0.72), () => singer.classList.remove('sing'))
  }

  function begin() {
    if (run.over) return
    if (carded === run.song) return listen(0.5)
    carded = run.song
    phase = 'card'
    const [title, text] = TWISTS[twistOf(run.song)]
    card.innerHTML = `<small>Song ${run.song} · ${PLACES[(run.song - 1) % PLACES.length]}</small><b>${title}</b><span>${text}</span>`
    card.hidden = false
    tune.innerHTML = ''
    hud()
    shell.say(`Song ${run.song}. ${title}. ${text}.`)
    later(2.3, () => {
      card.hidden = true
      listen(0.35)
    })
  }

  function listen(wait: number) {
    phase = 'listen'
    run.step = 0
    run.held = []
    hud()
    drawTune()
    const beat = beatOf(run.song)
    beatAt = clock + wait
    beats = 0
    let at = wait
    run.phrase.forEach((note, i) => {
      later(at, () => {
        drawTune(i)
        note.pads.forEach(pad => voice(pad, note.beats < 1 ? 0.24 : 0.42))
      })
      at += note.beats * beat
    })
    later(at, () => {
      if (twistOf(run.song) !== 'swap') return yours()
      phase = 'wait'
      get('[data-turn]').textContent = 'Swap!'
      swapSeats(run)
      arrange()
      sfx('slide')
      later(reduce ? 0.3 : 0.65, yours)
    })
  }

  function yours() {
    phase = 'yours'
    hud()
    drawTune()
    shell.say('Your turn.')
  }

  function float(pad: number, text: string, kind: string) {
    const box = document.createElement('b')
    box.className = `tag-up ${kind}`
    box.textContent = text
    singers[pad].append(box)
    window.setTimeout(() => box.remove(), 700)
  }

  function shout(text: string, small = '') {
    const box = document.createElement('div')
    box.className = 'shout'
    box.innerHTML = `${text}${small ? `<small>${small}</small>` : ''}`
    band.append(box)
    window.setTimeout(() => box.remove(), 1300)
  }

  function confetti() {
    if (reduce) return
    for (let i = 0; i < 36; i++) {
      const bit = document.createElement('i')
      bit.className = 'confetti'
      bit.style.cssText = `left:${Math.random() * 100}%;background:${COLORS[i % PADS]};--fall:${1.2 + Math.random() * 1.1}s;--wait:${Math.random() * 0.5}s;--spin:${Math.round(Math.random() * 900 - 450)}deg`
      band.append(bit)
      window.setTimeout(() => bit.remove(), 3000)
    }
  }

  function choose(pad: number) {
    if (phase !== 'yours' || !shell.playing()) return
    const gap = gapBefore(run) * beatOf(run.song)
    const inTime = gap > 0 && Math.abs(clock - tapped - gap) < Math.max(0.13, gap * 0.3)
    const first = !run.held.length
    const right = expected(run).pads
    const groove = run.groove
    const { event, gained } = tap(run, pad, inTime)
    if (event === 'ignore') return
    if (event === 'miss') return miss(pad, right)
    voice(pad)
    if (first) {
      tapped = clock
      // The band follows the player's lead.
      beatAt = clock + beatOf(run.song)
      if (gap && inTime) float(pad, 'In time!', 'good')
      if (groove < GROOVE && run.groove >= GROOVE) {
        shout('In the groove!', 'Timing points doubled')
        sfx('power')
      }
    }
    if (event === 'verse' || event === 'song') return finish(event, gained)
    hud()
    drawTune()
  }

  function miss(pad: number, right: readonly number[]) {
    phase = 'wait'
    sfx('hurt')
    buzz(70)
    singers[pad].classList.add('wince')
    // Show who it should have been, so the mistake teaches something.
    right.forEach(who => singers[who].classList.add('should'))
    later(1.1, () => singers.forEach(singer => singer.classList.remove('wince', 'should')))
    persist()
    drawTune()
    get('[data-turn]').textContent = run.lives ? `It was the ${right.map(who => NAMES[who].toLowerCase()).join(' and ')}. −1 life` : 'No lives left'
    shell.say(`Wrong singer. It was the ${right.map(who => NAMES[who]).join(' and ')}. ${run.lives} lives left.`)
    if (run.over) later(1.2, shell.showMenu)
    else later(1.5, () => listen(0.3))
  }

  function finish(event: 'verse' | 'song', gained: number) {
    phase = 'wait'
    const { phrase, lives, song } = run
    run.step = phrase.length
    drawTune()
    if (event === 'verse') {
      advance(run)
      persist()
      later(0.35, () => {
        sfx('perfect')
        shout(['Lovely!', 'Bravo!', 'Encore!'][run.verse % 3], `+${gained}`)
        singers.forEach(singer => singer.classList.add('cheer'))
      })
      later(1.35, () => {
        singers.forEach(singer => singer.classList.remove('cheer'))
        listen(0.3)
      })
      return
    }
    // The whole band sings the finished song back before the next one.
    advance(run)
    const healed = run.lives > lives
    record = saveEcho(run).best
    get('[data-score]').textContent = run.score.toLocaleString()
    get('[data-verses]').querySelectorAll('i').forEach(dot => { dot.className = 'done' })
    shell.hearts(run.lives)
    shell.say(`Song ${song} complete.`)
    let at = 0.6
    later(0.4, () => {
      sfx('fanfare')
      shout('Song complete!', `+${gained}${healed ? ' · +1 life' : ''}`)
      confetti()
      singers.forEach(singer => singer.classList.add('cheer'))
    })
    at += 0.7
    const quick = Math.min(0.24, 2.6 / phrase.length)
    phrase.forEach((note, i) => {
      later(at, () => {
        note.pads.forEach(pad => voice(pad, 0.3))
        drum(i % 2 ? 'hat' : 'kick')
      })
      at += quick
    })
    later(at + 0.6, () => {
      singers.forEach(singer => singer.classList.remove('cheer'))
      begin()
    })
  }

  function persist() {
    record = saveEcho(run).best
    hud()
  }

  for (const [pad, button] of singers.entries()) {
    button.onpointerdown = event => { if (event.isPrimary && event.button === 0) choose(pad) }
    button.onclick = event => { if (event.detail === 0) choose(pad) }
  }
  replay.onclick = () => {
    if (phase !== 'yours' || !run.replay || !shell.playing()) return
    run.replay = false
    persist()
    listen(0.3)
  }

  shell.loop(dt => {
    clock += dt
    const due = agenda.filter(item => item.at <= clock).sort((a, b) => a.at - b.at)
    if (due.length) {
      agenda = agenda.filter(item => item.at > clock)
      due.forEach(item => item.act())
    }
    // The backing band fills out verse by verse.
    if ((phase === 'listen' || phase === 'yours') && clock >= beatAt) {
      if (phase === 'listen' || run.step) {
        drum(beats % 2 ? 'hat' : 'kick')
        if (run.verse > 0) drum('bass', Math.floor(beats / 2))
        if (run.verse > 1) later(beatOf(run.song) / 2, () => drum('hat'))
      }
      beats++
      beatAt += beatOf(run.song)
    }
  }, () => {})
  const watcher = new ResizeObserver(arrange)
  watcher.observe(band)
  shell.onDestroy(() => {
    watcher.disconnect()
    hush()
  })
  hud()
  shell.start()
  return shell
}
