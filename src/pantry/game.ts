/**
 * Pantry Panic: a mouse clears every crumb from a cupboard maze while four cats hunt it.
 * Positions are in tiles. Tile centres sit on whole numbers.
 */

const OAK = [
  '###################',
  '#........#........#',
  '#o##.###.#.###.##o#',
  '#.................#',
  '#.##.#.#####.#.##.#',
  '#....#...#...#....#',
  '####.### # ###.####',
  '___#.#       #.#___',
  '####.# ##-## #.####',
  '    .  #HHH#  .    ',
  '####.# ##### #.####',
  '___#.#       #.#___',
  '####.# ##### #.####',
  '#........#........#',
  '#.##.###.#.###.##.#',
  '#o.#.....P.....#.o#',
  '##.#.#.#####.#.#.##',
  '#....#...#...#....#',
  '#.######.#.######.#',
  '#.................#',
  '###################',
]
const MINT = [
  '###################',
  '#.................#',
  '#o###.###.###.###o#',
  '#.#...#.....#...#.#',
  '#.#.##..###..##.#.#',
  '#......#...#......#',
  '####.### # ###.####',
  '___#.#       #.#___',
  '####.# ##-## #.####',
  '    .  #HHH#  .    ',
  '####.# ##### #.####',
  '___#.#       #.#___',
  '####.# ##### #.####',
  '#.................#',
  '#.##.##.###.##.##.#',
  '#o##.....P.....##o#',
  '#....##.#.#.##....#',
  '#.##....#.#....##.#',
  '#.#####.#.#.#####.#',
  '#.................#',
  '###################',
]
const BERRY = [
  '###################',
  '#....#.......#....#',
  '#o##...##.##...##o#',
  '#.#..#.##.##.#..#.#',
  '#.#.##.......##.#.#',
  '#......#.#.#......#',
  '####.### # ###.####',
  '___#.#       #.#___',
  '####.# ##-## #.####',
  '    .  #HHH#  .    ',
  '####.# ##### #.####',
  '___#.#       #.#___',
  '####.# ##### #.####',
  '##...............##',
  '#..#.#.##.##.#.#..#',
  '#o##.#.#.P.#.#.##o#',
  '#......#.#.#......#',
  '#.##.#.......#.##.#',
  '#..#.####.####.#..#',
  '##...............##',
  '###################',
]
const BLUE = [
  '###################',
  '#....###...###....#',
  '#o##.....#.....##o#',
  '#..##.##.#.##.##..#',
  '##.##.##...##.##.##',
  '##.......#.......##',
  '####.### # ###.####',
  '___#.#       #.#___',
  '####.# ##-## #.####',
  '    .  #HHH#  .    ',
  '####.# ##### #.####',
  '___#.#       #.#___',
  '####.# ##### #.####',
  '#.................#',
  '#.##.##.#.#.##.##.#',
  '#o##..#..P..#..##o#',
  '#...#.#.#.#.#.#...#',
  '#.#.#...#.#...#.#.#',
  '#.#.###.#.#.###.#.#',
  '#.................#',
  '###################',
]
/** One maze for each cupboard, taken in turn. */
export const MAZES = [OAK, MINT, BERRY, BLUE]
export const COLS = OAK[0]!.length
export const ROWS = OAK.length
export const TUNNEL = 9
/** Where a cat stands to leave the house, just above the door. */
const EXIT = { x: 9, y: 7 }
const HOME = { x: 9, y: 9 }
const START = { x: 9, y: 15 }
const TREAT_AT = { x: 9, y: 11 }
export const EXTRA_LIFE = 10000
export const MAX_LIVES = 5

export type Dir = 'up' | 'down' | 'left' | 'right'
export const STEP: Record<Dir, { x: number; y: number }> = { up: { x: 0, y: -1 }, down: { x: 0, y: 1 }, left: { x: -1, y: 0 }, right: { x: 1, y: 0 } }
const BACK: Record<Dir, Dir> = { up: 'down', down: 'up', left: 'right', right: 'left' }
/** Ties go to up, then left, then down, as in the arcade original. */
const ORDER: Dir[] = ['up', 'left', 'down', 'right']

