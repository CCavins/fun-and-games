import './styles/arcade.css'
import { go } from './router.ts'
import { clearRun, hasSavedRun, loadBest, loadMuted, saveMuted } from './storage.ts'
import { setMuted, sfx } from './game/audio.ts'
import { loadClimb, saveClimb } from './hop/storage.ts'
import { startClimb } from './hop/game.ts'
import { icon } from './icons.ts'
// Match the HTML favicon's external URL so parallel builds never inline a second copy.
import logo from './favicon.svg?no-inline'

function library() {
  const hop = loadClimb()
  const siege = loadBest()
  return [
    {
      id: 'hop', name: 'Cloud Hop', category: 'Casual', symbol: 'cloud',
      description: 'Hop between clouds and collect stars.',
      best: hop.best, saved: Boolean(hop.saved),
      reset: () => saveClimb(startClimb()),
      rules: [
        'Tap anywhere on the sky or press Space when the moving cloud is above the bunny. The cloud glows green when you can land.',
        'Each hop earns 10 points. Land in the middle for 5 extra points. Every fifth cloud carries a star worth 25 more.',
        'Take your time. Clouds get faster and smaller as you climb, but there’s no timer. You get three misses per run.',
      ],
    },
    {
      id: 'siege', name: 'Siege Run', category: 'Strategy', symbol: 'shield',
      description: 'Defend your keep against endless waves.',
      best: siege.score, saved: hasSavedRun(), reset: clearRun,
      rules: [
        'Tap a + pad and pick a tower. The first wave waits for you to build. Call waves early to earn extra gold.',
        'Tap a tower to upgrade or switch its aim. First targets the enemy nearest the keep. Strong targets the most remaining health in range.',
        'Choose a specialty at level 3. Upgrades cost more after level 8 and stop at 30.',
        'Each power costs one shared charge. You get one every 11 seconds, up to three. Plant up to six mines on the road with no cooldown.',
        'Rush increases fire rate by 40% for 8 seconds. Nova slows current enemies by 60% for 3 seconds. Both powers need enemies on the road and take 8 seconds to recharge.',
        'A boss arrives every 10 waves. Clear waves 10, 20, 30 and 40 to unlock Arc, Longbow, Flame and Lance. The run ends at zero lives.',
      ],
    },
  ] as const
}

type Game = ReturnType<typeof library>[number]

function cover(game: Game): string {
  return `<div class="cover ${game.id}-art" aria-hidden="true">
    <div class="scene">
      ${game.id === 'hop' ? '<i class="fluff"></i><i class="fluff"></i><i class="star"></i><i class="star"></i><i class="star"></i>' : ''}
      <i class="character"></i>
    </div>
    <span class="genre">${icon(game.symbol)}${game.category}</span>
  </div>`
}

function launch(game: Game): string {
  const label = game.saved ? 'Continue' : 'Play'
  return `<a class="launch-btn" href="#/play/${game.id}" aria-label="${label} ${game.name}">${icon('play')}${label}</a>`
}

function card(game: Game): string {
  return `<article class="game-card">
    ${cover(game)}
    <div class="summary">
      <div class="title-line">
        <h2>${game.name}</h2>
        <a class="info" href="#/games/${game.id}" aria-label="How to play ${game.name}" title="How to play">${icon('info')}</a>
      </div>
      <p>${game.description}</p>
      <div class="card-actions">
        <span class="high-score">${icon('trophy')} Best <b>${game.best.toLocaleString()}</b></span>
        ${launch(game)}
      </div>
    </div>
  </article>`
}

function detail(game: Game): string {
  return `<a class="all-games" href="#/">${icon('back')} All games</a>
    <article class="details">
      <div>${cover(game)}
        <div class="summary">
          <h1>${game.name}</h1>
          <p>${game.description}</p>
          ${launch(game)}
          ${game.saved ? '<button class="fresh">Start over</button>' : ''}
        </div>
      </div>
      <section>
        <h2>How to play</h2>
        <ol>${game.rules.map(rule => `<li>${rule}</li>`).join('')}</ol>
      </section>
    </article>`
}

function picker(games: ReturnType<typeof library>, scores: boolean): string {
  return `<div class="picker-heading">
      <h1>${scores ? 'My scores' : 'Pick a game'}<svg viewBox="0 0 45 42" aria-hidden="true"><path d="m6 19 4-14m9 20L33 9m-9 27 16-3" stroke="#ffb925" stroke-linecap="round" stroke-width="7"/></svg></h1>
      ${scores ? '' : `<button class="surprise">${icon('shuffle')}Surprise me</button>`}
    </div>
    ${scores ? `<section class="score-list">${games.map(item => `
      <article>
        ${cover(item)}
        <div><h2>${item.name}</h2><span class="high-score">${icon('trophy')} Best score <b>${item.best.toLocaleString()}</b></span>
        ${item.id === 'siege' ? `<span>Best wave <b>${loadBest().wave}</b></span>` : ''}</div>
        ${launch(item)}
      </article>`).join('')}</section>` :
      `<section class="game-grid" aria-label="Games">${games.map(card).join('')}</section>`}
    <p class="local-note"><svg class="glyph" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="5" y="2" width="14" height="20" rx="3"/><path d="m9 11 2 2 4-4m-4 9h2"/></svg>Progress saved on this device</p>`
}

export function renderArcade(app: HTMLElement, path: string): void {
  const games = library()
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
        <button class="round" data-sound></button>
      </div>
    </header>
    <main class="wrap">${game ? detail(game) : picker(games, scores)}</main>
  </div>`
  const sound = app.querySelector<HTMLButtonElement>('[data-sound]')!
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
