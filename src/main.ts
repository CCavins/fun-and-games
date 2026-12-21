import '@fontsource-variable/outfit'
import './styles/main.css'
import { renderArcade } from './arcade.ts'
import { currentRoute, go } from './router.ts'
import { mountPlay } from './game/play.ts'
import { mountHop } from './hop/play.ts'

const app = document.querySelector<HTMLDivElement>('#app')!
let play: { destroy(): void } | null = null

function render(): void {
  play?.destroy()
  play = null
  const path = currentRoute()
  window.scrollTo(0, 0)
  document.body.dataset.route = path
  document.body.classList.remove('route-in')
  void document.body.offsetWidth
  document.body.classList.add('route-in')
  if (path === '/play/hop') {
    document.title = 'Cloud Hop · Fun & Games'
    play = mountHop(app)
    return
  }
  if (path === '/play/siege') {
    document.title = 'Siege Run · Fun & Games'
    play = mountPlay(app, () => go('/'))
    return
  }
  renderArcade(app, path)
}

window.addEventListener('hashchange', render)
render()
