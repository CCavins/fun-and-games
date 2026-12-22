import assert from 'node:assert/strict'
import test from 'node:test'
import { CASTLE, ENEMIES, GATE, TROOPS, UPGRADES, canSend, damageTo, income, pick, send, startRun, step, useAbility, waveQueue, type Event, type Run, type TroopKind } from '../src/rampart/game.ts'
import { loadRampart, saveRampart } from '../src/rampart/storage.ts'
import { seeded } from '../src/slot.ts'

const quiet = (run: Run) => { run.queue = [{ kind: 'raider', at: 1e9 }]; return run }
function advance(run: Run, seconds: number, random = () => 0.5): Event[] {
  const events: Event[] = []
  for (let t = 0; t < seconds; t += 1 / 30) events.push(...step(run, 1 / 30, random))
  return events
}

/** Play a whole run. The bot decides twice a second, like a person would. */
export function play(seed: number, bot: (run: Run, random: () => number) => void, minutes = 40): Run {
  const random = seeded(seed)
  const run = startRun(random)
  for (let i = 0; i < minutes * 60 * 30 && run.phase !== 'over'; i++) {
    if (run.phase === 'pick') pick(run, run.offers[Math.floor(random() * 3)], random)
    if (i % 15 === 0) bot(run, random)
    step(run, 1 / 30, random)
  }
  return run
}

const idle = () => {}
const casual = (run: Run, random: () => number) => {
  const kinds: TroopKind[] = ['soldier', 'archer', 'shield', 'mage']
  if (random() < 0.5) send(run, kinds[Math.floor(random() * 4)])
}
const careful = (run: Run) => {
  const has = (kind: string) => run.allies.filter(ally => ally.kind === kind).length
  const flyers = run.foes.some(foe => foe.kind === 'flyer')
  const armored = run.foes.some(foe => foe.kind === 'brute' || foe.kind === 'ram' || foe.kind === 'boss')
  const want: TroopKind = has('shield') < 2 ? 'shield' : flyers && has('archer') < 3 ? 'archer' : armored && has('mage') < 4 ? 'mage' : has('archer') < 3 ? 'archer' : 'soldier'
  send(run, want)
  const { hero } = run
  const lead = run.foes.reduce((x, foe) => Math.min(x, foe.x), Infinity)
  const near = run.foes.filter(foe => Math.abs(foe.x - hero.x) < 130 && foe.kind !== 'flyer').length
  if (near >= 2) useAbility(run, 'slam')
  if (run.allies.length > 4 && near) useAbility(run, 'rally')
  const post = run.outposts.find(item => item.owner !== 'ally')
  hero.goal = hero.hp < hero.max * 0.3 ? CASTLE + 50 : lead < Infinity && lead < hero.x + 250 ? lead - 30 : post ? post.x : run.allies.length > 5 ? GATE - 20 : 1000
}

test('troops cost supplies, need time to ready and beat the right enemies', () => {
  const run = quiet(startRun(() => 0.5))
  assert.ok(send(run, 'soldier'))
  assert.equal(run.supplies, 70 - TROOPS.soldier.cost)
  assert.equal(canSend(run, 'soldier'), false)
  advance(run, 1.5)
  assert.equal(canSend(run, 'soldier'), true)
  assert.ok(damageTo('flyer', 'archer', 10) > 10)
  assert.ok(damageTo('brute', 'mage', 10) > damageTo('brute', 'soldier', 10))
})

test('holding an outpost raises income and enemies can take it back', () => {
  const run = quiet(startRun(() => 0.5))
  const base = income(run)
  run.hero.x = run.outposts[0].x
  assert.ok(advance(run, 3).some(event => event.type === 'capture'))
  assert.ok(income(run) > base)
  run.hero.x = CASTLE + 50
  run.foes = [{ id: 99, kind: 'raider', x: run.outposts[0].x + 60, hp: 9999, max: 9999, wait: 0, swing: 0, hurt: 0, stun: 99, moving: false, facing: -1 }]
  advance(run, 6)
  assert.equal(run.outposts[0].owner, 'enemy')
  assert.equal(income(run), base)
})

test('climbers pass soldiers but not shields, and rams go straight for the wall', () => {
  const foe = (kind: 'climber' | 'ram', x: number) => ({ id: 50, kind, x, hp: 1e6, max: 1e6, wait: 0, swing: 0, hurt: 0, stun: 0, moving: false, facing: -1 as const })
  const ally = (kind: TroopKind) => ({ id: 51, kind, x: 600, hp: 1e6, max: 1e6, wait: 0, swing: 0, hurt: 0, stun: 0, moving: false, facing: 1 as const })
  for (const [kind, blocker, passes] of [['climber', 'soldier', true], ['climber', 'shield', false], ['ram', 'shield', true]] as const) {
    const run = quiet(startRun(() => 0.5))
    run.hero.x = 200
    run.foes = [foe(kind, 640)]
    run.allies = [ally(blocker)]
    advance(run, 4)
    assert.equal(run.foes[0].x < 560, passes, `${kind} against ${blocker}`)
  }
})

test('troops march to the camp and tear it down, which ends the wave early', () => {
  const run = quiet(startRun(() => 0.5))
  run.supplies = 300
  for (const kind of ['soldier', 'shield', 'archer', 'mage'] as const) send(run, kind)
  for (const ally of run.allies) ally.hp = ally.max = 1e6
  const events = advance(run, 45)
  assert.ok(events.some(event => event.type === 'camp'), 'nobody reached the camp')
  assert.ok(run.allies.some(ally => ally.x > GATE - 40))
  assert.ok(run.allies.some(ally => ally.hp < ally.max), 'the camp never shot back')
  const score = run.score
  run.camp = 1
  const end = advance(run, 5)
  assert.ok(end.some(event => event.type === 'raze') && end.some(event => event.type === 'clear'))
  assert.ok(run.score > score + 300)
  const before = run.campMax
  assert.ok(pick(run, run.offers[0], () => 0.5))
  assert.ok(run.camp === run.campMax && run.campMax > before)
  assert.ok(run.allies.every(ally => ally.x < 600))
})

