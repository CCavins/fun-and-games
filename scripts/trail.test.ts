import assert from 'node:assert/strict'
import test from 'node:test'
import { CLEAR_TIME, ROWS, TILE, TREAT, buildLevel, levelOf, startRun, step, type Input, type Run } from '../src/trail/game.ts'
import { loadTrail, saveTrail } from '../src/trail/storage.ts'
import { seeded } from '../src/slot.ts'

const storage = new Map<string, string>()
Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
  getItem: (key: string) => storage.get(key) ?? null,
  setItem: (key: string, value: string) => storage.set(key, value),
} })

const still: Input = { left: false, right: false, jump: false, press: false }
const right: Input = { ...still, right: true }
const fresh = (seed = 1) => startRun(seeded(seed))
const play = (run: Run, input: Input, seconds: number) => {
  const events = []
  for (let t = 0; t < seconds; t += 1 / 60) events.push(...step(run, input, 1 / 60))
  return events
}

test('the fox runs, hops higher while the button is held and lands again', () => {
  const run = fresh()
  const floor = run.y
  play(run, right, 0.3)
  assert.ok(run.x > TILE * 2.5 && run.grounded && run.y === floor)
  const peak = (held: number) => {
    const jumper = fresh()
    let high = 0
    step(jumper, { ...still, jump: true, press: true }, 1 / 60)
    for (let i = 0; i < 60; i++) {
      step(jumper, { ...still, jump: i < held }, 1 / 60)
      high = Math.max(high, floor - jumper.y)
    }
    assert.equal(jumper.y, floor)
    return high
  }
  assert.ok(peak(60) > 90 && peak(60) < 110)
  assert.ok(peak(1) < peak(60) - 15, `${peak(1)} ${peak(60)}`)
  assert.ok(peak(1) > TILE * 2, 'even the quickest tap clears a two-tile step')
})

test('falling in a pit and running out of time each cost a heart', () => {
  const run = fresh()
  run.y = 500
  run.grounded = false
  assert.ok(play(run, still, 0.05).some(event => event.type === 'fall'))
  assert.equal(run.lives, 2)
  assert.equal(run.y, run.backY)
  run.time = 0.01
  assert.ok(play(run, still, 0.05).some(event => event.type === 'late'))
  assert.equal(run.lives, 1)
  run.time = 0.01
  play(run, still, 0.05)
  assert.ok(run.over)
  assert.deepEqual(step(run, right, 1 / 60), [])
})

test('a stomp beats a critter, a bump hurts and an acorn cap takes the hit', () => {
  const seed = Array.from({ length: 50 }, (_, i) => i).find(i => fresh(i).foes.length && levelOf(fresh(i)).critters[0]!.kind === 'hog')!
  const meet = (above: number, extra: Partial<Run> = {}) => {
    const run = fresh(seed)
    const foe = run.foes[0]!
    Object.assign(run, { x: foe.x - 6, y: foe.y - above, vy: above ? 200 : 0, grounded: !above, ...extra })
    return { run, events: step(run, still, 1 / 120) }
  }
  const stomp = meet(18)
  assert.equal(stomp.events.find(event => event.type === 'stomp') && stomp.run.foes[0]!.gone, true)
  assert.ok(stomp.run.vy < 0 && stomp.run.score >= 50)
  assert.equal(meet(0).run.lives, 2)
  const capped = meet(0, { shield: true }).run
  assert.deepEqual([capped.lives, capped.shield], [3, false])
  assert.equal(meet(0, { star: 4 }).run.foes[0]!.gone, true)
})

test('every 25th acorn wins a heart back, or points when hearts are full', () => {
  const collect = (lives: number) => {
    const run = fresh()
    const coin = levelOf(run).coins[0]!
    Object.assign(run, { x: coin.x, y: coin.y + 10, vy: 0, lives, acorns: TREAT - 1 })
    const score = run.score
    const events = step(run, still, 1 / 120)
    return { run, events, gained: run.score - score }
  }
  const hurt = collect(2)
  assert.deepEqual([hurt.run.lives, hurt.run.acorns], [3, TREAT])
  assert.ok(hurt.events.some(event => event.type === 'treat' && event.heart))
  const healthy = collect(3)
  assert.deepEqual([healthy.run.lives, healthy.gained - hurt.gained], [3, 250])
  const early = fresh()
  const coin = levelOf(early).coins[0]!
  Object.assign(early, { x: coin.x, y: coin.y + 10, vy: 0 })
  assert.ok(!step(early, still, 1 / 120).some(event => event.type === 'treat'))
  assert.equal(early.acorns, 1)
})

test('the flag banks a bonus and starts the next course', () => {
  const run = fresh()
  run.x = levelOf(run).goal - 1
  run.y = levelOf(run).ground[Math.floor(run.x / TILE)]! * TILE
  const events = play(run, right, 0.1)
  assert.ok(events.some(event => event.type === 'clear'))
  assert.ok(run.score > 300)
  play(run, right, CLEAR_TIME)
  assert.equal(run.level, 2)
  assert.ok(run.x < TILE * 8)
})

