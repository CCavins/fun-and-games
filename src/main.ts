import '@fontsource-variable/outfit'
import './styles/main.css'
import './styles/menu.css'
import { applyTheme, watchTheme } from './theme.ts'
import { refreshAccount, renderArcade } from './arcade.ts'
import { library } from './games.ts'
import { backdrops } from './covers.ts'
import { dailyGame, openGame } from './profile.ts'
import { enterDaily, leaveDaily } from './slot.ts'
import { currentRoute } from './router.ts'
import { focusOffline, registerOffline, reloadLatest } from './offline.ts'
import { loadedFine, shouldReload } from './recover.ts'
import { applyImportedScores } from './cloud/import.ts'

applyTheme()
watchTheme(() => {
  if (!/^\/(play|daily)/.test(currentRoute())) void render()
})

const app = document.querySelector<HTMLDivElement>('#app')!
let play: { destroy(): void } | null = null
let visit = 0
/** The visit whose game is still downloading, if any. */
let loading = 0

async function render(): Promise<void> {
  const current = ++visit
  loading = 0
  play?.destroy()
  play = null
  leaveDaily()
  const path = currentRoute()
  window.scrollTo(0, 0)
  document.body.dataset.route = path
  document.body.classList.remove('route-in')
  void document.body.offsetWidth
  document.body.classList.add('route-in')
  const games = library()
  const featured = path === '/daily' ? dailyGame(games.filter(item => item.daily).map(item => item.id)) : ''
  const game = games.find(item => path === `/play/${item.id}` || item.id === featured)
  if (game && backdrops[game.id]) {
    document.body.dataset.backdrop = game.id
    document.body.style.setProperty('--backdrop', backdrops[game.id]!)
  } else delete document.body.dataset.backdrop
  if (!game) {
    renderArcade(app, path)
    focusOffline('')
    return
  }
  focusOffline(game.id)
  if (featured) enterDaily(featured)
  openGame(game.id, Boolean(featured))
  document.title = `${game.name} · Fun & Games`
  app.innerHTML = '<p class="loading" role="status">Loading…</p>'
  loading = current
  try {
    const mounted = await game.mount(app)
    // The player may have left while the game was still downloading.
    if (current === visit) {
      play = mounted
      loading = 0
      loadedFine()
    } else {
      mounted.destroy()
      // The late game drew over the page. A newer one still on its way will replace it.
      if (!loading) void render()
    }
  } catch (error) {
    console.error(error)
    if (current !== visit) return
    loading = 0
    if (shouldReload(game.id, navigator.onLine)) {
      app.innerHTML = '<p class="loading" role="status">Updating…</p>'
      void reloadLatest(() => current === visit)
      return
    }
    app.innerHTML = `<div class="loading" role="alert"><p>${game.name} couldn’t load. Connect once so it can be saved on this device, then try again.</p><button class="primary">Try again</button> <a href="#/">Back to games</a></div>`
    const again = app.querySelector('button')!
    again.onclick = () => {
      again.disabled = true
      again.textContent = 'Trying…'
      void reloadLatest()
    }
  }
}

window.addEventListener('hashchange', () => void render())
// Scores carried over from the old address land before anything is drawn.
applyImportedScores()
window.addEventListener('fag-account', event => {
  if (/^\/(play|daily)/.test(currentRoute())) return
  // Redrawing makes every cover blink, so only do it when a backup brought new scores.
  if (!(event as CustomEvent<{ changed: boolean }>).detail.changed) return refreshAccount()
  const place = window.scrollY
  void render()
  document.body.classList.remove('route-in')
  window.scrollTo(0, place)
})
void render()
registerOffline()
// Restore a sign-in and sync in the background; the arcade never waits for it.
window.setTimeout(() => {
  void import('./cloud/cloud.ts').then(cloud => cloud.initCloud()).catch(() => {})
}, 2500)