test('the hero falls, returns at the castle and cannot use abilities meanwhile', () => {
  const run = quiet(startRun(() => 0.5))
  run.hero.hp = 1
  run.foes = [{ id: 9, kind: 'raider', x: run.hero.x + 20, hp: 9999, max: 9999, wait: 0, swing: 0, hurt: 0, stun: 0, moving: false, facing: -1 }]
  assert.ok(advance(run, 0.5).some(event => event.type === 'heroDown'))
  assert.equal(useAbility(run, 'slam'), false)
  assert.ok(advance(run, 8).some(event => event.type === 'heroUp'))
})

test('a slam leaps first and hurts everyone nearby on landing', () => {
  const run = quiet(startRun(() => 0.5))
  run.foes = [{ id: 9, kind: 'raider', x: run.hero.x + 90, hp: 9999, max: 9999, wait: 0, swing: 0, hurt: 0, stun: 9, moving: false, facing: -1 }]
  assert.ok(useAbility(run, 'slam'))
  assert.ok(!advance(run, 0.2).some(event => event.type === 'slam'))
  assert.equal(run.foes[0].hp, 9999)
  assert.equal(advance(run, 0.3).filter(event => event.type === 'slam').length, 1)
  assert.ok(run.foes[0].hp < 9999)
})

test('waves grow, introduce enemies gradually and bring a boss every five', () => {
  const kinds = (wave: number) => new Set(waveQueue(wave, seeded(3)).map(item => item.kind))
  assert.deepEqual([...kinds(1)], ['raider'])
  assert.ok(!kinds(5).has('ram') && kinds(5).has('boss') && kinds(10).has('boss') && !kinds(9).has('boss'))
  const health = (wave: number) => waveQueue(wave, seeded(3)).reduce((sum, item) => sum + ENEMIES[item.kind].hp, 0)
  assert.ok(health(12) > health(6) && health(6) > health(2))
})

test('each upgrade applies once from the offered three', () => {
  for (const id of Object.keys(UPGRADES)) {
    const run = startRun(() => 0.5)
    run.phase = 'pick'
    run.offers = [id]
    assert.equal(pick(run, 'nonsense'), false)
    assert.equal(pick(run, id, () => 0.5), true)
    assert.equal(run.wave, 2)
    assert.equal(pick(run, id), false)
  }
})

test('skill decides how far a run goes, and every run ends', () => {
  const camps: string[] = []
  const scores: number[] = []
  const waves = (bot: Parameters<typeof play>[1]) => {
    const runs = Array.from({ length: 10 }, (_, i) => play(i + 1, bot))
    assert.ok(runs.every(run => run.phase === 'over'), 'a run lasted past 40 minutes')
    camps.push(runs.map(run => run.razed).join(' '))
    scores.push(runs.map(run => run.score).sort((a, b) => a - b)[5])
    return runs.map(run => run.wave).sort((a, b) => a - b)
  }
  const none = waves(idle)
  const some = waves(casual)
  const good = waves(careful)
  const minutes = (bot: Parameters<typeof play>[1]) => (play(3, bot).time / 60).toFixed(1)
  console.log('Rampart waves: idle', none.join(' '), '| casual', some.join(' '), minutes(casual), 'min | careful', good.join(' '), minutes(careful), 'min | camps', camps.join(' / '), '| scores', scores.join(' / '))
  assert.ok(none[9] <= 4, 'doing nothing should lose early')
  assert.ok(some[5] >= 5 && some[5] <= 8, `casual median ${some[5]}`)
  assert.ok(good[5] >= some[5] + 2 && good[5] <= 14, `careful median ${good[5]}`)
})

test('a battle saves mid-wave and damaged saves are ignored', () => {
  const storage = new Map<string, string>()
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
    getItem: (key: string) => storage.get(key) ?? null,
    setItem: (key: string, value: string) => storage.set(key, value),
  } })
  assert.deepEqual(loadRampart(), { best: 0, wave: 0, saved: null })
  const run = play(4, careful, 2)
  saveRampart(run)
  const loaded = loadRampart()
  assert.equal(loaded.best, run.score)
  assert.equal(loaded.wave, run.wave)
  assert.deepEqual(loaded.saved?.foes, run.foes)
  const { camp: _camp, campMax: _campMax, razed: _razed, ...older } = run
  storage.set('fag.rampart', JSON.stringify({ best: 9, wave: 2, saved: older }))
  assert.equal(loadRampart().saved?.razed, 0, 'battles from before camps had health still load')
  assert.ok(loadRampart().saved!.camp > 0)
  for (const change of [{ castle: null }, { camp: 'x' }, { foes: [{}] }, { foes: [{ ...run.hero, kind: 'dragon' }] }, { phase: 'pick', offers: ['bad'] }, { hero: 3 }, { mods: {} }, { queue: [{ kind: 'x', at: 1 }] }]) {
    storage.set('fag.rampart', JSON.stringify({ best: 9, wave: 2, saved: { ...run, ...change } }))
    assert.equal(loadRampart().saved, null, JSON.stringify(change).slice(0, 40))
    assert.equal(loadRampart().best, 9)
  }
  saveRampart({ ...run, phase: 'over', score: 99999 })
  assert.equal(loadRampart().saved, null)
  assert.equal(loadRampart().best, 99999)
})
