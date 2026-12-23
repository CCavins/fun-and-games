import './styles/arcade.css'
import { go } from './router.ts'
import { searchGames } from './search.ts'
import { loadMuted, saveMuted } from './storage.ts'
import { bests, library, type Game } from './games.ts'
import { setMuted, sfx } from './game/audio.ts'
import { fruitArt } from './merge/fruits.ts'
import { icon } from './icons.ts'
import { MEDALS, TIERS, medalFor, nextMedal, type GameId } from './medals.ts'
import { achievements, currentStreak, dailyGame, dailyGoals, loadProfile, type Profile } from './profile.ts'
import { covers } from './covers.ts'
import { applyTheme, cycleTheme, loadTheme, themeLabel } from './theme.ts'
// Match the HTML favicon's external URL so parallel builds never inline a second copy.
import logo from './favicon.svg?no-inline'

const FILTER_KEY = 'fag.filter'

function cover(game: Game): string {
  const art = covers[game.id]
  const scene = art ? `<img src="${art}" alt="" loading="lazy" decoding="async" width="720" height="402">`
    : game.id === 'merge' ? [4, 8, 32, 128].map(value => `<i class="fruit">${fruitArt(value)}</i>`).join('')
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
  const fresh = 'isNew' in game && game.isNew && !profile.opened.includes(game.id)
  return `<article class="game-card" data-game="${game.id}" data-category="${game.category}">
    ${cover(game)}
    ${fresh ? '<span class="tag new">New</span>' : game.saved ? '<span class="tag">In progress</span>' : ''}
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

function feature(game: Game, kind: string, line: string, href: string, action: string): string {
  return `<article class="feature">
    ${cover(game)}
    <div>
      <p class="kicker">${kind}</p>
      <h2>${game.name}</h2>
      <p>${line}</p>
      <a class="launch-btn" href="${href}" aria-label="${action} ${game.name}">${icon('play')}${action}</a>
    </div>
  </article>`
}

function spotlight(games: readonly Game[], profile: Profile): string {
  const last = games.find(game => game.id === profile.last)
  const current = last?.saved ? last : games.find(game => game.saved) ?? last
  const target = current && nextMedal(current.id, current.best)
  const main = current
    ? feature(current, current.saved ? 'Pick up where you left off' : 'Play again',
      target ? `${target.name} medal at ${target.target.toLocaleString()}` : `Gold earned · Best ${current.best.toLocaleString()}`,
      `#/play/${current.id}`, current.saved ? 'Continue' : 'Play')
    : feature(games[0], 'Start here', games[0].description, `#/play/${games[0].id}`, 'Play')
  const daily = games.find(game => game.id === dailyGame(games.filter(item => item.daily).map(item => item.id)))!
  const goals = dailyGoals(profile)
  const streak = currentStreak(profile)
  const done = goals.filter(goal => goal.done).length
  return `<section class="spotlight" aria-label="Today">
    ${main}
    ${feature(daily, 'Daily challenge', profile.today.daily ? 'Finished today. Try to beat it!' : 'Same setup for everyone, new every day', '#/daily', profile.today.daily ? 'Replay' : 'Play')}
    <article class="goals">
      <header><h2>Daily goals</h2><span class="streak${streak ? ' lit' : ''}">${icon('flame')}${streak ? `${streak}-day streak` : 'Start a streak'}</span></header>
      <ul>${goals.map(goal => `<li class="${goal.done ? 'done' : ''}">
        <span class="tick">${goal.done ? icon('check') : ''}</span>
        <span>${goal.game ? `<a href="${goal.game === 'daily' ? '#/daily' : `#/play/${goal.game}`}">${goal.text}</a>` : goal.text}</span>
        <small>${goal.done ? 'Done' : `${goal.now.toLocaleString()} / ${goal.need.toLocaleString()}`}</small>
        <progress max="${goal.need}" value="${goal.now}" aria-label="${goal.text}"></progress>
      </li>`).join('')}</ul>
      <p class="sr-only">${done} of 3 goals done today.</p>
    </article>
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
const localNote = `<p class="local-note">${icon('device')}Progress saved on this device</p><p class="local-note offline-note" data-offline role="status" hidden></p>`

function picker(games: readonly Game[], profile: Profile): string {
  const categories = ['All', ...new Set(games.map(game => game.category))]
  return `<h1 class="sr-only">Fun &amp; Games</h1>
    <form class="search" role="search">
      <label class="sr-only" for="find">Search games</label>
      ${icon('search')}
      <input id="find" type="search" placeholder="Search games" autocomplete="off" enterkeyhint="go">
      <kbd aria-hidden="true">/</kbd>
    </form>
    ${spotlight(games, profile)}
    <div class="picker-heading">
      <h2>Pick a game${accent}</h2>
      <button class="surprise">${icon('shuffle')}Surprise me</button>
    </div>
    <div class="filters" role="group" aria-label="Filter games">${categories.map(name => `<button data-filter="${name}" aria-pressed="false">${name}</button>`).join('')}</div>
    <section class="game-grid" aria-label="Games">${games.map(game => card(game, profile)).join('')}</section>
    <div class="no-match" hidden><p></p><button data-clear>Show all games</button></div>
    <p class="sr-only" role="status" data-found></p>
    ${localNote}`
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
      ${stat(currentStreak(profile), 'Day streak')}
      ${stat(profile.streak.best, 'Best streak')}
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
    ${localNote}`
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
        <button class="round" data-theme></button>
        <button class="round" data-sound></button>
      </div>
    </header>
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

  const filters = [...app.querySelectorAll<HTMLButtonElement>('[data-filter]')]
  function filter(name: string) {
    const known = filters.some(button => button.dataset.filter === name) ? name : 'All'
    filters.forEach(button => { button.ariaPressed = String(button.dataset.filter === known) })
    app.querySelectorAll<HTMLElement>('.game-card').forEach(item => { item.hidden = known !== 'All' && item.dataset.category !== known })
  }
  const find = app.querySelector<HTMLInputElement>('#find')
  if (find) {
    const cards = [...app.querySelectorAll<HTMLElement>('.game-card')]
    const grid = app.querySelector<HTMLElement>('.game-grid')!
    const none = app.querySelector<HTMLElement>('.no-match')!
    let found: string[] = []
    // Searching looks through every game, whatever filter is on.
    const search = () => {
      const query = find.value.trim()
      app.querySelector('main')!.classList.toggle('searching', Boolean(query))
      found = query ? searchGames(games, query) : []
      none.hidden = !query || found.length > 0
      none.querySelector('p')!.textContent = `No games match “${query}”.`
      app.querySelector('[data-found]')!.textContent = query ? `${found.length} ${found.length === 1 ? 'game' : 'games'} found` : ''
      if (!query) {
        // Put the cards back in their usual order.
        cards.forEach(item => grid.append(item))
        filter(sessionStorage.getItem(FILTER_KEY) ?? 'All')
        return
      }
      cards.forEach(item => { item.hidden = !found.includes(item.dataset.game!) })
      for (const id of found) grid.append(cards.find(item => item.dataset.game === id)!)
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
    filter(button.dataset.filter!)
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
