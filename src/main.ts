import './styles/main.css'
import { currentRoute, go } from './router.ts'
import { clearRun, hasSavedRun, loadBest } from './storage.ts'
import { mountPlay } from './game/play.ts'
import { mountHop } from './hop/play.ts'

const app = document.querySelector<HTMLDivElement>('#app')!
let play: { destroy(): void } | null = null

function renderLobby(): void {
  const best = loadBest()
  app.innerHTML = `
    <main class="shell">
      <header class="top">
        <div>
          <p class="eyebrow">Portrait arcade</p>
          <h1>Fun & Games</h1>
        </div>
        <div class="best-pill">Best ${best.score || '—'}</div>
      </header>
      <article class="hero-card">
        <a class="hero-art" href="#/games/siege" aria-label="About Siege Run"></a>
        <div class="hero-copy">
          <p class="eyebrow">Endless defense</p>
          <h2>Siege Run</h2>
          <p>Guard the mountain pass. Build your towers, pick their targets and survive the next siege.</p>
          <div class="launch">
            <a class="primary" href="#/play/siege">${hasSavedRun() ? 'Continue run' : 'Play now'}</a>
            <a class="back" href="#/games/siege">How to play</a>
          </div>
        </div>
      </article>
      <section class="shelf">
        <h3>More games</h3>
        <div class="soon-grid">
          <article class="soon">
            <strong>Drift</strong>
            <span>Coming soon</span>
          </article>
          <article class="soon">
            <strong>Lantern</strong>
            <span>Coming soon</span>
          </article>
          <article class="soon">
            <strong>Relay</strong>
            <span>Coming soon</span>
          </article>
        </div>
      </section>
    </main>
  `
}

function renderDetail(): void {
  const best = loadBest()
  app.innerHTML = `
    <main class="shell detail">
      <a class="back" href="#/">All games</a>
      <div class="hero-art"></div>
      <p class="eyebrow">Endless tower defense</p>
      <h1>Siege Run</h1>
      <p class="lede">Enemies pour down a fixed lane toward the keep. Start with Bolt, Cannon, and Frost, then unlock another tower every 10 cleared waves.</p>
      <ul class="rules">
        <li>Tap a pad, then a tower in the tray.</li>
        <li>Tap a tower to upgrade or switch its aim. First targets the enemy nearest the keep. Strong targets the most remaining health in range.</li>
        <li>Choose a specialty at level 3. Upgrades cost more after level 8 and stop at 30.</li>
        <li>Each power costs one shared charge. You get one every 11 seconds, up to three. Mine lets you plant up to six ground traps on the road, with no cooldown.</li>
        <li>When enemies are on the road, Rush increases fire rate by 40% for 8 seconds. Nova slows current enemies by 60% for 3 seconds. Use Rush again after 8 seconds and Nova after 8 seconds.</li>
        <li>Between waves, tap the gold Call wave button to start early and earn bonus gold. A refresh keeps the current run. Start over abandons it, and your best score stays.</li>
        <li>A boss arrives every 10 waves. The run ends at zero lives.</li>
      </ul>
      <div class="best-row">
        <div><span>Best score</span><strong>${best.score || 0}</strong></div>
        <div><span>Best wave</span><strong>${best.wave || 0}</strong></div>
      </div>
      <a class="primary wide" href="#/play/siege">${hasSavedRun() ? 'Continue run' : 'Play Siege Run'}</a>
      ${hasSavedRun() ? '<button class="ghost wide" data-act="fresh" type="button">Start over</button>' : ''}
    </main>
  `
  app.querySelector<HTMLButtonElement>('[data-act="fresh"]')?.addEventListener('click', () => {
    clearRun()
    go('/play/siege')
  })
}

function render(): void {
  play?.destroy()
  play = null
  const path = currentRoute()
  document.body.dataset.route = path
  document.body.classList.remove('route-in')
  void document.body.offsetWidth
  document.body.classList.add('route-in')
  if (path === '/play/hop') {
    play = mountHop(app)
    return
  }
  if (path === '/play/siege') {
    play = mountPlay(app, () => {
      go('/games/siege')
    })
    return
  }
  if (path === '/games/siege') {
    renderDetail()
    return
  }
  renderLobby()
}

window.addEventListener('hashchange', render)
render()
