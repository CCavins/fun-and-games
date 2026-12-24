/** Words people might type that aren't in a game's name or description. */
const ALSO: Record<string, string> = {
  fling: 'launch cannon penguin flying distance upgrades coins flash toss learn to fly',
  swing: 'rope swing monkey jungle one touch tap hold stickman hook',
  pinball: 'pin ball flippers bumpers arcade table space haunted jungle ghost multiball',
  solitaire: 'klondike cards patience card game',
  peaks: 'tripeaks cards pyramid card game',
  golf: 'golf solitaire cards card game',
  blackjack: 'twenty one 21 cards dealer hit stand card game',
  spider: 'spider solitaire patience cards card game suits',
  freecell: 'free cell solitaire patience cards card game',
  poker: 'video poker jacks or better cards card game casino draw',
  sweep: 'minesweeper mines mine flag bomb puzzle meadow burrow',
  gems: 'tetris tetromino blocks falling puzzle lines rows gems jewels stack',
  pantry: 'pacman pac-man pac man maze chase ghosts dots pellets arcade mouse cats cheese',
  ridge: 'racing driving endless truck jumps stunts flips backflip gas speed demolition demolisher ramp side scroller scrolling',
  trail: 'platformer side scroller scrolling jumping run fox mario adventure',
  nova: 'shooter shmup side scroller scrolling space ship spaceship gradius lasers boss',
  rampart: 'castle defense side scroller scrolling army knight war battle troops',
  siege: 'tower defense td castle turret cannon',
  swarm: 'survivor bugs shooter forest',
  comet: 'space planets gravity putt',
  words: 'spelling letters dictionary boggle',
  hop: 'bunny rabbit jump jumping sky space',
  merge: '2048 fruit numbers',
  bounce: 'breakout ball paddle arkanoid',
  stack: 'tower blocks building timing',
  match: 'memory pairs',
  snake: 'worm classic',
  pop: 'bubble shooter frog colors',
  echo: 'music simon memory singing song animals rhythm',
  catch: 'basket raccoon falling meteors',
  jigsaw: 'jigsaw jigsawcard puzzle pieces cards photo picture painting art swap solitaire',
  slide: 'fifteen sliding jigsaw picture',
  dash: 'runner racing kart driving car',
}

interface Entry { id: string; name: string; category: string; description: string }

/** One letter wrong, missing, extra or swapped still counts for longer words. */
function near(a: string, b: string): boolean {
  if (Math.abs(a.length - b.length) > 1) return false
  let i = 0
  while (i < a.length && a[i] === b[i]) i++
  if (a.slice(i + 1) === b.slice(i + 1) || a.slice(i) === b.slice(i + 1) || a.slice(i + 1) === b.slice(i)) return true
  return a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2)
}

const split = (text: string) => text.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean)

/** Game ids that match every word typed, best match first. */
export function searchGames(games: readonly Entry[], query: string): string[] {
  const typed = split(query)
  if (!typed.length) return []
  const scored = games.map((game, order) => {
    const words = split(game.name)
    const name = [...words, words.join('')]
    const fields: [string[], number][] = [[name, 6], [[...split(game.category), ...split(ALSO[game.id] ?? '')], 3], [split(game.description), 1]]
    let total = words.join('').startsWith(typed.join('')) ? 10 : 0
    for (const word of typed) {
      let best = 0
      for (const [list, weight] of fields) for (const item of list) {
        if (item === word) best = Math.max(best, weight + 2)
        else if (item.startsWith(word)) best = Math.max(best, weight + 1)
        else if (word.length >= 4 && near(word, item)) best = Math.max(best, weight * 0.5)
      }
      if (!best) return { id: game.id, total: 0, order }
      total += best
    }
    return { id: game.id, total, order }
  })
  return scored.filter(item => item.total).sort((a, b) => b.total - a.total || a.order - b.order).map(item => item.id)
}
