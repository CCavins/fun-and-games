import './styles/arcade.css'
import { go } from './router.ts'
import { searchGames } from './search.ts'
import { loadMuted, saveMuted } from './storage.ts'
import { bests, library, type Game } from './games.ts'
import { setMuted, sfx } from './game/audio.ts'
import { icon } from './icons.ts'
import { MEDALS, TIERS, medalFor, nextMedal, type GameId } from './medals.ts'
import { achievements, loadProfile, type Profile } from './profile.ts'
import { covers } from './covers.ts'
import { applyTheme, cycleTheme, loadTheme, themeLabel } from './theme.ts'
import type { AccountUser } from './cloud/cloud.ts'
// Match the HTML favicon's external URL so parallel builds never inline a second copy.
import logo from './favicon.svg?no-inline'

const FILTER_KEY = 'fag.filter'
const GROUPS = ['Action', 'Puzzle', 'Cards', 'Strategy']

function cover(game: Game): string {
  const art = covers[game.id]
  const scene = art ? `<img src="${art}" alt="" loading="lazy" decoding="async" width="720" height="402">`
    : '<i class="character"></i>'
  return `<div class="cover ${game.id}-art" aria-hidden="true"><div class="scene">${scene}</div></div>`
}

function medals(game: Game): string {
  const tier = medalFor(game.id, game.best)
  const label = tier ? `${TIERS[tier - 1]} medal earned` : 'No medal yet'
  return `<span class="medals" role="img" aria-label="${label}">${TIERS.map((name, i) => `<i class="medal ${name.toLowerCase()}${i < tier ? ' won' : ''}"></i>`).join('')}</span>`
}

function launch(game: Game): string {
  const label = game.saved ? 'Continue' : 'Play'
  return `<a class="launch-btn" href="#/play/${game.id}" aria-label="${label} ${game.name}">${icon('play')}${label}</a>`
}

function card(game: Game, profile: Profile): string {
  const fresh = 'isNew' in game && Boolean(game.isNew) && !profile.opened.includes(game.id)
  return `<article class="game-card" data-game="${game.id}" data-category="${game.category}">
    ${cover(game)}
    ${fresh ? '<span class="tag new">New</span>' : game.saved ? '<span class="tag">Resume</span>' : ''}
    <div class="summary">
      <div class="title-line">
        <h3><a class="open" href="#/play/${game.id}" aria-label="${game.saved ? 'Continue' : 'Play'} ${game.name}">${game.name}</a></h3>
        <a class="info" href="#/games/${game.id}" aria-label="How to play ${game.name}" title="How to play">${icon('info')}</a>
      </div>
      <p>${game.description}</p>
      <div class="card-foot">${medals(game)}<span class="high-score">${icon('trophy')}<span class="sr-only">Best score </span><b>${game.best.toLocaleString()}</b></span></div>
    </div>
  </article>`
}

/** The games a player is most likely after: the ones just played and any left unfinished. */
function recents(games: readonly Game[], profile: Profile): string {
  const ids = [...new Set([...profile.played, ...games.filter(game => game.saved).map(game => game.id)])]
  const tiles = ids.flatMap(id => games.find(game => game.id === id) ?? []).slice(0, 6)
  if (!tiles.length) return ''
  return `<section class="recents" aria-labelledby="recents-title">
    <h2 id="recents-title">Jump back in</h2>
    <div>${tiles.map(game => `<a href="#/play/${game.id}" aria-label="${game.saved ? 'Continue' : 'Play'} ${game.name}">
      ${cover(game)}
      <b>${game.name}</b>
      ${game.saved ? '<span class="tag">Resume</span>' : ''}
    </a>`).join('')}</div>
  </section>`
}

