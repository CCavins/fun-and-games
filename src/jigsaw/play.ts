import { icon } from '../icons.ts'
import { buzz, comboNote, sfx } from '../game/audio.ts'
import { dragCards } from '../cards/drag.ts'
import { mountShell } from '../shell.ts'
import { isDaily } from '../slot.ts'
import { BOARDS, LEVELS, advance, groupOf, hint, joins, move, parFor, solved, spendHint, starsFor, startRun, type Level, type Run } from './game.ts'
import { PICTURES } from './pictures.ts'
import { addToAlbum, loadAlbum, loadJigsaw, loadLevel, saveJigsaw, saveLevel } from './storage.ts'
import thumbsUrl from './thumbs.webp'
import './play.css'

const FILES = import.meta.glob<string>('./pictures/*.webp', { eager: true, query: '?url', import: 'default' })
const urlOf = (id: string) => FILES[`./pictures/${id}.webp`]
const pictureOf = (id: string) => PICTURES.find(picture => picture.id === id)!
const LEVEL_NAMES: Record<Level, string> = { relaxed: 'Relaxed', classic: 'Classic', expert: 'Expert' }
const HINT = 'Swap the pieces. Matching edges stick together.'

export function mountJigsaw(root: HTMLElement) {
  const daily = isDaily()
  const begin = () => daily ? startRun() : startRun(loadLevel(), loadAlbum())
  const loaded = loadJigsaw()
  let run = loaded.saved ?? begin()
  let record = loaded.best
  let previousBest = loaded.best
  let cards: HTMLButtonElement[] = []
  let picked = -1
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
        <button data-album>${icon('games')}Album</button>
        <button class="jig-next" data-next hidden>Next picture</button>
      </div>
      <dialog class="jig-album" aria-labelledby="jig-album-title">
        <header><h2 id="jig-album-title"></h2><button class="round" data-close aria-label="Close album">✕</button></header>
        <div data-pages></div>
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
    const width = Math.floor(Math.min(area.clientWidth, area.clientHeight * 2 / 3) / run.size)
    shell.main.style.setProperty('--cw', `${width}px`)
    shell.main.style.setProperty('--ch', `${Math.floor(width * 1.5)}px`)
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
      `<button class="jig-card" data-card="${card}" style="--px:${card % size};--py:${Math.floor(card / size)}"><i class="face"></i></button>`).join('')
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
    const group = picked < 0 ? [] : groupOf(run, run.cards.indexOf(picked)).map(cell => run.cards[cell])
    cards.forEach((element, card) => element.classList.toggle('picked', group.includes(card)))
    const picture = pictureOf(run.pictures[run.board])
    if (done) note.innerHTML = `<b>${picture.title}</b> · ${picture.by}`
    shell.get('[data-next]').hidden = !done
    shell.get('[data-next]').textContent = run.over ? 'See results' : 'Next picture'
    const button = shell.get<HTMLButtonElement>('[data-hint]')
    button.hidden = done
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
    if (solved(run)) return finish()
    const joinedIn = (state: Run) => state.cards.reduce((sum, _, cell) => sum + joins(state, cell).filter(Boolean).length, 0)
    if (joinedIn(run) > joinedIn(before)) {
      const group = groupOf(run, run.cards.indexOf(lead)).map(cell => run.cards[cell])
      comboNote(group.length - 1)
      buzz(12)
      if (!shell.reduce && group.length > 1) for (const card of group) cards[card].animate([{ filter: 'brightness(1.5)' }, { filter: 'none' }], { duration: 380, delay: 120 })
      shell.say(`Snapped. ${group.length} cards joined.`)
    } else sfx('place')
  }

  function finish() {
    const stars = run.stars[run.stars.length - 1]
    addToAlbum(run.pictures[run.board])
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

  function pages() {
    const found = loadAlbum()
    shell.get('#jig-album-title').textContent = `Album · ${found.length} of ${PICTURES.length}`
    const left = PICTURES.length - found.length
    const tiles = PICTURES.map((picture, i) => found.includes(picture.id)
      ? `<button data-view="${picture.id}" aria-label="${picture.title}" style="background-position:${i % 7 / 6 * 100}% ${Math.floor(i / 7) / (Math.ceil(PICTURES.length / 7) - 1) * 100}%"></button>` : '')
    shell.get('[data-pages]').innerHTML = `<div class="jig-pages">${tiles.join('')}</div>
      <p>${left ? `${found.length ? '' : 'Finish a picture to keep it here. '}${left} still to discover.` : 'You found every picture!'}</p>`
  }

  function view(id: string) {
    const picture = pictureOf(id)
    shell.get('[data-pages]').innerHTML = `<figure class="jig-view"><img src="${urlOf(id)}" alt="${picture.title}" width="800" height="1200">
      <figcaption><b>${picture.title}</b><span>${picture.by} · ${picture.license} · <a href="${picture.source}" target="_blank" rel="noopener">Source</a></span></figcaption>
      <button data-all>All pictures</button></figure>`
    shell.get('[data-all]').focus()
  }

  album.style.setProperty('--thumbs', `url("${thumbsUrl}")`)
  shell.get('[data-album]').onclick = () => {
    window.clearTimeout(ending)
    pages()
    album.showModal()
  }
  shell.get('[data-close]').onclick = () => album.close()
  // Keys belong to the album while it is open, so Escape must not also pause.
  album.onkeydown = event => event.stopPropagation()
  album.onclick = event => {
    const target = event.target as HTMLElement
    const id = target.closest<HTMLElement>('[data-view]')?.dataset.view
    if (id) view(id)
    else if (target.closest('[data-all]')) pages()
    else if (target === album) album.close()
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
