import spider from './covers/spider.webp'
import freecell from './covers/freecell.webp'
import poker from './covers/poker.webp'
import bounce from './covers/bounce.webp'
import caught from './covers/catch.webp'
import dash from './covers/dash.webp'
import echo from './covers/echo.webp'
import match from './covers/match.webp'
import pop from './covers/pop.webp'
import comet from './covers/comet.webp'
import rampart from './covers/rampart.webp'
import slide from './covers/slide.webp'
import snake from './covers/snake.webp'
import stack from './covers/stack.webp'
import swarm from './covers/swarm.webp'
import words from './covers/words.webp'
import keep from './styles/keep.svg'
import trail from './covers/trail.webp'
import nova from './covers/nova.webp'
import ridge from './covers/ridge.webp'
import pantry from './covers/pantry.webp'
import gems from './covers/gems.webp'
import sweep from './covers/sweep.webp'
import solitaire from './covers/solitaire.webp'
import peaks from './covers/peaks.webp'
import golf from './covers/golf.webp'
import blackjack from './covers/blackjack.webp'
import pinball from './covers/pinball.webp'
import fling from './covers/fling.webp'
import swing from './covers/swing.webp'
import hop from './covers/hop.webp'
import jigsaw from './covers/jigsaw.webp'
import merge from './covers/merge.webp'

/** Illustrated covers. Siege Run draws its backdrop in CSS. */
export const covers: Partial<Record<string, string>> = { pinball, fling, swing, solitaire, peaks, golf, blackjack, spider, freecell, poker, sweep, gems, pantry, ridge, trail, nova, bounce, catch: caught, dash, echo, hop, jigsaw, match, pop, rampart, slide, snake, stack, swarm, comet, words, merge }

/** What fills the space beside each board on wide screens. */
export const backdrops: Partial<Record<string, string>> = {
  ...Object.fromEntries(Object.entries(covers).map(([id, cover]) => [id, `url("${cover}")`])),
  siege: `url("${keep}")`

}