function detail(game: Game): string {
  const targets = MEDALS[game.id as GameId]
  const tier = medalFor(game.id, game.best)
  return `<a class="all-games" href="#/">${icon('back')} All games</a>
    <article class="details">
      <div>${cover(game)}
        <div class="summary">
          <h1>${game.name}</h1>
          <p>${game.description}</p>
          <ul class="targets">${TIERS.map((name, i) => `<li class="${i < tier ? 'won' : ''}"><i class="medal ${name.toLowerCase()}${i < tier ? ' won' : ''}"></i>${name}<b>${targets[i].toLocaleString()}</b></li>`).join('')}</ul>
          <p class="high-score">${icon('trophy')} Best <b>${game.best.toLocaleString()}</b>${game.note ? ` · ${game.note}` : ''}</p>
          <div class="detail-actions">${launch(game)}
          ${game.saved ? '<button class="fresh">Start over</button>' : ''}</div>
        </div>
      </div>
      <section>
        <h2>How to play</h2>
        <ol>${game.rules.map(rule => `<li>${rule}</li>`).join('')}</ol>
      </section>
    </article>`
}

const accent = '<svg viewBox="0 0 45 42" aria-hidden="true"><path d="m6 19 4-14m9 20L33 9m-9 27 16-3" stroke="#ffb925" stroke-linecap="round" stroke-width="7"/></svg>'
const accountUser = (): AccountUser | null => {
  try {
    const user = JSON.parse(localStorage.getItem('fag.cloud.user') ?? 'null') as AccountUser | null
    return user?.email ? user : null
  } catch {
    return null
  }
}

function localNote(): string {
  const imported = Number(localStorage.getItem('fag.cloud.importedAt') ?? 0)
  const moved = imported && Date.now() - imported < 7 * 24 * 3600 * 1000
    ? `<p class="local-note moved">Your scores moved over from the old address.</p>` : ''
  return `${moved}<p class="local-note">${icon('device')}Progress saved on this device</p>
    <p class="local-note account-note" data-account-note></p>
    <p class="local-note offline-note" data-offline role="status" hidden></p>`
}

/** Search and groups stay at the top of the screen while the list scrolls. */
function finder(): string {
  return `<div class="finder"><div class="wrap">
    <form class="search" role="search">
      <label class="sr-only" for="find">Search games</label>
      ${icon('search')}
      <input id="find" type="search" placeholder="Search games" autocomplete="off" enterkeyhint="go">
      <kbd aria-hidden="true">/</kbd>
    </form>
    <button class="surprise" aria-label="Surprise me" title="Surprise me">${icon('shuffle')}</button>
    <div class="filters" role="group" aria-label="Filter games">${['All', ...GROUPS].map(name => `<button data-filter="${name}" aria-pressed="false">${name}</button>`).join('')}</div>
  </div></div>`
}

function picker(games: readonly Game[], profile: Profile): string {
  const groups = GROUPS.map(name => {
    const list = games.filter(game => game.category === name).sort((a, b) => a.name.localeCompare(b.name))
    return `<h2 data-group="${name}">${name}</h2>${list.map(game => card(game, profile)).join('')}`
  })
  return `<h1 class="sr-only">Fun &amp; Games</h1>
    ${recents(games, profile)}
    <section class="game-grid" aria-label="Games">${groups.join('')}</section>
    <div class="no-match" hidden><p></p><button data-clear>Show all games</button></div>
    <p class="sr-only" role="status" data-found></p>
    ${localNote()}`
}

