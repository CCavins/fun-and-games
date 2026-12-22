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

/** Illustrated covers. Cloud Hop, Berry Merge and Siege Run draw theirs in CSS. */
export const covers: Partial<Record<string, string>> = { bounce, catch: caught, dash, echo, match, pop, rampart, slide, snake, stack, swarm, comet, words }
