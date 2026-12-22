import './styles/arcade.css'
import { go } from './router.ts'
import { clearRun, hasSavedRun, loadBest, loadMuted, saveMuted } from './storage.ts'
import { setMuted, sfx } from './game/audio.ts'
import { loadClimb, saveClimb } from './hop/storage.ts'
import { startClimb } from './hop/game.ts'
import { loadMerge, saveMerge } from './merge/storage.ts'
import { fruitName } from './merge/game.ts'
import { fruitArt } from './merge/fruits.ts'
import { clearBounce, loadBounce } from './bounce/storage.ts'
import { clearStack, loadStack } from './stack/storage.ts'
import { clearMatch, loadMatch } from './match/storage.ts'
import { clearSnake, loadSnake } from './snake/storage.ts'
import { clearPop, loadPop } from './pop/storage.ts'
import { clearEcho, loadEcho } from './echo/storage.ts'
import { clearCatch, loadCatch } from './catch/storage.ts'
import { clearSlide, loadSlide } from './slide/storage.ts'
import { clearDash, loadDash } from './dash/storage.ts'
import { icon } from './icons.ts'
import { applyTheme, cycleTheme, loadTheme, themeLabel } from './theme.ts'
// Match the HTML favicon's external URL so parallel builds never inline a second copy.
import logo from './favicon.svg?no-inline'