function scoresPage(games: readonly Game[], profile: Profile): string {
  const all = achievements(profile, bests())
  const tiers = games.map(game => medalFor(game.id, game.best))
  const total = Object.values(profile.runs).reduce((sum, n) => sum + n, 0)
  const stat = (value: string | number, label: string) => `<div><b>${value}</b><span>${label}</span></div>`
  return `<div class="picker-heading"><h1>My scores${accent}</h1></div>
    <section class="totals" aria-label="Totals">
      ${stat(`${tiers.reduce((sum, tier) => sum + tier, 0)}<small> / ${games.length * 3}</small>`, 'Medals')}
      ${stat(total.toLocaleString(), 'Runs finished')}
    </section>
    <h2 class="section-title">Achievements <small>${all.filter(item => item.done).length} of ${all.length}</small></h2>
    <ul class="achievements">${all.map(item => `<li class="${item.done ? 'done' : ''}">${icon(item.done ? 'trophy' : 'lock')}<div><b>${item.name}</b><span>${item.text}</span></div>${item.done ? '<span class="sr-only">Earned</span>' : ''}</li>`).join('')}</ul>
    ${profile.recent.length ? `<h2 class="section-title">Recent bests</h2>
    <ul class="recent">${profile.recent.slice(0, 6).map(item => {
      const game = games.find(entry => entry.id === item.id)
      const [y, m, d] = item.day.split('-').map(Number)
      return game ? `<li><b>${item.score.toLocaleString()}</b><span>${game.name}</span><small>${new Date(y, m - 1, d).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}</small></li>` : ''
    }).join('')}</ul>` : ''}
    <h2 class="section-title">Games</h2>
    <section class="score-list">${games.map(game => {
      const target = nextMedal(game.id, game.best)
      return `<article>
        ${cover(game)}
        <div><h3>${game.name}</h3>
          <span class="high-score">${icon('trophy')}<span>Best <b>${game.best.toLocaleString()}</b></span></span>
          ${game.note ? `<span class="note">${game.note}</span>` : ''}
          <span class="note">${target ? `${target.name} at ${target.target.toLocaleString()}` : 'All medals earned'}</span></div>
        ${medals(game)}
        ${launch(game)}
      </article>`
    }).join('')}</section>
    ${localNote()}`
}

