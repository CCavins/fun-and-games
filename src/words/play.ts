import { icon } from '../icons.ts'
import { buzz, comboNote, sfx } from '../game/audio.ts'
import { Fx, ease } from '../fx.ts'
import { drawFrame, loadAtlas } from '../sprites.ts'
import { mountShell, sharpCanvas } from '../shell.ts'
import {
  COLS, ROWS, SPARE, WORDS, blast, hasWord, lettersNeeded, multiplier, play, shuffle, spell, startRun, touching, trace, unpack, wordOf, worth,
  type Tile,
} from './game.ts'
import { loadWords, saveWords } from './storage.ts'
import frames from './atlas.json'
import atlasUrl from './atlas.webp'
import listUrl from './words.txt?url'
import './play.css'

const W = 360
const VINE = 74
const PITCH = 71
const LEFT = (W - PITCH * (COLS - 1)) / 2
const TOP = VINE + 40
const H = TOP + PITCH * (ROWS - 1) + 42
const DISC = 65

const place = (cell: number) => ({ x: LEFT + (cell % COLS) * PITCH, y: TOP + Math.floor(cell / COLS) * PITCH })

async function loadList(): Promise<string[]> {
  const response = await fetch(listUrl)
  if (!response.ok) throw new Error(`Word list: ${response.status}`)
  return unpack(await response.text())
}