export type CatName = 'red' | 'pink' | 'cyan' | 'orange'
export const CATS: CatName[] = ['red', 'pink', 'cyan', 'orange']
const CORNER: Record<CatName, { x: number; y: number }> = { red: { x: COLS - 2, y: -2 }, pink: { x: 1, y: -2 }, cyan: { x: COLS - 1, y: ROWS + 1 }, orange: { x: 0, y: ROWS + 1 } }

export interface Cat {
  name: CatName
  x: number
  y: number
  dir: Dir
  /** home waits inside, leaving heads out the door, roam hunts, eaten is a pair of eyes going home, entering sinks back inside. */
  state: 'home' | 'leaving' | 'roam' | 'eaten' | 'entering'
  scared: boolean
  /** Seconds left before a cat at home may leave. */
  wait: number
}

export interface Run {
  level: number
  /** Which of the mazes this level uses. */
  maze: number
  score: number
  lives: number
  x: number
  y: number
  dir: Dir
  /** The turn the player asked for, taken at the first opening. */
  want: Dir
  moving: boolean
  /** Tiles travelled, for the munching animation. */
  travel: number
  /** Crumb and cheese cells still to eat, as "x,y" keys. */
  crumbs: string[]
  cheese: string[]
  eaten: number
  cats: Cat[]
  /** Seconds into the scatter and chase schedule; it pauses while cats are scared. */
  phase: number
  fright: number
  /** Cats eaten during this piece of cheese, so each pays double. */
  combo: number
  treat: { kind: number; left: number } | null
  treats: number
  /** Countdown before play, after a level starts or a life is lost. */
  ready: number
  dying: number
  clearing: number
  extra: boolean
  over: boolean
}

export type Event =
  | { type: 'crumb' | 'cheese' | 'die' | 'extra' | 'treat-in' | 'ready' }
  | { type: 'cat'; x: number; y: number; points: number }
  | { type: 'treat'; x: number; y: number; points: number }
  | { type: 'clear'; level: number }
  | { type: 'level'; level: number }
  | { type: 'over' }

export const TREATS = [
  { name: 'strawberry', points: 100 },
  { name: 'cherry', points: 300 },
  { name: 'cookie', points: 500 },
  { name: 'donut', points: 700 },
  { name: 'cupcake', points: 1000 },
]

const key = (x: number, y: number) => `${x},${y}`
const wrapX = (x: number) => ((x % COLS) + COLS) % COLS

export function cell(maze: number, x: number, y: number): string {
  if (y < 0 || y >= ROWS) return '#'
  if (y === TUNNEL) return MAZES[maze]![y]![wrapX(x)]!
  if (x < 0 || x >= COLS) return '#'
  return MAZES[maze]![y]![x]!
}

/** Where a mouse may walk. Cats may also use the door and the house. */
export function open(maze: number, x: number, y: number, cat = false): boolean {
  const c = cell(maze, x, y)
  if (c === '#' || c === '_') return false
  if (c === '-' || c === 'H') return cat
  return true
}

export const mazeFor = (level: number) => (level - 1) % MAZES.length

export function layout(maze: number): { crumbs: string[]; cheese: string[] } {
  const crumbs: string[] = []
  const cheese: string[] = []
  MAZES[maze]!.forEach((row, y) => [...row].forEach((c, x) => {
    if (c === '.') crumbs.push(key(x, y))
    if (c === 'o') cheese.push(key(x, y))
  }))
  return { crumbs, cheese }
}

/** Seconds each cat waits at home at the start of a level or after a lost life. */
function waits(level: number): number[] {
  // The first cupboard lets the others out slowly.
  const quick = Math.max(0.5, 1.3 - (level - 1) * 0.2)
  return [0, 1.5 * quick, 6 * quick, 11 * quick]
}

function placeCats(level: number): Cat[] {
  const wait = waits(level)
  return CATS.map((name, i) => i === 0
    ? { name, x: EXIT.x, y: EXIT.y, dir: 'left', state: 'roam', scared: false, wait: 0 }
    : { name, x: HOME.x + (i === 2 ? -1 : i === 3 ? 1 : 0), y: HOME.y, dir: i === 1 ? 'down' : 'up', state: 'home', scared: false, wait: wait[i]! })
}

function placeMouse(run: Run): void {
  Object.assign(run, { x: START.x, y: START.y, dir: 'left', want: 'left', moving: false, cats: placeCats(run.level), fright: 0, combo: 0, phase: 0, ready: 1.6, dying: 0 })
}