function library() {
  const hop = loadClimb()
  const merge = loadMerge()
  const bounce = loadBounce()
  const stack = loadStack()
  const match = loadMatch()
  const snake = loadSnake()
  const pop = loadPop()
  const echo = loadEcho()
  const caught = loadCatch()
  const slide = loadSlide()
  const dash = loadDash()
  const siege = loadBest()
  return [
    {
      id: 'hop', name: 'Cloud Hop', category: 'Casual', symbol: 'cloud' as const,
      description: 'Hop between clouds and collect stars.',
      best: hop.best, saved: Boolean(hop.saved), note: '',
      reset: () => saveClimb(startClimb()),
      rules: [
        'Tap anywhere on the sky or press Space when the moving cloud is above the bunny. The cloud glows green when you can land.',
        'Each hop earns 10 points. Land in the middle for 5 extra points. Every fifth cloud carries a star worth 25 more.',
        'Take your time. Clouds get faster and smaller as you climb, but there’s no timer. You get three misses per run.',
      ],
    },
    {
      id: 'merge', name: 'Berry Merge', category: 'Puzzle', symbol: 'berry' as const,
      description: 'Slide fruit together and grow a bigger harvest.',
      best: merge.best, saved: Boolean(merge.saved),
      note: merge.tile ? `Best fruit ${fruitName(merge.tile)}` : '',
      reset: () => saveMerge(null),
      rules: [
        'Swipe on the board, or use the arrow keys, to slide every fruit. Undo last slide takes back the previous move. A new cherry or strawberry appears after each successful slide.',
        'Two matching fruit merge into the next fruit and add that value to your score. Cherries become strawberries, then blueberries, all the way to a starfruit.',
        'The board saves as you play. The run ends when the board is full and no two neighbors match. Your best score and best fruit stay.',
      ],
    },
    {
      id: 'bounce', name: 'Brick Bounce', category: 'Arcade', symbol: 'brick' as const,
      description: 'Bounce the ball and clear every brick.',
      best: bounce.best, saved: Boolean(bounce.saved),
      note: bounce.level ? `Best level ${bounce.level}` : '',
      reset: clearBounce,
      rules: [
        'Drag across the field, or hold the arrow keys, to move the paddle. A short tap launches the ball, and so do Space and Enter.',
        'Each brick is worth points, and tougher bricks take two hits. Clear the wall to earn a level bonus. Later levels add rows and speed up the ball.',
        'You start with three lives. Missing the paddle costs one life. The run saves between visits, and your best score stays after you start over.',
      ],
    },
    {
      id: 'stack', name: 'Moon Stack', category: 'Casual', symbol: 'moon' as const,
      description: 'Drop moon blocks and build a tall tower.',
      best: stack.best, saved: Boolean(stack.saved),
      note: stack.height ? `Best height ${stack.height}` : '',
      reset: clearStack,
      rules: [
        'Tap the sky, or press Space, to drop the moving block onto the tower.',
        'Any part that hangs past the block below is sliced away, so the next block is narrower. A lined-up drop earns bonus points and can grow the block back.',
        'The run saves as you climb. It ends when a drop misses the tower. Your best score and best height stay after you start over.',
      ],
    },
    {
      id: 'match', name: 'Lantern Match', category: 'Memory', symbol: 'lantern' as const,
      description: 'Flip lanterns and find every matching pair.',
      best: match.best, saved: Boolean(match.saved),
      note: match.round ? `Best round ${match.round}` : '',
      reset: clearMatch,
      rules: [
        'Tap two lanterns to flip them. A matching pair stays lit and scores points. A miss turns both lanterns back over.',
        'Each round has a move limit. Clear the board to reach a larger round with more pairs.',
        'The board saves between visits. The run ends when the moves run out. Your best score and best round stay.',
      ],
    },
    {
      id: 'snake', name: 'Garden Snake', category: 'Arcade', symbol: 'snake' as const,
      description: 'Steer through the garden and eat every berry.',
      best: snake.best, saved: Boolean(snake.saved),
      note: snake.length ? `Best length ${snake.length}` : '',
      reset: clearSnake,
      rules: [
        'Swipe on the garden, tap an arrow, or use the arrow keys to steer. The snake starts when you choose a direction.',
        'Each berry grows the snake and adds points. Later berries are worth more, and the snake speeds up as it grows.',
        'The run ends if the snake hits a wall or its own tail. Progress saves on this device, and your best score stays.',
      ],
    },
    {
      id: 'pop', name: 'Pond Pop', category: 'Puzzle', symbol: 'pond' as const,
      description: 'Pop matching lily pads before the pond locks.',
      best: pop.best, saved: Boolean(pop.saved), note: '',
      reset: clearPop,
      rules: [
        'Tap a lily pad that touches at least two other pads of the same color. The whole group pops and new pads drop in.',
        'Bigger groups score more. A group of three is the smallest pop.',
        'The pond saves as you play. The run ends when no group of three remains. Your best score stays.',
      ],
    },
    {
      id: 'echo', name: 'Echo Chime', category: 'Memory', symbol: 'chime' as const,
      description: 'Watch the chimes, then repeat the pattern.',
      best: echo.best, saved: Boolean(echo.saved),
      note: echo.round ? `Best round ${echo.round}` : '',
      reset: clearEcho,
      rules: [
        'Watch the chimes light up, then tap them in the same order. You can also use keys 1 through 4.',
        'Each round adds one more chime to the pattern and scores more points.',
        'A wrong chime costs a life and replays the pattern. The run ends after three misses. Progress saves on this device.',
      ],
    },
    {
      id: 'catch', name: 'Star Catch', category: 'Arcade', symbol: 'basket' as const,
      description: 'Catch falling stars before they slip past.',
      best: caught.best, saved: Boolean(caught.saved), note: '',
      reset: clearCatch,
      rules: [
        'Drag across the sky, or use the arrow keys, to move the basket.',
        'A plain star is worth 10 points. A gold star is worth 25.',
        'A missed star costs a life. The run ends after three misses. Progress saves on this device.',
      ],
    },
    {
      id: 'slide', name: 'Tile Slide', category: 'Puzzle', symbol: 'tiles' as const,
      description: 'Slide numbered tiles back into order.',
      best: slide.best, saved: Boolean(slide.saved), note: '',
      reset: clearSlide,
      rules: [
        'Tap a tile next to the empty space to slide it into the gap.',
        'Put the numbers in order to solve the board. Fewer moves earn a bigger bonus.',
        'The first boards are 3 by 3. After two solves, a 4 by 4 board appears. Progress saves on this device.',
      ],
    },
    {
      id: 'dash', name: 'Lane Dash', category: 'Casual', symbol: 'lane' as const,
      description: 'Switch lanes and dodge the falling rocks.',
      best: dash.best, saved: Boolean(dash.saved), note: '',
      reset: clearDash,
      rules: [
        'Tap the left or right side of the road, or use the arrow keys, to change lanes.',
        'The score rises as you travel. Rocks fall faster the longer you last.',
        'Hitting a rock costs a life. The run ends after three hits. Progress saves on this device.',
      ],
    },
    {
      id: 'siege', name: 'Siege Run', category: 'Strategy', symbol: 'shield' as const,
      description: 'Defend your keep against endless waves.',
      best: siege.score, saved: hasSavedRun(), note: `Best wave ${siege.wave}`, reset: clearRun,
      rules: [
        'Tap a + pad and pick a tower. The first wave waits for you to build. Call waves early to earn extra gold.',
        'Tap a tower to upgrade or switch its aim. First targets the enemy nearest the keep. Strong targets the most remaining health in range.',
        'Choose a specialty at level 3. Upgrades cost more after level 8 and stop at 30.',
        'Each power costs one shared charge. You get one every 11 seconds, up to three. Plant up to six mines on the road with no cooldown.',
        'Rush increases fire rate by 40% for 8 seconds. Nova slows current enemies by 60% for 3 seconds. Both powers need enemies on the road and take 8 seconds to recharge.',
        'A boss arrives every 10 waves. Clear waves 10, 20, 30 and 40 to unlock Arc, Longbow, Flame and Lance. The run ends at zero lives.',
      ],
    },
  ] as const
}

