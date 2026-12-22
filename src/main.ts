import '@fontsource-variable/outfit'
import './styles/main.css'
import { renderArcade } from './arcade.ts'
import { currentRoute, go } from './router.ts'
import { mountPlay } from './game/play.ts'
import { mountHop } from './hop/play.ts'
import { mountMerge } from './merge/play.ts'
import { mountBounce } from './bounce/play.ts'
import { mountStack } from './stack/play.ts'
import { mountMatch } from './match/play.ts'
import { mountSnake } from './snake/play.ts'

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
  renderArcade(app, path)
}

window.addEventListener('hashchange', render)
render()
