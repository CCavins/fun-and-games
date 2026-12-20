import './styles/main.css'
import { currentRoute, go } from './router.ts'
import { clearRun, hasSavedRun, loadBest } from './storage.ts'
import { mountPlay, type PlayHandle } from './game/play.ts'

const app = document.querySelector<HTMLDivElement>('#app')!
let play: PlayHandle | null = null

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
      <a class="hero-card" href="#/games/siege">
        <div class="hero-art" aria-hidden="true">
          <span class="path-line"></span>
          <span class="turret t1"></span>
          <span class="turret t2"></span>
          <span class="turret t3"></span>
        </div>
        <div class="hero-copy">
          <p class="eyebrow">Endless defense</p>
          <h2>Siege Run</h2>
          <p>Build on the pads, upgrade as the lane thickens, and chase a higher score. There is no last wave.</p>
          <span class="play-link">${hasSavedRun() ? 'Continue' : 'Play'}</span>
        </div>
      </a>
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
      <p class="eyebrow">Endless tower defense</p>
      <h1>Siege Run</h1>
      <p class="lede">Enemies pour down a fixed lane toward the keep. Start with Bolt, Cannon, and Frost, then unlock another tower every 10 cleared waves.</p>
      <ul class="rules">
        <li>Tap a pad, then a tower in the tray.</li>
        <li>Tap a built tower to upgrade. Level 3 opens a specialty, and towers can reach level 30. Upgrades past level 8 cost much more.</li>
        <li>Mine plants up to 6 traps on the path. Rush makes towers fire faster for 8 seconds. Nova slows every enemy for 3 seconds.</li>
        <li>Each power spends a charge. Charges refill over time, up to 3. Rush and Nova also have a short cooldown.</li>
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
