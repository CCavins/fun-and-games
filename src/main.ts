import '@fontsource-variable/outfit'
import './styles/main.css'
import './styles/menu.css'
import { applyTheme, watchTheme } from './theme.ts'
import { renderArcade } from './arcade.ts'
import { currentRoute, go } from './router.ts'
import { mountPlay } from './game/play.ts'
import { mountHop } from './hop/play.ts'
import { mountMerge } from './merge/play.ts'
import { mountBounce } from './bounce/play.ts'
import { mountStack } from './stack/play.ts'
import { mountMatch } from './match/play.ts'
import { mountSnake } from './snake/play.ts'
import { mountPop } from './pop/play.ts'
import { mountEcho } from './echo/play.ts'
import { mountCatch } from './catch/play.ts'
import { mountSlide } from './slide/play.ts'
import { mountDash } from './dash/play.ts'

applyTheme()
watchTheme(() => {
  if (!play) render()
})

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
  if (path === '/play/merge') {
    document.title = 'Berry Merge · Fun & Games'
    play = mountMerge(app)
    return
  }
  if (path === '/play/bounce') {
    document.title = 'Brick Bounce · Fun & Games'
    play = mountBounce(app)
    return
  }
  if (path === '/play/stack') {
    document.title = 'Moon Stack · Fun & Games'
    play = mountStack(app)
    return
  }
  if (path === '/play/match') {
    document.title = 'Lantern Match · Fun & Games'
    play = mountMatch(app)
    return
  }
  if (path === '/play/snake') {
    document.title = 'Garden Snake · Fun & Games'
    play = mountSnake(app)
    return
  }
  if (path === '/play/pop') {
    document.title = 'Pond Pop · Fun & Games'
    play = mountPop(app)
    return
  }
  if (path === '/play/echo') {
    document.title = 'Echo Chime · Fun & Games'
    play = mountEcho(app)
    return
  }
  if (path === '/play/catch') {
    document.title = 'Star Catch · Fun & Games'
    play = mountCatch(app)
    return
  }
  if (path === '/play/slide') {
    document.title = 'Tile Slide · Fun & Games'
    play = mountSlide(app)
    return
  }
  if (path === '/play/dash') {
    document.title = 'Lane Dash · Fun & Games'
    play = mountDash(app)
    return
  }
  renderArcade(app, path)
}

window.addEventListener('hashchange', render)
render()