test('a course is the same every time and never asks for an impossible jump', () => {
  for (let seed = 0; seed < 200; seed++) {
    const level = buildLevel(seed, 1 + seed % 12)
    let pit = 0
    let last = level.ground[0]!
    for (let col = 0; col < level.cols; col++) {
      const row = level.ground[col]!
      if (row === ROWS) {
        pit++
        continue
      }
      if (pit > 3) {
        const start = col - pit
        const helped = level.ledges.some(ledge => ledge.col >= start && ledge.col < col) || level.lifts.some(lift => lift.from === start * TILE)
        assert.ok(helped, `seed ${seed} has a ${pit}-wide pit with nothing to stand on`)
      }
      assert.ok(last - row <= 2, `seed ${seed} has a wall ${last - row} tiles high`)
      pit = 0
      last = row
    }
  }
})

/** Try a few button patterns a little way ahead and keep the one that gets farthest unharmed. */
function think(run: Run): { input: (frame: number) => Input } {
  const patterns: ((frame: number) => Input)[] = [
    frame => ({ ...right, jump: false, press: frame < 0 }),
    frame => ({ ...right, jump: frame < 30, press: frame === 0 }),
    frame => ({ ...right, jump: frame < 6, press: frame === 0 }),
    frame => ({ ...right, jump: frame >= 6 && frame < 36, press: frame === 6 }),
    frame => frame < 8 ? right : still,
    frame => ({ ...right, jump: frame >= 14, press: frame === 14 }),
    () => still,
    frame => ({ ...still, left: true, jump: false, press: frame < 0 }),
    frame => ({ ...still, jump: frame < 30, press: frame === 0 }),
    frame => ({ left: frame < 20, right: frame >= 20, jump: frame >= 30, press: frame === 30 }),
  ]
  let best = patterns[0]!
  let score = -Infinity
  for (const pattern of patterns) {
    const trial = structuredClone(run)
    for (let frame = 0; frame < 54; frame++) step(trial, pattern(frame), 1 / 60)
    for (let frame = 0; frame < 45 && !trial.grounded; frame++) step(trial, right, 1 / 60)
    const value = (trial.level - run.level) * 1e6 + (trial.clear ? 1e5 : 0) - (run.lives - trial.lives + Number(run.shield && !trial.shield)) * 1e4
      + trial.x + (trial.grounded ? 20 : 0)
    if (value > score + 0.5) [best, score] = [pattern, value]
  }
  return { input: best }
}

/** The plain plan for the Badger King: run at him, jump when close, back off after a hit. */
function duelling(run: Run, jumping: boolean): Input {
  const boss = run.boss!
  const gap = boss.x - run.x
  const toward = gap > 0
  const retreat = boss.state === 'hurt' || (Math.abs(gap) < 55 && run.grounded && boss.state !== 'dizzy')
  const leap = run.grounded && !retreat && Math.abs(gap) < (boss.state === 'charge' ? 125 : 100)
  const go = retreat ? !toward : toward
  return { left: !go, right: go, jump: leap || jumping, press: leap }
}

const duels = (run: Run) => run.boss && run.boss.state !== 'gone' && run.x > levelOf(run).arena!.from + 30

/** Carry out each idea in full, as it was imagined. `slip` is the chance of just running on instead. */
function bot(seed: number, slip: number, limit = 240) {
  const random = seeded(seed * 31)
  const run = fresh(seed)
  let plan: (frame: number) => Input = () => right
  let frame = 54
  for (let time = 0; !run.over && time < limit; time += 1 / 60) {
    if (frame >= 54 && run.grounded) {
      plan = random() < slip ? () => right : think(run).input
      frame = 0
    }
    if (duels(run) && !slip) {
      step(run, duelling(run, !run.grounded && run.vy < 0), 1 / 60)
      frame = 54
      continue
    }
    step(run, frame < 54 ? plan(frame) : right, 1 / 60)
    frame++
  }
  return run
}

test('courses can be finished, and careful play gets farther than careless play', () => {
  const seeds = Array.from({ length: 12 }, (_, i) => i + 1)
  const careful = seeds.map(seed => bot(seed, 0))
  const careless = seeds.map(seed => bot(seed, 0.6))
  const median = (runs: Run[]) => runs.map(run => run.score).sort((a, b) => a - b)[6]!
  console.log(`Fox Trail: careless levels ${careless.map(run => run.level)} median ${median(careless)}, careful levels ${careful.map(run => run.level)} median ${median(careful)}`)
  assert.ok(careful.every(run => run.level >= 3), 'every early course can be finished')
  assert.ok(median(careful) > median(careless) * 1.5)
})

test('standing still ends the run', () => {
  const run = fresh(3)
  play(run, still, 400)
  assert.ok(run.over)
})