type Game = ReturnType<typeof library>[number]

function cover(game: Game): string {
  const decor = game.id === 'hop' ? '<i class="fluff"></i><i class="fluff"></i><i class="star"></i><i class="star"></i><i class="star"></i>'
    : game.id === 'merge' ? `<i class="fruit one">${fruitArt(4)}</i><i class="fruit two">${fruitArt(8)}</i><i class="fruit three">${fruitArt(32)}</i><i class="fruit four">${fruitArt(128)}</i>`
    : game.id === 'bounce' ? '<i class="brick"></i><i class="brick"></i><i class="brick"></i><i class="brick"></i><i class="paddle"></i>'
    : game.id === 'stack' ? '<i class="slab"></i><i class="slab"></i><i class="slab"></i><i class="slab"></i>'
    : game.id === 'match' ? '<i class="card"></i><i class="card"></i><i class="card"></i><i class="card"></i>'
    : game.id === 'snake' ? '<i class="berry"></i><i class="coil"></i><i class="coil"></i><i class="coil"></i>'
    : game.id === 'pop' ? '<i class="drop"></i><i class="drop"></i><i class="drop"></i><i class="drop"></i><i class="drop"></i>'
    : game.id === 'echo' ? '<i class="bell"></i><i class="bell"></i><i class="bell"></i><i class="bell"></i>'
    : game.id === 'catch' ? '<i class="falling"></i><i class="falling"></i><i class="falling"></i><i class="basket"></i>'
    : game.id === 'slide' ? '<i class="num">1</i><i class="num">2</i><i class="num">3</i><i class="num">4</i>'
    : game.id === 'dash' ? '<i class="road"></i><i class="rock"></i><i class="rider"></i>'
    : ''
  return `<div class="cover ${game.id}-art" aria-hidden="true">
    <div class="scene">
      ${decor}
      <i class="character"></i>
    </div>
    <span class="genre">${icon(game.symbol)}${game.category}</span>
  </div>`
}

function launch(game: Game): string {
  const label = game.saved ? 'Continue' : 'Play'
  return `<a class="launch-btn" href="#/play/${game.id}" aria-label="${label} ${game.name}">${icon('play')}${label}</a>`
}

function card(game: Game): string {
  return `<article class="game-card">
    ${cover(game)}
    <div class="summary">
      <div class="title-line">
        <h2>${game.name}</h2>
        <a class="info" href="#/games/${game.id}" aria-label="How to play ${game.name}" title="How to play">${icon('info')}</a>
      </div>
      <p>${game.description}</p>
      <div class="card-actions">
        <span class="high-score">${icon('trophy')} Best <b>${game.best.toLocaleString()}</b></span>
        ${launch(game)}
      </div>
    </div>
  </article>`
}

