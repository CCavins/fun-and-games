import '@fontsource-variable/outfit'
import './styles/main.css'
import './styles/menu.css'
import { applyTheme, watchTheme } from './theme.ts'
import { renderArcade } from './arcade.ts'
import { library } from './games.ts'
import { currentRoute } from './router.ts'

applyTheme()
watchTheme(() => {
  if (!currentRoute().startsWith('/play/')) void render()
})

const app = document.querySelector<HTMLDivElement>('#app')!
let play: { destroy(): void } | null = null
let visit = 0

async function render(): Promise<void> {
  const current = ++visit
  play?.destroy()
  play = null
  const path = currentRoute()
  window.scrollTo(0, 0)
  document.body.dataset.route = path
  document.body.classList.remove('route-in')
  void document.body.offsetWidth
  document.body.classList.add('route-in')
  const game = library().find(item => path === `/play/${item.id}`)
  if (!game) {
    renderArcade(app, path)
    return
  }
  document.title = `${game.name} · Fun & Games`
  app.innerHTML = '<p class="loading" role="status">Loading…</p>'
  try {
    const mounted = await game.mount(app)
    // The player may have left while the game was still downloading.
    if (current === visit) play = mounted
    else {
      mounted.destroy()
      void render()
    }
  } catch (error) {
    console.error(error)
    if (current !== visit) return
    app.innerHTML = `<div class="loading" role="alert"><p>${game.name} couldn’t load. Check your connection and try again.</p><button class="primary">Try again</button> <a href="#/">Back to games</a></div>`
    app.querySelector('button')!.onclick = () => location.reload()
  }
}

window.addEventListener('hashchange', () => void render())
void render()