export function startRun(level = 1): Run {
  const maze = mazeFor(level)
  const run = { level, maze, score: 0, lives: 3, travel: 0, eaten: 0, treat: null, treats: 0, clearing: 0, extra: false, over: false, ...layout(maze) } as unknown as Run
  placeMouse(run)
  // The shell counts down before a fresh run, so only a short beat is needed here.
  run.ready = 0.3
  return run
}

/** Mouse, cat, scared cat and tunnel speeds in tiles a second. They rise for the first few levels. */
export function speeds(level: number): { mouse: number; cat: number; scared: number; tunnel: number; eyes: number } {
  const up = level - 1
  return { mouse: 6.4 + Math.min(up, 5) * 0.25, cat: 5 + Math.min(up, 6) * 0.38, scared: 3.6, tunnel: 3.2, eyes: 13 }
}

export function frightTime(level: number): number {
  return Math.max(1.5, 8 - (level - 1) * 0.8)
}

/** Scatter and chase take turns; after the last change the cats chase for good. */
const SCHEDULE = [7, 20, 7, 20, 5, 20, 5]
export function chasing(phase: number): boolean {
  let t = phase
  for (let i = 0; i < SCHEDULE.length; i++) {
    t -= SCHEDULE[i]!
    if (t < 0) return i % 2 === 1
  }
  return true
}

function target(run: Run, cat: Cat): { x: number; y: number } {
  if (cat.state === 'eaten') return EXIT
  if (!chasing(run.phase)) return CORNER[cat.name]
  const mx = Math.round(run.x)
  const my = Math.round(run.y)
  const ahead = (n: number) => ({ x: mx + STEP[run.dir].x * n, y: my + STEP[run.dir].y * n })
  if (cat.name === 'red') return { x: mx, y: my }
  if (cat.name === 'pink') return ahead(4)
  if (cat.name === 'cyan') {
    const red = run.cats[0]!
    const pivot = ahead(2)
    return { x: pivot.x * 2 - Math.round(red.x), y: pivot.y * 2 - Math.round(red.y) }
  }
  // Orange closes in until it gets near, then loses its nerve.
  return Math.hypot(cat.x - run.x, cat.y - run.y) > 7 ? { x: mx, y: my } : CORNER.orange
}

function choose(run: Run, cat: Cat, x: number, y: number, random: () => number): Dir {
  const goingHome = cat.state === 'eaten'
  const options = ORDER.filter(dir => dir !== BACK[cat.dir] && open(run.maze, x + STEP[dir].x, y + STEP[dir].y, true)
    // The door only lets a cat back in when it is a pair of eyes.
    && (goingHome || !(cell(run.maze, x + STEP[dir].x, y + STEP[dir].y) === '-' && dir === 'down')))
  if (!options.length) return BACK[cat.dir]
  if (cat.scared && !goingHome) return options[Math.floor(random() * options.length)]!
  const goal = target(run, cat)
  let best = options[0]!
  let gap = Infinity
  for (const dir of options) {
    const d = Math.hypot(x + STEP[dir].x - goal.x, y + STEP[dir].y - goal.y)
    if (d < gap - 1e-9) {
      gap = d
      best = dir
    }
  }
  return best
}

/** Move along the grid, calling `turn` at every tile centre reached. Returns false if blocked. */
function travel(body: { x: number; y: number; dir: Dir }, distance: number, turn: (x: number, y: number) => Dir | null): boolean {
  let left = distance
  for (let guard = 0; left > 1e-9 && guard < 50; guard++) {
    const horizontal = body.dir === 'left' || body.dir === 'right'
    const along = horizontal ? body.x : body.y
    const sign = STEP[body.dir].x + STEP[body.dir].y
    const centre = Math.round(along)
    if (Math.abs(along - centre) < 1e-6) {
      if (horizontal) body.x = centre
      else body.y = centre
      const dir = turn(Math.round(body.x), Math.round(body.y))
      if (!dir) return false
      body.dir = dir
      const step = Math.min(left, 1)
      if (dir === 'left' || dir === 'right') body.x += STEP[dir].x * step
      else body.y += STEP[dir].y * step
      left -= step
    } else {
      const next = sign > 0 ? Math.floor(along) + 1 : Math.ceil(along) - 1
      const step = Math.min(left, Math.abs(next - along))
      if (horizontal) body.x += sign * step
      else body.y += sign * step
      left -= step
    }
    // The side tunnel wraps.
    if (body.x < -0.5) body.x += COLS
    else if (body.x > COLS - 0.5) body.x -= COLS
  }
  return true
}