function detail(game: Game): string {
  return `<a class="all-games" href="#/">${icon('back')} All games</a>
    <article class="details">
      <div>${cover(game)}
        <div class="summary">
          <h1>${game.name}</h1>
          <p>${game.description}</p>
          ${launch(game)}
          ${game.saved ? '<button class="fresh">Start over</button>' : ''}
        </div>
      </div>
      <section>
        <h2>How to play</h2>
        <ol>${game.rules.map(rule => `<li>${rule}</li>`).join('')}</ol>
      </section>
    </article>`
}

function picker(games: ReturnType<typeof library>, scores: boolean): string {
  return `<div class="picker-heading">
      <h1>${scores ? 'My scores' : 'Pick a game'}<svg viewBox="0 0 45 42" aria-hidden="true"><path d="m6 19 4-14m9 20L33 9m-9 27 16-3" stroke="#ffb925" stroke-linecap="round" stroke-width="7"/></svg></h1>
      ${scores ? '' : `<button class="surprise">${icon('shuffle')}Surprise me</button>`}
    </div>
    ${scores ? `<section class="score-list">${games.map(item => `
      <article>
        ${cover(item)}
        <div><h2>${item.name}</h2><span class="high-score">${icon('trophy')} Best score <b>${item.best.toLocaleString()}</b></span>
        ${item.note ? `<span>${item.note}</span>` : ''}</div>
        ${launch(item)}
      </article>`).join('')}</section>` :
      `<section class="game-grid" aria-label="Games">${games.map(card).join('')}</section>`}
    <p class="local-note"><svg class="glyph" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="5" y="2" width="14" height="20" rx="3"/><path d="m9 11 2 2 4-4m-4 9h2"/></svg>Progress saved on this device</p>`
}

export function renderArcade(app: HTMLElement, path: string): void {
  const games = library()
  const game = games.find(item => path === `/games/${item.id}`)
  const scores = path === '/scores'
  document.title = `${game?.name ?? (scores ? 'My scores' : 'Pick a game')} · Fun & Games`
  app.innerHTML = `<div class="arcade">
    <header class="bar">
      <div class="wrap">
        <a class="brand" href="#/"><img src="${logo}" alt="">Fun <span>&amp;</span> Games</a>
        <nav aria-label="Arcade">
          <a href="#/" ${scores ? '' : 'aria-current="page"'}>${icon('games')}Games</a>
          <a href="#/scores" ${scores ? 'aria-current="page"' : ''}>${icon('trophy')}My scores</a>
        </nav>
        <button class="round" data-theme></button>
        <button class="round" data-sound></button>
      </div>
    </header>
    <main class="wrap">${game ? detail(game) : picker(games, scores)}</main>
  </div>`
  const sound = app.querySelector<HTMLButtonElement>('[data-sound]')!
  const theme = app.querySelector<HTMLButtonElement>('[data-theme]')!
  function syncTheme() {
    const pref = loadTheme()
    const dark = applyTheme() === 'dark'
    theme.innerHTML = icon(dark ? 'sun' : 'moon')
    theme.ariaLabel = theme.title = themeLabel(pref)
  }
  syncTheme()
  theme.onclick = () => {
    cycleTheme()
    syncTheme()
  }
  function syncSound() {
    const muted = loadMuted()
    sound.innerHTML = icon(muted ? 'muted' : 'sound')
    sound.ariaLabel = sound.title = muted ? 'Turn sound on' : 'Mute sound'
    setMuted(muted)
  }
  syncSound()
  sound.onclick = () => {
    saveMuted(!loadMuted())
    syncSound()
    sfx('land')
  }
  app.querySelector('.surprise')?.addEventListener('click', () => {
    go(`/play/${games[Math.floor(Math.random() * games.length)].id}`)
  })
  app.querySelector('.fresh')?.addEventListener('click', () => {
    if (game && confirm('Start a new run? Your best score stays.')) {
      game.reset()
      go(`/play/${game.id}`)
    }
  })
}
