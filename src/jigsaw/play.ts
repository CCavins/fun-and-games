import { icon } from '../icons.ts'
import { buzz, comboNote, sfx } from '../game/audio.ts'
import { dragCards } from '../cards/drag.ts'
import { mountShell } from '../shell.ts'
import { isDaily } from '../slot.ts'
import { BOARDS, LEVELS, advance, choosePicture, groupOf, hint, joins, move, parFor, pulls, refill, skipPicture, solved, spendHint, starsFor, startRun, type Level, type Run, type Theme } from './game.ts'
import { PICTURES, SETS } from './pictures.ts'
import { addToAlbum, loadAlbum, loadJigsaw, loadLevel, loadResults, loadTheme, saveJigsaw, saveLevel, saveTheme, type Result } from './storage.ts'
import thumbsUrl from './thumbs.webp'
import './play.css'

const FILES = import.meta.glob<string>('./pictures/*.webp', { eager: true, query: '?url', import: 'default' })
const urlOf = (id: string) => FILES[`./pictures/${id}.webp`]
const pictureOf = (id: string) => PICTURES.find(picture => picture.id === id)!
const LEVEL_NAMES: Record<Level, string> = { relaxed: 'Relaxed', classic: 'Classic', expert: 'Expert' }
const HINT = 'Swap the pieces. Matching edges stick together.'

const starRow = (stars: number) => '★'.repeat(stars) + '☆'.repeat(3 - stars)

/** The CSS transform that takes a w by h box to four corners, clockwise from the top left. */
function warp(w: number, h: number, corners: [number, number][]): string {
  const [[x0, y0], [x1, y1], [x2, y2], [x3, y3]] = corners
  const sx = x0 - x1 + x2 - x3
  const sy = y0 - y1 + y2 - y3
  const det = (x1 - x2) * (y3 - y2) - (x3 - x2) * (y1 - y2)
  const g = (sx * (y3 - y2) - (x3 - x2) * sy) / det
  const k = ((x1 - x2) * sy - sx * (y1 - y2)) / det
  const across = [(x1 - x0 + g * x1) / w, (y1 - y0 + g * y1) / w]
  const down = [(x3 - x0 + k * x3) / h, (y3 - y0 + k * y3) / h]
  // Most cards only need scaling, which stays sharper and cheaper without a 3D layer.
  if (!sx && !sy) return `matrix(${[...across, ...down, x0, y0].map(value => value.toFixed(6))})`
  return `matrix3d(${[...across, 0, g / w, ...down, 0, k / h, 0, 0, 1, 0, x0, y0, 0, 1].map(value => value.toFixed(9))})`
}