function moveMouse(run: Run, dt: number): number {
  const before = { x: run.x, y: run.y }
  const horizontal = run.dir === 'left' || run.dir === 'right'
  // Reversing is always allowed, straight away.
  if (run.want === BACK[run.dir]) run.dir = run.want
  else if (run.want !== run.dir) {
    // Corner early: if the opening is just ahead or behind, snap to its centre and turn.
    const along = horizontal ? run.x : run.y
    const centre = Math.round(along)
    const cx = horizontal ? centre : Math.round(run.x)
    const cy = horizontal ? Math.round(run.y) : centre
    if (Math.abs(along - centre) < 0.4 && open(run.maze, cx + STEP[run.want].x, cy + STEP[run.want].y)) {
      run.x = cx
      run.y = cy
      run.dir = run.want
    }
  }
  const speed = speeds(run.level).mouse
  run.moving = travel(run, speed * dt, (x, y) => {
    if (open(run.maze, x + STEP[run.want].x, y + STEP[run.want].y)) return run.want
    if (open(run.maze, x + STEP[run.dir].x, y + STEP[run.dir].y)) return run.dir
    return null
  })
  const dx = Math.abs(run.x - before.x)
  const moved = Math.min(dx, COLS - dx) + Math.abs(run.y - before.y)
  run.travel += moved
  return moved
}

function moveCat(run: Run, cat: Cat, dt: number, random: () => number): void {
  const speed = speeds(run.level)
  if (cat.state === 'home') {
    cat.wait -= dt
    // Bob up and down until it is time to go.
    cat.y += (cat.dir === 'up' ? -1 : 1) * 2 * dt
    if (cat.y < HOME.y - 0.35) cat.dir = 'down'
    if (cat.y > HOME.y + 0.35) cat.dir = 'up'
    if (cat.wait <= 0 && !run.cats.some(other => other.state === 'leaving')) cat.state = 'leaving'
    return
  }
  if (cat.state === 'leaving') {
    // Slide to the middle, then straight up through the door.
    const pace = 3 * dt
    if (Math.abs(cat.x - HOME.x) > 0.01) cat.x += Math.sign(HOME.x - cat.x) * Math.min(pace, Math.abs(HOME.x - cat.x))
    else if (cat.y > EXIT.y) cat.y = Math.max(EXIT.y, cat.y - pace)
    else {
      cat.x = EXIT.x
      cat.y = EXIT.y
      cat.state = 'roam'
      cat.dir = 'left'
    }
    return
  }
  if (cat.state === 'eaten' && Math.abs(cat.x - EXIT.x) < 0.01 && Math.abs(cat.y - EXIT.y) < 0.01) {
    cat.x = EXIT.x
    cat.state = 'entering'
  }
  if (cat.state === 'entering') {
    cat.y += speed.eyes * 0.5 * dt
    if (cat.y >= HOME.y) {
      cat.y = HOME.y
      cat.state = 'leaving'
      cat.scared = false
    }
    return
  }
  const inTunnel = Math.round(cat.y) === TUNNEL && (cat.x < 3.5 || cat.x > COLS - 4.5)
  const pace = cat.state === 'eaten' ? speed.eyes : inTunnel ? speed.tunnel : cat.scared ? speed.scared : speed.cat
  travel(cat, pace * dt, (x, y) => {
    if (cat.state === 'eaten' && x === EXIT.x && y === EXIT.y) return null
    return choose(run, cat, x, y, random)
  })
}

function reverseAll(run: Run): void {
  for (const cat of run.cats) if (cat.state === 'roam') cat.dir = BACK[cat.dir]
}