export async function mountWords(root: HTMLElement) {
  const [atlas, list] = await Promise.all([loadAtlas(atlasUrl, frames), loadList()])
  const loaded = loadWords()
  let run = loaded.saved ?? startRun(list)
  let record = loaded.best
  let previousBest = loaded.best
  let clock = 0
  let path: number[] = []
  let typed = ''
  let dragging = -1
  let pointer: { x: number; y: number } | null = null
  let climb = run.climbed / lettersNeeded(run.level)
  let mood: 'calm' | 'snap' | 'cheer' = 'calm'
  let moodTime = 0
  let wobble = 0
  /** What cost the last life, for the results screen. */
  let lost: 'thorn' | 'empty' = 'thorn'
  /** Where each tile is drawn, so it can fall into place. */
  const spots = new Map<number, { x: number; y: number }>()

  const shell = mountShell(root, {
    id: 'words',
    name: 'Word Vine',
    body: `
      <div class="hud-row words-stats">
        <span class="hearts"></span>
        <strong data-score></strong>
        <span>${icon('trophy')} <b data-best></b></span>
      </div>
      <p class="words-now" data-now aria-live="off"></p>
      <div class="fit">
        <canvas tabindex="0" aria-label="Letter board. Drag across touching letters to spell a word, or type it and press Enter."></canvas>
      </div>
      <div class="words-foot">
        <span data-level></span>
        <span class="words-left" data-left></span>
        <button type="button" data-shuffle>${icon('shuffle')} Shuffle <b></b></button>
      </div>`,
    isOver: () => run.over,
    score: () => run.score,
    previousBest: () => previousBest,
    overTitle: () => lost === 'empty' ? 'Out of words' : 'The thorns won',
    summary: () => `${run.score.toLocaleString()} points · ${run.words} words · Level ${run.level}${run.longest ? ` · Longest “${run.longest}”` : ''} · Best ${record.toLocaleString()}`,
    save: persist,
    onPause: drop,
    restart() {
      previousBest = record
      run = startRun(list)
      climb = 0
      fx.clear()
      spots.clear()
      drop()
      persist()
    },
    onKey(event) {
      if ((event.target as Element).closest?.('button') && (event.key === 'Enter' || event.key === ' ')) return
      if (event.key === 'Enter') submit()
      else if (event.key === 'Backspace') type(typed.slice(0, -1))
      else if (/^[a-z]$/i.test(event.key) && !event.ctrlKey && !event.metaKey && !event.altKey) type(typed + event.key.toLowerCase())
      else return
      event.preventDefault()
    },
  })
  const fx = new Fx(shell.reduce)
  const canvas = shell.get<HTMLCanvasElement>('canvas')
  const ctx = sharpCanvas(canvas, W, H)

  function type(next: string) {
    const found = next ? trace(run, next) : []
    if (!found) {
      wobble = 0.25
      sfx('deny')
      return
    }
    typed = next
    path = found
    now()
  }

  function drop() {
    path = []
    typed = ''
    dragging = -1
    pointer = null
    now()
  }

  function hud() {
    shell.get('[data-score]').textContent = run.score.toLocaleString()
    shell.get('[data-best]').textContent = record.toLocaleString()
    shell.get('[data-level]').textContent = `Level ${run.level}${multiplier(run.streak) > 1 ? ` · ×${multiplier(run.streak)}` : ''}`
    const left = shell.get('[data-left]')
    left.innerHTML = `<b>${run.left}</b> ${run.left === 1 ? 'word' : 'words'} left`
    left.classList.toggle('low', run.left <= 3)
    const button = shell.get<HTMLButtonElement>('[data-shuffle]')
    button.disabled = run.shuffles < 1
    button.querySelector('b')!.textContent = String(run.shuffles)
    shell.hearts(run.lives)
  }

  /** The word so far, and what it would earn. */
  function now() {
    const line = shell.get('[data-now]')
    const word = path.length ? wordOf(run, path) : ''
    const good = word.length >= 3 && hasWord(list, word)
    line.classList.toggle('good', good)
    line.innerHTML = word ? `<b>${word.toUpperCase()}</b>${good ? ` +${worth(run, path)}` : ''}` : advice()
  }

  /** With no word picked, say what matters most right now. */
  function advice(): string {
    const thorn = run.tiles.filter(tile => tile.kind === 'thorn').sort((a, b) => a.timer - b.timer)[0]
    const need = lettersNeeded(run.level) - run.climbed
    if (!run.words) return 'Drag across touching letters to spell a word.'
    if (thorn && thorn.timer <= 2) return `<em>Use the red ${spell(thorn).toUpperCase()} ${thorn.timer === 1 ? 'in your next word' : 'within 2 words'} or lose a life!</em>`
    if (run.left <= 3) return `<em>Fill the vine in ${run.left} ${run.left === 1 ? 'word' : 'words'} or lose a life!</em>`
    return `Clear ${need} more ${need === 1 ? 'letter' : 'letters'} to fill the vine`
  }

  function persist() {
    record = saveWords(run).best
    hud()
  }

  function submit() {
    const tried = path
    const word = tried.length ? wordOf(run, tried) : ''
    const before = run.tiles.map((tile, cell) => ({ tile, ...place(cell) }))
    const bonus = tried.length ? blast(run, tried).length : 0
    drop()
    if (tried.length < 2) return
    const result = play(run, tried, list)
    if (!result) {
      wobble = 0.3
      sfx('deny')
      if (word.length >= 3) fx.float(W / 2, H / 2, `“${word}” isn’t in the list`, '#fff', 19)
      return
    }
    const end = before[tried[tried.length - 1]]
    for (const event of result.events) {
      if (event.type === 'clear') {
        event.cells.forEach((cell, i) => {
          fx.burst(before[cell].x, before[cell].y, ['#ffd98a', '#8bdc5a', '#fff'], { count: 7, speed: 120 })
          window.setTimeout(() => { if (shell.playing()) comboNote(i) }, i * 45)
        })
        for (const cell of event.extra) fx.burst(before[cell].x, before[cell].y, ['#ffb54a', '#ff7a3a'], { count: 9, speed: 170 })
        if (bonus) {
          fx.shake(0.3)
          sfx('brick')
        }
        fx.float(Math.max(60, Math.min(W - 60, end.x)), end.y - 26, `+${result.gained}`, '#ffd23f', result.word.length >= 5 ? 32 : 24)
        if (result.word.length >= 6) fx.float(W / 2, VINE + 40, result.word.length >= 7 ? 'Incredible!' : 'Great word!', '#fff', 30)
        mood = result.word.length >= 5 ? 'cheer' : 'snap'
        moodTime = result.word.length >= 5 ? 1.1 : 0.45
      } else if (event.type === 'bite') {
        fx.burst(before[event.cell].x, before[event.cell].y, ['#d1303a', '#5b1420'], { count: 18, speed: 200 })
        fx.float(before[event.cell].x, before[event.cell].y, '−1 life', '#ff9b8a', 26)
        lost = 'thorn'
        fx.shake(0.5)
        sfx('hurt')
        buzz(60)
        shell.say(`A thorn bit. ${run.lives} lives left.`)
      } else if (event.type === 'level') {
        fx.float(W / 2, H / 2 - 30, `Level ${event.level}!`, '#ffd23f', 38)
        sfx('fanfare')
        if (event.spare) fx.float(W / 2, H / 2 + 6, `${event.spare / SPARE} spare ${event.spare === SPARE ? 'word' : 'words'}  +${event.spare}`, '#fff', 22)
        climb = 0
      } else if (event.type === 'empty') {
        lost = 'empty'
        fx.float(W / 2, H / 2 - 26, 'Out of words!', '#ff9b8a', 36)
        fx.float(W / 2, H / 2 + 12, run.over ? '−1 life' : `−1 life · ${WORDS} more words`, '#fff', 22)
        fx.shake(0.5)
        sfx('hurt')
        buzz(60)
        shell.say(`Out of words. ${run.lives} lives left.`)
      } else if (event.type === 'thorn') {
        const at = place(event.cell)
        fx.ring(at.x, at.y, '#ff5a5a', 52)
        if (run.level <= 2) fx.float(at.x < 90 ? 90 : at.x > W - 90 ? W - 90 : at.x, at.y - 30, `Use it within ${run.tiles[event.cell].timer} words`, '#ffb3a8', 18)
      } else if (event.type === 'heart') {
        fx.float(W / 2, H / 2 + 20, '+1 life', '#ff8aa5', 26)
        sfx('power')
      } else if (event.type === 'shuffled') fx.float(W / 2, H / 2, 'Fresh letters!', '#fff', 26)
    }
    // New tiles drop in from just above their column.
    const known = new Set(before.map(({ tile }) => tile.id))
    const fresh = Array<number>(COLS).fill(0)
    for (let cell = run.tiles.length - 1; cell >= 0; cell--) {
      const tile = run.tiles[cell]
      if (!known.has(tile.id)) spots.set(tile.id, { x: place(cell).x, y: TOP - PITCH * ++fresh[cell % COLS] })
    }
    for (const id of spots.keys()) if (!run.tiles.some(tile => tile.id === id)) spots.delete(id)
    now()
    persist()
    if (run.over) window.setTimeout(shell.showMenu, shell.reduce ? 0 : 700)
  }

  function drawTile(tile: Tile, cell: number, x: number, y: number) {
    const at = path.indexOf(cell)
    const picked = at >= 0
    const urgent = tile.kind === 'thorn' && tile.timer <= 2
    const shiver = urgent && !shell.reduce ? Math.sin(clock * 22 + cell) * 1.3 : 0
    const size = DISC * (picked ? 1.1 : 1)
    const name = tile.kind === 'gold' ? 'tile1' : tile.kind === 'thorn' ? 'tile2' : 'tile0'
    const [, , , h, , ay] = atlas.frames[name]
    const scale = size / 128
    if (picked) {
      ctx.fillStyle = '#fff'
      ctx.beginPath()
      ctx.arc(x, y, size / 2 + 3.5, 0, Math.PI * 2)
      ctx.fill()
    }
    drawFrame(ctx, atlas, name, x + shiver, y + (ay - h / 2) * scale, { scale })
    const text = tile.letter === 'q' ? 'Qu' : spell(tile).toUpperCase()
    ctx.font = `900 ${text.length > 1 ? 25 : 32}px "Outfit Variable", sans-serif`
    ctx.textAlign = 'center'
    ctx.lineJoin = 'round'
    if (tile.kind === 'thorn') {
      ctx.lineWidth = 5
      ctx.strokeStyle = '#3f0a12'
      ctx.strokeText(text, x + shiver, y + 11)
    }
    ctx.fillStyle = tile.kind === 'thorn' ? '#fff' : tile.kind === 'gold' ? '#5a3500' : '#4a2a12'
    ctx.fillText(text, x + shiver, y + 11)
    if (tile.kind === 'thorn') {
      ctx.fillStyle = urgent ? '#ffd23f' : '#fff'
      ctx.beginPath()
      ctx.arc(x + 22, y - 21, 11.5, 0, Math.PI * 2)
      ctx.fill()
      ctx.strokeStyle = '#3f0a12'
      ctx.lineWidth = 2
      ctx.stroke()
      ctx.fillStyle = '#3f0a12'
      ctx.font = '900 16px "Outfit Variable", sans-serif'
      ctx.fillText(String(tile.timer), x + 22, y - 15.5)
    }
  }

  function vineY(x: number): number {
    return VINE - 14 + Math.sin(x / 38) * 5
  }

  function draw() {
    ctx.clearRect(0, 0, W, H)
    fx.begin(ctx)
    // The chameleon walks along the vine as the level fills.
    ctx.lineCap = 'round'
    for (const [color, width, part] of [['#1f5a2a', 12, 1], ['#4f9a3a', 8, 1], ['#b6f05a', 8, climb]] as const) {
      if (part <= 0.01) continue
      ctx.strokeStyle = color
      ctx.lineWidth = width
      ctx.beginPath()
      for (let x = 24; x <= 24 + (W - 48) * part; x += 4) ctx.lineTo(x, vineY(x))
      ctx.stroke()
    }
    drawFrame(ctx, atlas, 'tile3', W - 22, vineY(W - 22) + 14, { scale: 0.24 })
    const x = 40 + (W - 84) * climb
    const hop = mood === 'cheer' && !shell.reduce ? Math.abs(Math.sin(clock * 11)) * 9 : 0
    drawFrame(ctx, atlas, mood === 'cheer' ? 'lizard2' : mood === 'snap' ? 'lizard1' : 'lizard0', x, vineY(x) + 9 - hop, {
      scale: 0.42, sy: shell.reduce ? 1 : 1 + Math.sin(clock * 3) * 0.015,
    })

    const extra = path.length && hasWord(list, wordOf(run, path)) ? blast(run, path) : []
    ctx.save()
    ctx.beginPath()
    ctx.rect(-20, VINE + 2, W + 40, H)
    ctx.clip()
    if (wobble > 0 && !shell.reduce) ctx.translate(Math.sin(wobble * 60) * 4, 0)
    for (const cell of extra) {
      const at = place(cell)
      ctx.fillStyle = '#ffb02ecc'
      ctx.beginPath()
      ctx.arc(at.x, at.y, DISC / 2 + 4, 0, Math.PI * 2)
      ctx.fill()
    }
    run.tiles.forEach((tile, cell) => {
      if (path.includes(cell)) return
      const spot = spots.get(tile.id) ?? place(cell)
      drawTile(tile, cell, spot.x, spot.y)
    })
    if (path.length) {
      ctx.strokeStyle = '#ffffff'
      ctx.lineWidth = 11
      ctx.lineJoin = 'round'
      ctx.beginPath()
      for (const cell of path) ctx.lineTo(place(cell).x, place(cell).y)
      if (pointer && dragging >= 0) ctx.lineTo(pointer.x, pointer.y)
      ctx.stroke()
      ctx.strokeStyle = '#6cc63a'
      ctx.lineWidth = 6
      ctx.stroke()
      for (const cell of path) drawTile(run.tiles[cell], cell, place(cell).x, place(cell).y)
    }
    ctx.restore()
    fx.end(ctx)
  }

  /** The tile under a point. Corners are left out, so diagonals are easy to trace. */
  function under(event: PointerEvent): { cell: number; x: number; y: number } {
    const box = canvas.getBoundingClientRect()
    const x = (event.clientX - box.left) / box.width * W
    const y = (event.clientY - box.top) / box.height * H
    const cell = run.tiles.findIndex((_, i) => Math.hypot(place(i).x - x, place(i).y - y) < 29)
    return { cell, x, y }
  }

  canvas.onpointerdown = event => {
    if (!event.isPrimary || !shell.playing()) return
    const { cell, x, y } = under(event)
    drop()
    if (cell < 0) return
    canvas.setPointerCapture(event.pointerId)
    dragging = event.pointerId
    pointer = { x, y }
    path = [cell]
    comboNote(0)
    now()
  }
  canvas.onpointermove = event => {
    if (dragging !== event.pointerId) return
    // Fast swipes can skip a tile between frames, so check every point on the way.
    for (const point of event.getCoalescedEvents?.() ?? [event]) {
      const { cell, x, y } = under(point)
      pointer = { x, y }
      if (cell < 0) continue
      if (cell === path[path.length - 2]) path.pop()
      else if (!path.includes(cell) && touching(cell, path[path.length - 1])) {
        path.push(cell)
        comboNote(path.length - 1)
      } else continue
      now()
    }
  }
  canvas.onpointerup = event => {
    if (dragging !== event.pointerId) return
    if (shell.playing()) submit()
    else drop()
  }
  canvas.onpointercancel = drop

  shell.get('[data-shuffle]').onclick = () => {
    if (!shell.playing()) return
    drop()
    if (shuffle(run, list)) sfx('slide')
    persist()
  }

  shell.loop(dt => {
    clock += dt
    wobble = Math.max(0, wobble - dt)
    moodTime -= dt
    if (moodTime <= 0) mood = 'calm'
    climb = shell.reduce ? run.climbed / lettersNeeded(run.level) : ease(climb, run.climbed / lettersNeeded(run.level), dt, 5)
    fx.step(dt)
    run.tiles.forEach((tile, cell) => {
      const to = place(cell)
      const spot = spots.get(tile.id)
      if (!spot || shell.reduce) spots.set(tile.id, to)
      else {
        spot.x = ease(spot.x, to.x, dt, 13)
        spot.y = ease(spot.y, to.y, dt, 13)
      }
    })
  }, draw)
  now()
  hud()
  shell.start()
  return shell
}