export function mountJigsaw(root: HTMLElement) {
  const daily = isDaily()
  const begin = () => daily ? startRun() : startRun(loadLevel(), loadAlbum(), undefined, loadTheme())
  const loaded = loadJigsaw()
  let run = loaded.saved ?? begin()
  let record = loaded.best
  let previousBest = loaded.best
  let cards: HTMLButtonElement[] = []
  let picked = -1
  let cardWidth = 0
  let ending = 0

  const shell = mountShell(root, {
    id: 'jigsaw',
    name: 'Picture Snap',
    body: `
      <div class="hud-row jig-stats">
        <span>${icon('trophy')} <b data-best></b></span>
        <strong data-score></strong>
        <span>Picture <b data-board></b></span>
      </div>
      <p class="jig-moves"><b data-stars></b> <span data-moves></span></p>
      <div class="fit"><div class="jig-board" role="group" aria-label="Picture cards"></div></div>
      <p class="hint"></p>
      <div class="jig-tools">
        <button data-hint>${icon('info')}Hint</button>
        <button data-skip>${icon('shuffle')}Skip</button>
        <button data-album>${icon('games')}Album</button>
        <button class="jig-next" data-next hidden>Next picture</button>
      </div>
      <dialog class="jig-album" aria-labelledby="jig-album-title">
        <header><h2 id="jig-album-title">Album</h2><button class="round" data-close aria-label="Close album">✕</button></header>
        ${daily ? '' : `<label class="jig-theme">New pictures from <select data-theme-pick><option value="any">Any theme</option>${Object.entries(SETS).map(([set, name]) => `<option value="${set}">${name}</option>`).join('')}</select></label>`}
        <div class="jig-filters" role="group" aria-label="Show"></div>
        <nav class="jig-sets" aria-label="Jump to a theme"></nav>
        <div class="jig-body" data-pages></div>
      </dialog>`,
    menu: daily ? '' : '<button type="button" class="secondary" data-level></button>',
    isOver: () => run.over,
    score: () => run.score,
    previousBest: () => previousBest,
    summary: () => `${run.score.toLocaleString()} points · ${run.stars.reduce((sum, stars) => sum + stars, 0)} of ${BOARDS * 3} stars · Best ${record.toLocaleString()}`,
    overTitle: () => 'Five pictures done!',
    save: persist,
    onPause() {
      window.clearTimeout(ending)
      choose(-1)
    },
    restart() {
      previousBest = record
      run = begin()
      layOut()
      persist()
    },
    onKey(event) {
      const step = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] }[event.key]
      if (!step || solved(run)) return
      event.preventDefault()
      const at = run.cards.indexOf(cards.indexOf(document.activeElement as HTMLButtonElement))
      const inside = (value: number) => Math.max(0, Math.min(run.size - 1, value))
      const cell = at < 0 ? 0 : inside(Math.floor(at / run.size) + step[0]) * run.size + inside(at % run.size + step[1])
      cards[run.cards[cell]].focus()
    },
  })
  const board = shell.get('.jig-board')
  const note = shell.get('.hint')
  const album = shell.get<HTMLDialogElement>('.jig-album')

  /** Whole pixels, so joined cards meet without a seam. */
  function fit() {
    const area = board.parentElement!
    cardWidth = Math.floor(Math.min(area.clientWidth, area.clientHeight * 2 / 3) / run.size)
    shell.main.style.setProperty('--cw', `${cardWidth}px`)
    shell.main.style.setProperty('--ch', `${Math.floor(cardWidth * 1.5)}px`)
    frame()
  }

  /** Scale each card's part of the picture to fit inside its frame, so none of it is cut off. */
  function frame() {
    const w = cardWidth
    const h = Math.floor(w * 1.5)
    if (w <= 0) return
    // The 1px gap plus the 1.5px line in play.css, which browsers round down to whole device pixels.
    const dpr = window.devicePixelRatio || 1
    const edge = 1 + Math.max(1, Math.floor(1.5 * dpr)) / dpr
    run.cards.forEach((card, cell) => {
      const picture = cards[card]?.querySelector<HTMLElement>('.piece')
      if (!picture) return
      const corners = pulls(run, cell).map(([x, y], i): [number, number] =>
        [(i === 1 || i === 2 ? w : 0) + x * edge, (i > 1 ? h : 0) + y * edge])
      picture.style.transform = warp(w, h, corners)
    })
  }
  const watcher = new ResizeObserver(fit)
  watcher.observe(board.parentElement!)
  shell.onDestroy(() => {
    watcher.disconnect()
    window.clearTimeout(ending)
  })

  const fetched = new Map<string, Promise<unknown>>()
  /** Download and decode a picture once. A failed one is tried again next time. */
  function load(id: string): Promise<unknown> {
    let job = fetched.get(id)
    if (!job) {
      const image = new Image()
      image.src = urlOf(id)!
      job = image.decode().catch(error => { fetched.delete(id); throw error })
      fetched.set(id, job)
    }
    return job
  }

  /** Cards stay hidden until there is something to see on them, so none is ever blank. */
  function reveal(intro: string) {
    const id = run.pictures[run.board]!
    board.classList.add('loading')
    note.textContent = 'Getting the picture…'
    load(id).then(() => {
      if (id !== run.pictures[run.board]) return
      shell.main.style.setProperty('--picture', `url("${urlOf(id)}")`)
      board.classList.remove('loading')
      note.textContent = intro
      paint()
      const next = run.pictures[run.board + 1]
      if (next) load(next).catch(() => {})
    }, () => {
      if (id === run.pictures[run.board]) note.textContent = 'Can’t get this picture. Tap the board to retry.'
    })
  }

  /** Every card keeps its own element, so moves glide and focus follows. */
  function layOut() {
    window.clearTimeout(ending)
    picked = -1
    const { size } = run
    shell.main.style.setProperty('--size', String(size))
    fit()
    board.innerHTML = Array.from({ length: size * size }, (_, card) =>
      `<button class="jig-card" data-card="${card}" style="--px:${card % size};--py:${Math.floor(card / size)}"><i class="face"><i class="piece"></i></i></button>`).join('')
      + '<div class="jig-solved" aria-hidden="true"></div>'
    cards = [...board.querySelectorAll<HTMLButtonElement>('.jig-card')]
    paint()
    reveal(run.board || run.moves ? '' : HINT)
  }

  function paint() {
    const done = solved(run)
    board.classList.toggle('done', done)
    run.cards.forEach((card, cell) => {
      const element = cards[card]
      const [top, right, bottom, left] = joins(run, cell).map(joined => joined || done)
      element.style.transform = ''
      element.style.setProperty('--col', String(cell % run.size))
      element.style.setProperty('--row', String(Math.floor(cell / run.size)))
      for (const [side, joined] of Object.entries({ t: top, r: right, b: bottom, l: left })) element.style.setProperty(`--${side}`, joined ? '0px' : '1px')
      for (const [corner, sharp] of Object.entries({ tl: top || left, tr: top || right, br: bottom || right, bl: bottom || left })) element.style.setProperty(`--${corner}`, sharp ? '0px' : 'var(--round)')
      element.classList.remove('lifted', 'hinted', 'goal')
      element.tabIndex = done ? -1 : 0
      element.ariaLabel = `Row ${Math.floor(cell / run.size) + 1}, column ${cell % run.size + 1}, piece ${card + 1}${cell === card ? ', in place' : ''}`
    })
    frame()
    const group = picked < 0 ? [] : groupOf(run, run.cards.indexOf(picked)).map(cell => run.cards[cell])
    cards.forEach((element, card) => element.classList.toggle('picked', group.includes(card)))
    const picture = pictureOf(run.pictures[run.board])
    if (done) {
      note.innerHTML = `<b>${picture.title}</b>${picture.source ? ` · ${picture.by}` : ''}`
      const stars = run.stars[run.stars.length - 1]
      board.querySelector('.jig-solved')!.innerHTML = `<b>✓ Solved!</b><span>${starRow(stars)}</span>`
    }
    shell.get('[data-next]').hidden = !done
    shell.get('[data-next]').textContent = run.over ? 'See results' : 'Next picture'
    const button = shell.get<HTMLButtonElement>('[data-hint]')
    button.hidden = done
    shell.get('[data-skip]').hidden = done || daily
    button.disabled = !run.hints
  }

  function persist() {
    record = saveJigsaw(run).best
    const stars = starsFor(run.moves, run.size)
    const limit = Math.floor(parFor(run.size) * (stars === 3 ? 1 : 1.6))
    shell.get('[data-score]').textContent = run.score.toLocaleString()
    shell.get('[data-best]').textContent = record.toLocaleString()
    shell.get('[data-board]').textContent = `${run.board + 1} of ${BOARDS}`
    shell.get('[data-stars]').textContent = '★'.repeat(stars) + '☆'.repeat(3 - stars)
    shell.get('[data-moves]').textContent = `${run.moves} ${run.moves === 1 ? 'move' : 'moves'}${stars > 1 ? ` · ${stars} stars up to ${limit}` : ''} · ${run.hints} ${run.hints === 1 ? 'hint' : 'hints'} left`
    levelLabel()
  }

  function choose(card: number) {
    picked = card
    paint()
  }

  /** Show what a move did: pieces that stuck together, or the finished picture. */
  function settle(before: Run, lead: number) {
    picked = -1
    note.textContent = ''
    paint()
    persist()
    if (solved(run)) return finish(run.score - before.score)
    const joinedIn = (state: Run) => state.cards.reduce((sum, _, cell) => sum + joins(state, cell).filter(Boolean).length, 0)
    if (joinedIn(run) > joinedIn(before)) {
      const group = groupOf(run, run.cards.indexOf(lead)).map(cell => run.cards[cell])
      comboNote(group.length - 1)
      buzz(12)
      if (!shell.reduce && group.length > 1) for (const card of group) cards[card].animate([{ filter: 'brightness(1.5)' }, { filter: 'none' }], { duration: 380, delay: 120 })
      shell.say(`Snapped. ${group.length} cards joined.`)
    } else sfx('place')
  }

  function finish(points: number) {
    const stars = run.stars[run.stars.length - 1]
    addToAlbum(run.pictures[run.board], { points, stars, moves: run.moves, cards: run.cards.length })
    board.querySelector('.jig-solved b')!.textContent = `✓ Solved! +${points.toLocaleString()}`
    // Solving one out of turn must not bring it round again.
    const album = loadAlbum()
    if (!daily && !run.over && run.pictures.slice(run.board + 1).some(id => album.includes(id))) {
      run = refill(run, album, loadTheme())
      persist()
    }
    sfx('fanfare')
    buzz(30)
    for (let i = 0; i < stars; i++) window.setTimeout(() => comboNote(i * 2), 350 + i * 160)
    shell.say(`${pictureOf(run.pictures[run.board]).title} finished with ${stars} stars. Score ${run.score}.`)
    if (run.over) ending = window.setTimeout(shell.showMenu, 3200)
    else shell.get('[data-next]').focus({ preventScroll: true })
  }

  function carry(card: number, to: number) {
    const before = run
    const result = move(run, run.cards.indexOf(card), to)
    if (!result.moved) {
      sfx('deny')
      return choose(-1)
    }
    run = result.run
    settle(before, card)
  }

  board.onclick = event => {
    if (board.classList.contains('loading')) return reveal(run.board || run.moves ? '' : HINT)
    const element = (event.target as HTMLElement).closest<HTMLElement>('[data-card]')
    if (!element || !shell.playing() || solved(run)) return
    const card = Number(element.dataset.card)
    const cell = run.cards.indexOf(card)
    if (picked >= 0) {
      if (groupOf(run, run.cards.indexOf(picked)).includes(cell)) return choose(-1)
      return carry(picked, cell)
    }
    sfx('flip')
    choose(card)
  }

  shell.onDestroy(dragCards(board, shell.main, {
    lift(element) {
      if (!shell.playing() || solved(run) || board.classList.contains('loading')) return null
      choose(-1)
      dragged = Number(element.dataset.card)
      return groupOf(run, run.cards.indexOf(dragged)).map(cell => cards[run.cards[cell]])
    },
    drop(box) {
      const area = board.getBoundingClientRect()
      const col = Math.floor((box.left + box.width / 2 - area.left) / box.width)
      const row = Math.floor((box.top + box.height / 2 - area.top) / box.height)
      // Letting go well outside the board puts the cards back.
      if (!shell.playing() || col < -1 || row < -1 || col > run.size || row > run.size) return paint()
      const hold = (value: number) => Math.max(0, Math.min(run.size - 1, value))
      const to = hold(row) * run.size + hold(col)
      if (to === run.cards.indexOf(dragged)) return paint()
      carry(dragged, to)
    },
    cancel: paint,
  }))
  let dragged = -1

  shell.get('[data-hint]').onclick = () => {
    const tip = hint(run)
    if (!shell.playing() || !tip || !run.hints || board.classList.contains('loading')) return
    picked = -1
    const card = run.cards[tip.from]
    const target = run.cards[tip.to]
    run = spendHint(run)
    paint()
    persist()
    cards[card].classList.add('hinted')
    cards[target].classList.add('goal')
    note.textContent = 'Move the glowing card to the dashed spot.'
    shell.say(`Move the card in row ${Math.floor(tip.from / run.size) + 1}, column ${tip.from % run.size + 1} to row ${Math.floor(tip.to / run.size) + 1}, column ${tip.to % run.size + 1}.`)
    sfx('upgrade')
  }

  shell.get('[data-next]').onclick = () => {
    if (run.over) return shell.showMenu()
    if (!shell.playing()) return
    run = advance(run)
    sfx('slide')
    layOut()
    persist()
  }

  type Show = 'all' | 'done' | 'todo'
  const SHOWS: Record<Show, string> = { all: 'All', done: 'Solved', todo: 'To solve' }
  const ROWS = Math.ceil(PICTURES.length / 10)
  let show: Show = 'all'
  let place = 0
  const body = shell.get('[data-pages]')
  const filters = shell.get('.jig-filters')
  const themes = shell.get('.jig-sets')

  /** Unsolved pictures are a number and a question mark: nothing of them is drawn. */
  function tile(i: number, done: boolean, result?: Result) {
    const picture = PICTURES[i]
    const where = done ? ` style="background-position:${i % 10 / 9 * 100}% ${Math.floor(i / 10) / (ROWS - 1) * 100}%"` : ''
    const label = done ? `${picture.title}, picture ${i + 1}, solved${result ? `, ${result.stars} of 3 stars` : ''}` : `Picture ${i + 1}, not solved yet`
    const marks = done ? `<i>✓</i>${result ? `<em>${starRow(result.stars)}</em>` : ''}` : ''
    return `<button class="${done ? 'found' : 'mystery'}" data-view="${picture.id}" aria-label="${label}"${where}><small>${i + 1}</small>${marks}</button>`
  }

  function pages() {
    const found = new Set(loadAlbum())
    const results = loadResults()
    const counts: Record<Show, number> = { all: PICTURES.length, done: found.size, todo: PICTURES.length - found.size }
    album.classList.remove('viewing')
    filters.innerHTML = (Object.keys(SHOWS) as Show[]).map(key =>
      `<button data-show="${key}" aria-pressed="${key === show}">${SHOWS[key]} <b>${counts[key]}</b></button>`).join('')
    const sections = Object.entries(SETS).map(([set, name]) => {
      const all = PICTURES.map((picture, i) => ({ picture, i })).filter(({ picture }) => picture.set === set)
      const have = all.filter(({ picture }) => found.has(picture.id)).length
      const tiles = all.filter(({ picture }) => show === 'all' || found.has(picture.id) === (show === 'done'))
      return { set, name, have, total: all.length, tiles: tiles.map(({ picture, i }) => tile(i, found.has(picture.id), results[picture.id])).join('') }
    }).filter(section => section.tiles)
    themes.innerHTML = sections.map(({ set, name, have, total }) => `<button data-jump="${set}">${name} <b>${have}/${total}</b></button>`).join('')
    body.innerHTML = sections.map(({ set, name, have, total, tiles }) =>
      `<section data-set="${set}"><h3>${name} <span>${have} of ${total} solved</span>${daily || have === total ? '' : `<button data-theme-play="${set}">${icon('play')}Play</button>`}</h3><div class="jig-pages">${tiles}</div></section>`).join('')
      || `<p>${show === 'done' ? 'Finish a picture to keep it here.' : 'You solved every picture!'}</p>`
  }

  function view(id: string) {
    const picture = pictureOf(id)
    const number = PICTURES.indexOf(picture) + 1
    const found = loadAlbum().includes(id)
    place = body.scrollTop
    album.classList.add('viewing')
    if (found) {
      const credit = picture.source
        ? `${picture.by} · ${picture.license} · <a href="${picture.source}" target="_blank" rel="noopener">Source</a>` : picture.by
      const result = loadResults()[id]
      const score = result
        ? `<b>${starRow(result.stars)}</b><strong>${result.points.toLocaleString()} points</strong><span>${result.moves} ${result.moves === 1 ? 'move' : 'moves'} · ${result.cards} cards</span>`
        : '<span>Solved before scores were kept. Solve it again to record one.</span>'
      body.innerHTML = `<figure class="jig-view"><img src="${urlOf(id)}" alt="${picture.title}" width="800" height="1200">
        <figcaption><b>✓ ${picture.title}</b><span>${credit}</span></figcaption>
        <div class="jig-result">${score}</div>
        ${daily ? '' : `<button class="jig-next" data-play="${id}">Play again</button>`}
        <button data-all>Back to album</button></figure>`
    } else {
      body.innerHTML = `<figure class="jig-view"><div class="jig-secret" aria-hidden="true">?</div>
        <figcaption><b>Picture ${number}</b><span>${SETS[picture.set]} · not solved yet</span></figcaption>
        <button data-all>Back to album</button></figure>`
    }
    body.scrollTop = 0
    shell.get('[data-all]').focus({ preventScroll: true })
  }

  function back() {
    pages()
    body.scrollTop = place
  }

  /** Leaving a picture that is well under way loses that work, so ask first. */
  const leaving = () => solved(run) || run.moves < 4 || confirm('Leave this picture? You will lose your progress on it.')

  /** After a finished run there is no board left, so a new run begins. */
  function freshIfOver(theme = loadTheme()): boolean {
    if (!run.over) return false
    // Records the finished run's rewards before it is replaced.
    shell.conclude()
    shell.renew()
    previousBest = record
    run = startRun(loadLevel(), loadAlbum(), undefined, theme)
    return true
  }

  function openBoard() {
    if (album.open) album.close()
    layOut()
    persist()
    sfx('slide')
  }

  function playPicture(id: string) {
    if (!leaving()) return
    freshIfOver()
    const next = solved(run)
    run = choosePicture(run, id)
    if (next) run = advance(run)
    openBoard()
  }

  /** A random unsolved picture from one theme, which later pictures then come from too. */
  function playTheme(theme: Theme) {
    if (!leaving()) return
    saveTheme(theme)
    if (!freshIfOver(theme)) {
      if (solved(run)) run = advance(refill(run, loadAlbum(), theme))
      else run = skipPicture(run, loadAlbum(), theme)
    }
    openBoard()
  }

  shell.get('[data-skip]').onclick = () => {
    if (!shell.playing() || solved(run) || !leaving()) return
    run = skipPicture(run, loadAlbum(), loadTheme())
    openBoard()
  }

  const themePick = shell.main.querySelector<HTMLSelectElement>('[data-theme-pick]')
  if (themePick) themePick.onchange = () => {
    saveTheme(themePick.value as Theme)
    if (!run.over) run = refill(run, loadAlbum(), loadTheme())
    persist()
  }

  album.style.setProperty('--thumbs', `url("${thumbsUrl}")`)
  album.style.setProperty('--rows', String(ROWS))
  shell.get('[data-album]').onclick = () => {
    window.clearTimeout(ending)
    pages()
    if (themePick) themePick.value = loadTheme()
    album.showModal()
    body.scrollTop = 0
  }
  shell.get('[data-close]').onclick = () => album.close()
  // Keys belong to the album while it is open, so Escape must not also pause.
  album.onkeydown = event => event.stopPropagation()
  album.onclick = event => {
    const target = event.target as HTMLElement
    const data = target.closest<HTMLElement>('button')?.dataset ?? {}
    if (data.play) playPicture(data.play)
    else if (data.themePlay) playTheme(data.themePlay as Theme)
    // A solved picture opens to look at. The rest go straight to the board.
    else if (data.view) !daily && !loadAlbum().includes(data.view) ? playPicture(data.view) : view(data.view)
    else if (data.all !== undefined) back()
    else if (data.show) {
      show = data.show as Show
      pages()
      body.scrollTop = 0
    } else if (data.jump) {
      const section = body.querySelector(`[data-set="${data.jump}"]`)!
      body.scrollTop += section.getBoundingClientRect().top - body.getBoundingClientRect().top
    } else if (target === album) album.close()
  }

  function levelLabel() {
    const button = shell.main.querySelector('[data-level]')
    const sizes = LEVELS[loadLevel()]
    if (button) button.textContent = `New games: ${LEVEL_NAMES[loadLevel()]} (${sizes[0] ** 2} to ${sizes[BOARDS - 1] ** 2} cards)`
  }
  const levelButton = shell.main.querySelector<HTMLButtonElement>('[data-level]')
  if (levelButton) levelButton.onclick = () => {
    const names = Object.keys(LEVELS) as Level[]
    saveLevel(names[(names.indexOf(loadLevel()) + 1) % names.length])
    // Nothing has been played yet, so the change can start right away.
    if (!run.board && !run.moves && !run.stars.length) {
      run = begin()
      layOut()
      persist()
    }
    levelLabel()
    sfx('flip')
  }

  layOut()
  persist()
  shell.start()
  return shell
}