export function renderArcade(app: HTMLElement, path: string): void {
  const games: readonly Game[] = library()
  const profile = loadProfile()
  const game = games.find(item => path === `/games/${item.id}`)
  const scores = path === '/scores'
  document.title = `${game?.name ?? (scores ? 'My scores' : 'Pick a game')} · Fun & Games`
  app.innerHTML = `<div class="arcade">
    <header class="bar">
      <div class="wrap">
        <a class="brand" href="#/"><img src="${logo}" alt="">Fun <span>&amp;</span> Games</a>
        <nav aria-label="Arcade">
          <a href="#/" ${scores ? '' : 'aria-current="page"'}>${icon('games')}Games</a>
          <a href="#/scores" ${scores ? 'aria-current="page"' : ''}>${icon('trophy')}My scores</a>
        </nav>
        <button class="round" data-account></button>
        <button class="round" data-theme></button>
        <button class="round" data-sound></button>
      </div>
    </header>
    ${game || scores ? '' : finder()}
    <main class="wrap">${game ? detail(game) : scores ? scoresPage(games, profile) : picker(games, profile)}</main>
  </div>`
  const sound = app.querySelector<HTMLButtonElement>('[data-sound]')!
  const theme = app.querySelector<HTMLButtonElement>('button[data-theme]')!
  function syncTheme() {
    const pref = loadTheme()
    const dark = applyTheme() === 'dark'
    theme.innerHTML = icon(dark ? 'sun' : 'moon')
    theme.ariaLabel = theme.title = themeLabel(pref)
  }
  syncTheme()
  theme.onclick = () => {
    cycleTheme()
    syncTheme()
  }
  function syncSound() {
    const muted = loadMuted()
    sound.innerHTML = icon(muted ? 'muted' : 'sound')
    sound.ariaLabel = sound.title = muted ? 'Turn sound on' : 'Mute sound'
    setMuted(muted)
  }
  syncSound()
  sound.onclick = () => {
    saveMuted(!loadMuted())
    syncSound()
    sfx('land')
  }

  const account = app.querySelector<HTMLButtonElement>('[data-account]')!
  const accountNote = app.querySelector<HTMLElement>('[data-account-note]')
  function syncAccount() {
    const user = accountUser()
    account.innerHTML = icon(user ? 'check' : 'user')
    account.setAttribute('aria-label', user ? `Signed in as ${user.email}. Tap to sign out` : 'Sign in with Google to back up scores')
    account.title = user ? `${user.email} — sign out` : 'Sign in (optional)'
    account.classList.toggle('on', Boolean(user))
    if (accountNote) {
      accountNote.innerHTML = user
        ? `${icon('check')}Signed in as <b>${user.name}</b>${user.lastSync ? ` · backed up ${new Date(user.lastSync).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}` : ''}`
        : `${icon('user')}Optional: sign in to back up scores on every device.`
    }
  }
  syncAccount()
  account.onclick = async () => {
    account.disabled = true
    try {
      // Firebase loads only when the player asks for it, so the arcade stays light.
      const cloud = await import('./cloud/cloud.ts')
      if (cloud.accountUser()) await cloud.signOutCloud()
      else await cloud.signInCloud()
    } catch {
      if (accountNote) accountNote.textContent = 'Could not sign in just now. Keep playing — progress is saved on this device.'
    } finally {
      account.disabled = false
      syncAccount()
    }
  }

  const filters = [...app.querySelectorAll<HTMLButtonElement>('[data-filter]')]
  function filter(name: string) {
    const known = filters.some(button => button.dataset.filter === name) ? name : 'All'
    filters.forEach(button => { button.ariaPressed = String(button.dataset.filter === known) })
    app.querySelectorAll<HTMLElement>('.game-card').forEach(item => { item.hidden = known !== 'All' && item.dataset.category !== known })
    app.querySelectorAll<HTMLElement>('[data-group]').forEach(item => { item.hidden = known !== 'All' && item.dataset.group !== known })
    const recent = app.querySelector<HTMLElement>('.recents')
    if (recent) recent.hidden = known !== 'All'
  }
  const find = app.querySelector<HTMLInputElement>('#find')
  if (find) {
    const cards = [...app.querySelectorAll<HTMLElement>('.game-card')]
    const grid = app.querySelector<HTMLElement>('.game-grid')!
    const usual = [...grid.children]
    const none = app.querySelector<HTMLElement>('.no-match')!
    let found: string[] = []
    // Searching looks through every game, whatever filter is on.
    const search = () => {
      const query = find.value.trim()
      app.querySelector('.arcade')!.classList.toggle('searching', Boolean(query))
      found = query ? searchGames(games, query) : []
      none.hidden = !query || found.length > 0
      none.querySelector('p')!.textContent = `No games match “${query}”.`
      app.querySelector('[data-found]')!.textContent = query ? `${found.length} ${found.length === 1 ? 'game' : 'games'} found` : ''
      if (!query) {
        // Put the cards and headings back in their usual order.
        usual.forEach(item => grid.append(item))
        filter(sessionStorage.getItem(FILTER_KEY) ?? 'All')
        return
      }
      cards.forEach(item => { item.hidden = !found.includes(item.dataset.game!) })
      for (const id of found) grid.append(cards.find(item => item.dataset.game === id)!)
      window.scrollTo(0, 0)
    }
    find.oninput = search
    find.form!.onsubmit = event => {
      event.preventDefault()
      if (found.length) go(`/play/${found[0]}`)
    }
    find.onkeydown = event => {
      if (event.key !== 'Escape') return
      event.preventDefault()
      find.value = ''
      search()
      find.blur()
    }
    none.querySelector('button')!.onclick = () => {
      find.value = ''
      search()
      find.focus()
    }
    const jump = (event: KeyboardEvent) => {
      if (!find.isConnected) return document.removeEventListener('keydown', jump)
      if (event.key !== '/' || event.metaKey || event.ctrlKey || event.altKey || event.target instanceof HTMLInputElement) return
      event.preventDefault()
      find.focus()
    }
    document.addEventListener('keydown', jump)
  }
  if (filters.length) filter(sessionStorage.getItem(FILTER_KEY) ?? 'All')
  filters.forEach(button => button.onclick = () => {
    sessionStorage.setItem(FILTER_KEY, button.dataset.filter!)
    // Picking a group ends a search, and shows the group from its first game.
    if (find?.value) {
      find.value = ''
      find.dispatchEvent(new Event('input'))
    }
    filter(button.dataset.filter!)
    window.scrollTo(0, 0)
  })
  app.querySelector('.surprise')?.addEventListener('click', () => {
    go(`/play/${games[Math.floor(Math.random() * games.length)].id}`)
  })
  app.querySelector('.fresh')?.addEventListener('click', () => {
    if (game && confirm('Start a new run? Your best score stays.')) {
      game.reset()
      go(`/play/${game.id}`)
    }
  })
}