function eat(run: Run, events: Event[]): void {
  const at = key(Math.round(run.x), Math.round(run.y))
  if (Math.abs(run.x - Math.round(run.x)) > 0.35 || Math.abs(run.y - Math.round(run.y)) > 0.35) return
  const crumb = run.crumbs.indexOf(at)
  if (crumb >= 0) {
    run.crumbs.splice(crumb, 1)
    run.score += 10
    run.eaten++
    events.push({ type: 'crumb' })
  }
  const cheese = run.cheese.indexOf(at)
  if (cheese >= 0) {
    run.cheese.splice(cheese, 1)
    run.score += 50
    run.eaten++
    run.fright = frightTime(run.level)
    run.combo = 0
    for (const cat of run.cats) if (cat.state !== 'eaten') cat.scared = true
    reverseAll(run)
    events.push({ type: 'cheese' })
  }
  // A treat appears twice a level, after 50 and 110 crumbs.
  if ((run.eaten === 50 && run.treats === 0) || (run.eaten === 110 && run.treats === 1)) {
    run.treats++
    run.treat = { kind: Math.min(TREATS.length - 1, run.level - 1), left: 9 }
    events.push({ type: 'treat-in' })
  }
  if (run.treat && Math.abs(run.x - TREAT_AT.x) < 0.6 && Math.abs(run.y - TREAT_AT.y) < 0.6) {
    const points = TREATS[run.treat.kind]!.points
    run.score += points
    run.treat = null
    events.push({ type: 'treat', x: TREAT_AT.x, y: TREAT_AT.y, points })
  }
}

export const treatSpot = TREAT_AT

function meet(run: Run, events: Event[]): void {
  for (const cat of run.cats) {
    if (cat.state !== 'roam') continue
    // Measure across the tunnel too.
    const dx = Math.abs(cat.x - run.x)
    if (Math.min(dx, COLS - dx) > 0.62 || Math.abs(cat.y - run.y) > 0.62) continue
    if (cat.scared) {
      run.combo++
      const points = 200 * 2 ** Math.min(3, run.combo - 1)
      run.score += points
      cat.state = 'eaten'
      cat.scared = false
      events.push({ type: 'cat', x: cat.x, y: cat.y, points })
    } else {
      run.dying = 1.4
      events.push({ type: 'die' })
      return
    }
  }
}

/** Advance the run in place. */
export function step(run: Run, input: { want?: Dir }, dt: number, random: () => number = Math.random): Event[] {
  const events: Event[] = []
  if (run.over) return events
  if (input.want) run.want = input.want
  if (run.clearing > 0) {
    run.clearing -= dt
    if (run.clearing <= 0) {
      run.level++
      run.maze = mazeFor(run.level)
      Object.assign(run, layout(run.maze), { eaten: 0, treat: null, treats: 0, clearing: 0 })
      placeMouse(run)
      events.push({ type: 'level', level: run.level })
    }
    return events
  }
  if (run.dying > 0) {
    run.dying -= dt
    if (run.dying <= 0) {
      run.lives--
      if (run.lives <= 0) {
        run.over = true
        events.push({ type: 'over' })
      } else {
        placeMouse(run)
        events.push({ type: 'ready' })
      }
    }
    return events
  }
  if (run.ready > 0) {
    run.ready = Math.max(0, run.ready - dt)
    return events
  }
  // Small slices keep fast cats from passing through the mouse.
  const slices = Math.max(1, Math.ceil(dt / (1 / 120)))
  for (let i = 0; i < slices && !run.dying && !run.clearing; i++) tick(run, dt / slices, events, random)
  return events
}

function tick(run: Run, dt: number, events: Event[], random: () => number): void {
  if (run.fright > 0) {
    run.fright = Math.max(0, run.fright - dt)
    if (!run.fright) for (const cat of run.cats) cat.scared = false
  } else {
    const was = chasing(run.phase)
    run.phase += dt
    if (chasing(run.phase) !== was) reverseAll(run)
  }
  if (run.treat) {
    run.treat.left -= dt
    if (run.treat.left <= 0) run.treat = null
  }
  moveMouse(run, dt)
  eat(run, events)
  meet(run, events)
  if (run.dying) return
  for (const cat of run.cats) moveCat(run, cat, dt, random)
  meet(run, events)
  if (!run.extra && run.score >= EXTRA_LIFE) {
    run.extra = true
    run.lives = Math.min(MAX_LIVES, run.lives + 1)
    events.push({ type: 'extra' })
  }
  if (!run.crumbs.length && !run.cheese.length && !run.dying) {
    run.clearing = 1.8
    run.treat = null
    events.push({ type: 'clear', level: run.level })
  }
}
