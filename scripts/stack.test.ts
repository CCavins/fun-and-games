import assert from 'node:assert/strict'
import test from 'node:test'
import { GLOW_AT, W, drop, glowing, height, startRun, stepMove, type Run } from '../src/stack/game.ts'
import { loadStack, saveStack } from '../src/stack/storage.ts'
import { seeded } from '../src/slot.ts'

test('five perfect drops start a glow that doubles points until a loose drop', () => {
  let run = startRun()
  for (let i = 0; i < GLOW_AT; i++) run = drop({ ...run, moverX: run.slabs.at(-1)!.x }, () => 0.9).run
  assert.ok(glowing(run))
  assert.equal(drop({ ...run, moverX: run.slabs.at(-1)!.x }, () => 0.9).gained, 100)
  assert.equal(glowing(drop({ ...run, moverX: run.slabs.at(-1)!.x + 30 }).run), false)
})

test('dash and pulse blocks stay on the field, and a centered pulse block is perfect', () => {
  for (const kind of ['dash', 'pulse'] as const) {
    let run: Run = { ...startRun(), kind }
    const widths = new Set<number>()
    for (let i = 0; i < 600; i++) {
      run = stepMove(run, 1 / 60)
      widths.add(Math.round(run.moverW))
      assert.ok(run.moverX >= 7.9 && run.moverX + run.moverW <= W - 7.9)
    }
    assert.equal(widths.size > 5, kind === 'pulse')
  }
  const start = startRun()
  const small = drop({ ...start, moverW: 110, moverX: W / 2 - 55 })
  assert.equal(small.event, 'perfect')
  assert.equal(small.run.slabs[1].w, 176)
})

test('better timing builds a taller tower, and every tower falls in the end', () => {
  const play = (seed: number, error: number) => {
    const random = seeded(seed)
    let run = startRun()
    let time = 0
    let wait = 0.4
    let late = 0
    while (!run.over && time < 1800) {
      time += 1 / 60
      wait -= 1 / 60
      const gap = () => run.moverX + run.moverW / 2 - run.slabs.at(-1)!.x - run.slabs.at(-1)!.w / 2
      const before = gap()
      run = stepMove(run, 1 / 60)
      if (late > 0) {
        late -= 1 / 60
        if (late <= 0) {
          run = drop(run, random).run
          wait = 0.35
        }
      } else if (wait <= 0 && Math.sign(before) !== Math.sign(gap() + run.dir * 12)) late = 0.02 + Math.abs(random() + random() + random() - 1.5) * error
    }
    return { run, time }
  }
  const runs = (error: number) => Array.from({ length: 21 }, (_, i) => play(i + 1, error)).sort((a, b) => a.run.score - b.run.score)
  const casual = runs(0.12)
  const sharp = runs(0.055)
  const tell = ({ run, time }: { run: Run; time: number }) => `height ${height(run)} in ${time.toFixed(0)}s for ${run.score}`
  console.log(`Moon Stack: casual ${tell(casual[10])}, sharp ${tell(sharp[10])}, best ${tell(sharp[20])}`)
  assert.ok(sharp[10].run.score > casual[10].run.score)
  assert.ok(sharp.every(({ run }) => run.over))
})

test('a lined-up drop keeps the width and a short overlap slices the block', () => {
  const start = startRun()
  const perfect = drop({ ...start, moverX: start.slabs[0].x })
  assert.equal(perfect.event, 'perfect')
  assert.equal(perfect.run.slabs[1].w, start.slabs[0].w)
  assert.ok(perfect.gained > 10)
  const narrowed = drop({ ...start, moverX: start.slabs[0].x + 40 }).run
  const recovered = drop({ ...narrowed, moverX: narrowed.slabs[1].x, moverW: narrowed.slabs[1].w })
  assert.equal(recovered.event, 'perfect')
  assert.ok(recovered.run.slabs[2].w > narrowed.slabs[1].w)

  const sliced = drop({ ...start, moverX: start.slabs[0].x + 40 })
  assert.equal(sliced.event, 'drop')
  assert.ok(sliced.run.slabs[1].w < start.slabs[0].w)
  assert.equal(sliced.run.combo, 0)

  const missed = drop({ ...start, moverX: 8, moverW: 30 })
  assert.equal(missed.event, 'miss')
  assert.equal(missed.run.over, true)
})

test('the moving block stays on the field and turns at the edges', () => {
  let run = startRun()
  for (let i = 0; i < 80; i++) run = stepMove(run, 0.05)
  assert.ok(run.moverX >= 8)
  assert.ok(run.moverX + run.moverW <= W - 8)
  const edge = stepMove({ ...run, moverX: W - run.moverW - 8, dir: 1 }, 0.2)
  assert.equal(edge.dir, -1)
})

test('refresh restores a stacked run and a miss keeps the record', () => {
  const storage = new Map<string, string>()
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
    getItem: (key: string) => storage.get(key),
    setItem: (key: string, value: string) => storage.set(key, value),
  } })
  assert.deepEqual(loadStack(), { best: 0, height: 0, saved: null })
  const run = drop({ ...startRun(), moverX: startRun().slabs[0].x }).run
  saveStack(run)
  assert.equal(loadStack().best, run.score)
  assert.equal(loadStack().height, 1)
  assert.equal(loadStack().saved?.slabs.length, 2)
  const { kind: _k, time: _t, ...old } = run
  localStorage.setItem('fag.stack', JSON.stringify({ best: 25, height: 1, saved: old }))
  assert.equal(loadStack().saved?.kind, 'plain')
  saveStack({ ...run, over: true, score: 80 })
  assert.deepEqual(loadStack(), { best: 80, height: 1, saved: null })
})