test('refresh restores a trail run, and damaged saves are dropped', () => {
  const run = fresh(5)
  play(run, right, 1)
  saveTrail(run)
  assert.equal(loadTrail().saved?.x, run.x)
  const data = JSON.parse(storage.get('fag.trail')!)
  storage.set('fag.trail', JSON.stringify({ ...data, saved: { ...data.saved, foes: 'many' } }))
  assert.equal(loadTrail().saved, null)
  storage.set('fag.trail', '{')
  assert.equal(loadTrail().best, 0)
  saveTrail({ ...run, over: true, lives: 0, score: 900 })
  assert.deepEqual([loadTrail().best, loadTrail().saved], [900, null])
})

test('three golden acorns hide on every course, within reach and spread out', () => {
  for (let seed = 0; seed < 200; seed++) {
    const level = buildLevel(seed, 1 + seed % 12)
    assert.equal(level.golds.length, 3, `seed ${seed} has ${level.golds.length}`)
    for (const gold of level.golds) {
      assert.ok(gold.x > 0 && gold.x < level.goal && gold.y > 0, `seed ${seed} hides one off the course`)
      if (gold.block !== undefined) assert.equal(level.blocks[gold.block]!.gift, 'gold')
    }
  }
})

test('finding all three golden acorns pays a bonus', () => {
  const run = fresh(2)
  const level = levelOf(run)
  const before = run.score
  const events = []
  for (const [i, gold] of level.golds.entries()) {
    if (gold.block !== undefined) { run.golds.push(i); continue }
    Object.assign(run, { x: gold.x, y: gold.y + 14, vy: 0, grounded: false, safe: 5 })
    events.push(...step(run, still, 1 / 120))
  }
  assert.equal(run.golds.length, 3)
  assert.ok(events.some(event => event.type === 'secrets'))
  assert.ok(run.score - before >= 1300)
})

test('the Badger King guards the fourth course and falls to three stomps', () => {
  const run = fresh(1)
  run.level = 3
  run.clear = 0.001
  step(run, still, 1 / 60)
  const level = levelOf(run)
  assert.equal(run.level, 4)
  assert.ok(level.arena && run.boss && run.boss.hp === 3)
  Object.assign(run, { x: level.arena.to - 4, y: level.arena.y })
  step(run, right, 1 / 60)
  assert.ok(run.x <= level.arena.to - 10, 'the way out stays shut')
  let down = false
  for (let i = 0; i < 3; i++) {
    Object.assign(run.boss, { state: 'dizzy', t: 1, armed: true })
    Object.assign(run, { x: run.boss.x, y: level.arena.y - 40, vy: 200, grounded: false })
    down = step(run, still, 1 / 120).some(event => event.type === 'bossDown')
  }
  assert.ok(down && run.boss.state === 'gone')
  assert.equal(run.lives, 3)
})

test('a run from the old course layout restarts its course and keeps the score', () => {
  const run = fresh(5)
  play(run, right, 2)
  const old = { ...run, level: 3, score: 4200 } as Partial<Run>
  delete old.version
  delete old.golds
  delete old.boss
  old.foes = []
  storage.set('fag.trail', JSON.stringify({ best: 5000, level: 3, saved: old }))
  const saved = loadTrail().saved!
  assert.deepEqual([saved.level, saved.score, saved.x], [3, 4200, TILE * 2.5])
})

test('a charge that knocks the fox into the air never counts as a stomp', () => {
  const run = fresh(1)
  run.level = 3
  run.clear = 0.001
  step(run, still, 1 / 60)
  const arena = levelOf(run).arena!
  Object.assign(run, { x: arena.from + 100, y: arena.y, grounded: true })
  Object.assign(run.boss!, { x: arena.from + 200, state: 'charge', dir: -1, t: 2 })
  // Stand still through several charges: hearts go, the King never does.
  const events = play(run, still, 20)
  assert.ok(events.some(event => event.type === 'hurt'))
  assert.ok(!events.some(event => event.type === 'bossHit'))
})

test('the Badger King can be beaten by jumping at him', () => {
  for (const number of [4, 8, 12, 16]) {
    let won = 0
    for (let seed = 1; seed <= 10; seed++) {
      const run = fresh(seed)
      run.level = number - 1
      run.clear = 0.001
      step(run, still, 1 / 60)
      const arena = levelOf(run).arena!
      Object.assign(run, { x: arena.from + 40, y: arena.y })
      for (let t = 0; t < 40 && !run.over && run.boss!.state !== 'gone'; t += 1 / 60) step(run, duelling(run, !run.grounded && run.vy < 0), 1 / 60)
      if (run.boss!.state === 'gone') won++
    }
    console.log(`Badger King on course ${number}: beaten ${won}/10`)
    assert.ok(won >= 6, `course ${number} is too hard: ${won}/10`)
  }
})
