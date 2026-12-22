import {
  MAX_LEVEL,
  NOVA_COOLDOWN,
  NOVA_SECONDS,
  RUSH_SECONDS,
  SELL_RATIO,
  SPECS,
  TOWERS,
  TOWER_ORDER,
  TOWER_UNLOCK,
  towerUnlocked,
  upgradeCost,
  type SpecId,
  type TowerKind,
} from './balance.ts'
import { PADS } from './map.ts'
import { isMuted, setMuted, sfx } from './audio.ts'
import { drawBoard, fitView, screenToBoard, type View } from './render.ts'
import {
  callWave,
  canUsePower,
  chooseSpec,
  createRun,
  livingEnemies,
  placeMine,
  placeTower,
  restoreRun,
  sellTower,
  snapshotRun,
  statsOf,
  step,
  towerOnPad,
  upgradeTower,
  usePower,
  type SavedRun,
} from './sim.ts'
import { CHARGE_SECONDS, MAX_CHARGES, MAX_MINES } from './balance.ts'
import { nextGoal, rewardList, settle } from '../results.ts'
import { clearRun, loadBest, loadMuted, loadRun, loadSeenHelp, saveBest, saveMuted, saveRun, saveSeenHelp } from '../storage.ts'

export interface PlayHandle {
  destroy: () => void
  isActive: () => boolean
}

const towerIcon: Record<TowerKind, string> = {
  bolt: 'M4 20 19 5 M9 20H4v-5 M10 17l-3-3 M13 5l7-1-1 7',
  cannon: 'M4 13 17 4l4 6-11 7 M14 6l5 5 M10 20h10 M10 17a4 4 0 1 1-8 0 4 4 0 0 1 8 0Z',
  frost: 'M12 2v20 M4 7l16 10 M4 17 20 7 M9 4l3 3 3-3 M9 20l3-3 3 3 M4 11l4-2-1-4 M20 13l-4 2 1 4 M4 13l4 2-1 4 M20 11l-4-2 1-4',
  arc: 'M14 2 4 14h7l-1 8 10-13h-7Z',
  longbow: 'M4 4q16 0 16 16L4 4 M4 20 20 4 M16 4h4v4',
  flame: 'M11 2q2 5-4 9l-2-2c-6 17 22 17 13-1l-2 4q1-6-5-10Z',
  lance: 'M3 21 14 10 M11 8l10-5-5 10Z M4 14l6 6',
}

export function mountPlay(root: HTMLElement, onLeave: () => void): PlayHandle {
  setMuted(loadMuted())
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches

  const saved = loadRun<SavedRun>()
  const restored = saved ? restoreRun(saved) : null

  root.innerHTML = `
    <section class="play" aria-label="Siege Run">
      <header class="hud">
        <button class="icon-btn" data-act="leave" type="button" aria-label="Leave run">Back</button>
        <div class="hud-stats">
          <div><span>Wave</span><strong data-k="wave">1</strong></div>
          <div><span>Lives</span><strong data-k="lives">18</strong></div>
          <div><span>Gold</span><strong data-k="gold">0</strong></div>
          <div><span>Score</span><strong data-k="score">0</strong></div>
        </div>
        <button class="icon-btn" data-act="speed" type="button">1x</button>
        <button class="icon-btn" data-act="pause" type="button">Pause</button>
      </header>
      <div class="stage">
        <canvas class="board" aria-label="Battlefield"></canvas>
        <div class="banner" data-k="banner" hidden></div>
      </div>
      <div class="dock">
        <button class="call-btn" data-act="call" type="button" disabled>
          <strong></strong><span></span>
        </button>
        <div class="powers">
          <button class="power" data-act="mine" type="button"><strong>Mine</strong><span></span></button>
          <button class="power" data-act="overcharge" type="button"><strong>Rush</strong><span></span></button>
          <button class="power" data-act="nova" type="button"><strong>Nova</strong><span></span></button>
        </div>
        <p class="power-note" data-k="charges">1/3 charges</p>
        <div class="inspect" data-k="inspect"></div>
        <div class="shop" data-k="shop"></div>
      </div>
      <div class="overlay" data-k="help" ${loadSeenHelp() || restored ? 'hidden' : ''}>
        <div class="sheet">
          <p class="eyebrow">Siege Run</p>
          <h2>Hold the keep</h2>
          <p>Tap a + pad, then pick a tower. Tap it again to upgrade or switch targets. Clear 10 waves to unlock Arc.</p>
          <p>Call the wave early for gold. Plant mines on the road or save charges for Rush and Nova during combat.</p>
          <button class="primary" data-act="help" type="button">Start</button>
        </div>
      </div>
      <div class="overlay" data-k="pause" hidden>
        <div class="sheet">
          <h2>Paused</h2>
          <button class="primary" data-act="resume" type="button">Resume</button>
          <button class="ghost" data-act="mute" type="button">${isMuted() ? 'Sound off' : 'Sound on'}</button>
          <button class="ghost" data-act="restart" type="button">Start over</button>
          <a class="ghost" href="#/games/siege">How to play</a>
          <button class="ghost" data-act="leave" type="button">Leave run</button>
        </div>
      </div>
      <div class="overlay" data-k="over" hidden>
        <div class="sheet">
          <p class="eyebrow">Run over</p>
          <h2 data-k="final-score">0</h2>
          <p data-k="final-detail"></p>
          <ul class="rewards" data-k="rewards"></ul>
          <p data-k="next"></p>
          <button class="primary" data-act="again" type="button">Play again</button>
          <button class="ghost" data-act="home" type="button">Back to games</button>
        </div>
      </div>
      <div class="overlay" data-k="confirm" hidden>
        <div class="sheet">
          <h2>Back to games?</h2>
          <p>Save this run on your device and pick it up later, or end the run and keep your best score.</p>
          <button class="primary" data-act="save-exit" type="button">Save and exit</button>
          <button class="ghost" data-act="stay" type="button">Keep playing</button>
          <button class="ghost" data-act="restart" type="button">Start over</button>
          <button class="ghost" data-act="quit" type="button">End run and exit</button>
        </div>
      </div>
      <div class="overlay" data-k="restart" hidden>
        <div class="sheet">
          <h2>Start over?</h2>
          <p>This ends the current run and starts a new one. Your best score stays.</p>
          <button class="primary" data-act="restart-yes" type="button">Start over</button>
          <button class="ghost" data-act="restart-no" type="button">Keep playing</button>
        </div>
      </div>
    </section>
  `

  const canvas = root.querySelector<HTMLCanvasElement>('canvas.board')!
  const stage = root.querySelector<HTMLElement>('.stage')!
  const ctx = canvas.getContext('2d')!

  let run = restored ?? createRun()
  let selectedPad: number | null = null
  let blueprint: TowerKind | null = null
  let paused = Boolean(restored)
  let speed = 1
  let view: View = fitView(1, 1, 1)
  let raf = 0
  let last = performance.now()
  let acc = 0
  let lastKills = 0
  let lastLives = run.lives
  let lastWave = run.wave
  let lastShots = 0
  let lastShotSound = 0
  let ended = false
  let destroyed = false
  let discarded = false
  let dockKey = ''

  const hud = {
    wave: root.querySelector('[data-k="wave"]')!,
    lives: root.querySelector('[data-k="lives"]')!,
    gold: root.querySelector('[data-k="gold"]')!,
    score: root.querySelector('[data-k="score"]')!,
    banner: root.querySelector<HTMLElement>('[data-k="banner"]')!,
    inspect: root.querySelector<HTMLElement>('[data-k="inspect"]')!,
    shop: root.querySelector<HTMLElement>('[data-k="shop"]')!,
    call: root.querySelector<HTMLButtonElement>('[data-act="call"]')!,
    mine: root.querySelector<HTMLButtonElement>('[data-act="mine"]')!,
    rush: root.querySelector<HTMLButtonElement>('[data-act="overcharge"]')!,
    nova: root.querySelector<HTMLButtonElement>('[data-act="nova"]')!,
    pause: root.querySelector<HTMLElement>('[data-k="pause"]')!,
    over: root.querySelector<HTMLElement>('[data-k="over"]')!,
    confirm: root.querySelector<HTMLElement>('[data-k="confirm"]')!,
    restart: root.querySelector<HTMLElement>('[data-k="restart"]')!,
    help: root.querySelector<HTMLElement>('[data-k="help"]')!,
    speed: root.querySelector<HTMLButtonElement>('[data-act="speed"]')!,
    mute: root.querySelector<HTMLButtonElement>('[data-act="mute"]')!,
    charges: root.querySelector('[data-k="charges"]')!,
  }

  function resize(): void {
    const rect = stage.getBoundingClientRect()
    const dpr = Math.min(2, window.devicePixelRatio || 1)
    canvas.width = Math.max(1, Math.floor(rect.width * dpr))
    canvas.height = Math.max(1, Math.floor(rect.height * dpr))
    canvas.style.width = `${rect.width}px`
    canvas.style.height = `${rect.height}px`
    view = fitView(rect.width, rect.height, dpr)
    drawBoard(ctx, run, view, selectedPad, reducedMotion)
  }

  function text(el: Element, value: string | number): void {
    if (el.textContent !== String(value)) el.textContent = String(value)
  }

  function awaitingBuild(): boolean {
    return run.time === 0 && run.towers.length === 0
  }

  function syncHud(): void {
    text(hud.wave, run.wave)
    text(hud.lives, run.lives)
    text(hud.gold, run.gold)
    text(hud.score, run.score)
    const hideBanner = awaitingBuild() || run.bannerLife <= 0
    if (hud.banner.hidden !== hideBanner) hud.banner.hidden = hideBanner
    text(hud.banner, run.banner)
    const prep = run.phase === 'prep'
    const active = livingEnemies(run)
    const pending = run.spawnQueue.length - run.spawnIndex
    const canCall = prep && run.towers.length > 0
    if (hud.call.disabled === canCall) hud.call.disabled = !canCall
    const label = run.wave % 10 === 0 ? 'Boss wave' : 'Wave'
    text(hud.call.children[0], canCall ? `Call wave · +${Math.ceil(run.countdown * 5)} gold` : `${label} ${run.wave}`)
    text(hud.call.children[1], awaitingBuild() ? 'Build to start' : prep ? `${label} in ${Math.ceil(run.countdown)}s` : `${active} on road · ${pending} incoming`)
    const refill = awaitingBuild() ? 'build to recharge' : run.charges >= MAX_CHARGES ? 'full' : `+1 in ${Math.ceil(CHARGE_SECONDS - run.chargeClock)}s`
    text(hud.charges, `${run.charges}/${MAX_CHARGES} charges · ${refill}  •  Mines ${run.mines.length}/${MAX_MINES}`)
    const rush = Math.ceil(run.overchargeUntil - run.time)
    const nova = Math.ceil(run.novaReadyAt - run.time)
    const slow = nova - NOVA_COOLDOWN + NOVA_SECONDS
    for (const [button, power, boosted] of [
      [hud.mine, 'mine', run.mineMode],
      [hud.rush, 'overcharge', rush > 0],
      [hud.nova, 'nova', slow > 0],
    ] as const) {
      const enabled = canUsePower(run, power)
      if (button.disabled === enabled) button.disabled = !enabled
      button.classList.toggle('active', boosted)
    }
    text(hud.rush.children[1], rush > 0 ? `Active · ${rush}s` : `+40% fire · ${RUSH_SECONDS}s`)
    text(hud.nova.children[1], slow > 0 ? `Slowed · ${slow}s` : nova > 0 ? `Ready in ${nova}s` : `−60% speed · ${NOVA_SECONDS}s`)
    text(hud.mine.children[1], run.mineMode ? 'Tap to cancel' : run.mines.length >= MAX_MINES ? 'Limit reached' : 'Trap the road')
    renderDock()
  }

  function renderDock(): void {
    const tower = selectedPad === null ? undefined : towerOnPad(run, selectedPad)
    const nextCost = tower ? upgradeCost(tower.kind, tower.level) : 0
    const key = [selectedPad, blueprint, tower?.id, tower?.level, tower?.spec, tower?.priority,
      run.mineMode, run.wavesCleared, tower ? run.gold >= nextCost : TOWER_ORDER.map(kind => run.gold >= TOWERS[kind].cost)].join('|')
    if (key === dockKey) return
    dockKey = key
    hud.shop.hidden = Boolean(tower) || run.mineMode
    if (run.mineMode) {
      hud.inspect.innerHTML = `<p class="hint">Tap the road to plant a mine · 1 charge<br>Blasts nearby ground enemies. No cooldown.</p>`
      return
    }
    if (tower) {
      const stats = statsOf(tower)
      const def = TOWERS[tower.kind]
      const specName = tower.spec ? SPECS[tower.spec].name : tower.level === 3 ? 'Pick a specialty' : def.role
      let actions = ''
      if (tower.level >= 3 && !tower.spec) {
        actions = def.specs
          .map((id) => {
            const spec = SPECS[id]
            return `<button class="spec" data-act="spec" data-spec="${id}" type="button"><strong>${spec.name}</strong><span>${spec.blurb}</span></button>`
          })
          .join('')
      } else {
        actions = `<button class="ghost" data-act="priority" type="button">Aim: ${tower.priority === 'strong' ? 'Strong' : 'First'}</button>
          <button class="primary" data-act="upgrade" type="button" ${!nextCost || run.gold < nextCost ? 'disabled' : ''}>${tower.level === MAX_LEVEL ? 'Max level' : `Upgrade · ${nextCost}`}</button>`
      }
      hud.inspect.innerHTML = `
        <div class="inspect-head">
          <div>
            <strong>${def.name} · Lv ${tower.level} <span>${specName}</span></strong>
            <p class="stats">${stats.damage.toFixed(0)} dmg · ${stats.range.toFixed(0)} range · ${(1 / stats.cooldown).toFixed(1)} shots/s</p>
          </div>
          <button class="ghost" data-act="sell" type="button">Sell +${Math.round(tower.spent * SELL_RATIO)}</button>
        </div>
        <div class="spec-row">${actions}</div>
      `
      return
    }
    const hint = blueprint ? `${TOWERS[blueprint].role} · Tap a + pad` :
      selectedPad === null ? 'Tap a + pad to build or a tower to upgrade' : 'Choose a tower'
    hud.inspect.innerHTML = `<p class="hint">${hint}</p>`
    hud.shop.innerHTML = TOWER_ORDER.map((kind) => {
      const def = TOWERS[kind]
      const unlocked = towerUnlocked(kind, run.wavesCleared)
      const afford = run.gold >= def.cost
      const locked = !unlocked
      return `<button class="tower-btn" data-act="buy" data-kind="${kind}" type="button" aria-pressed="${blueprint === kind}" title="${def.role}" ${locked || !afford ? 'disabled' : ''}>
        <svg aria-hidden="true" viewBox="0 0 24 24" stroke="${def.color}" fill="none" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="${towerIcon[kind]}"/></svg>
        <strong>${def.name}</strong>
        <span>${locked ? `Clear ${TOWER_UNLOCK[kind]}` : `${def.cost} gold`}</span>
      </button>`
    }).join('')
  }

  function finishRun(): void {
    if (ended) return
    ended = true
    clearRun()
    const previous = loadBest().score
    const best = saveBest(run.score, run.wavesCleared)
    const rewards = settle('siege', run.score, previous, true)
    root.querySelector('[data-k="rewards"]')!.innerHTML = rewardList(rewards)
    root.querySelector('[data-k="next"]')!.textContent = nextGoal('siege', run.score, previous)
    if (rewards.length) sfx('fanfare')
    const scoreEl = root.querySelector('[data-k="final-score"]')!
    const detail = root.querySelector('[data-k="final-detail"]')!
    scoreEl.textContent = String(run.score)
    detail.textContent = `Cleared ${run.wavesCleared} waves · ${run.kills} kills · Best ${best.score}`
    hud.over.hidden = false
  }

  function frame(now: number): void {
    if (destroyed) return
    const dt = Math.min(0.05, (now - last) / 1000)
    last = now
    if (!paused && !awaitingBuild() && run.phase !== 'over' && hud.help.hidden) {
      acc += dt * (run.phase === 'prep' ? 1 : speed)
      let steps = 0
      while (acc >= 1 / 60 && steps < 5) {
        step(run, 1 / 60)
        acc -= 1 / 60
        steps += 1
      }
      if (run.kills > lastKills) sfx('kill')
      if (run.lives < lastLives) sfx('leak')
      if (run.wave !== lastWave && run.phase === 'prep') sfx('wave')
      if (run.shots > lastShots && now - lastShotSound > 70) {
        sfx('shot')
        lastShotSound = now
      }
      lastKills = run.kills
      lastLives = run.lives
      lastWave = run.wave
      lastShots = run.shots
    }
    if (!paused && !ended && hud.help.hidden) {
      drawBoard(ctx, run, view, selectedPad, reducedMotion)
      syncHud()
      if (run.phase === 'over') finishRun()
    }
    raf = requestAnimationFrame(frame)
  }

  function persist(): void {
    if (discarded || run.phase === 'over' || (awaitingBuild() && !run.mines.length)) return
    saveRun(snapshotRun(run))
  }

  function beginFreshRun(): void {
    discarded = true
    clearRun()
    run = createRun()
    discarded = false
    selectedPad = null
    blueprint = null
    acc = 0
    paused = false
    ended = false
    lastKills = 0
    lastLives = run.lives
    lastWave = run.wave
    lastShots = 0
    dockKey = ''
    hud.over.hidden = true
    hud.pause.hidden = true
    hud.confirm.hidden = true
    hud.restart.hidden = true
    hud.help.hidden = true
    last = performance.now()
  }

  function onPointer(ev: PointerEvent): void {
    if (run.phase === 'over' || paused) return
    const rect = canvas.getBoundingClientRect()
    const board = screenToBoard(view, ev.clientX - rect.left, ev.clientY - rect.top)
    if (run.mineMode) {
      if (placeMine(run, board.x, board.y)) sfx('place')
      else sfx('deny')
      dockKey = ''
      syncHud()
      persist()
      return
    }
    let best: number | null = null
    let bestD = Math.max(24, 22 / view.scale)
    for (const pad of PADS) {
      const d = Math.hypot(pad.x - board.x, pad.y - board.y)
      if (d < bestD) {
        bestD = d
        best = pad.id
      }
    }
    if (blueprint && best !== null && !towerOnPad(run, best)) {
      if (placeTower(run, best, blueprint)) sfx('place')
      else sfx('deny')
    }
    blueprint = null
    selectedPad = best === selectedPad ? null : best
    syncHud()
  }

  function onClick(ev: Event): void {
    const btn = (ev.target as HTMLElement).closest<HTMLElement>('[data-act]')
    if (!btn) return
    const act = btn.dataset.act
    if (act === 'help') {
      hud.help.hidden = true
      saveSeenHelp()
      sfx('wave')
    } else if (act === 'pause') {
      paused = true
      hud.pause.hidden = false
    } else if (act === 'resume') {
      paused = false
      hud.pause.hidden = true
      last = performance.now()
    } else if (act === 'speed') {
      speed = speed === 1 ? 2 : 1
      hud.speed.textContent = `${speed}x`
    } else if (act === 'mute') {
      const next = !isMuted()
      setMuted(next)
      saveMuted(next)
      hud.mute.textContent = next ? 'Sound off' : 'Sound on'
    } else if (act === 'mine' || act === 'overcharge' || act === 'nova') {
      blueprint = null
      if (usePower(run, act)) sfx('upgrade')
      else sfx('deny')
      dockKey = ''
    } else if (act === 'call') {
      if (callWave(run)) sfx('wave')
    } else if (act === 'buy') {
      const kind = btn.dataset.kind as TowerKind
      if (selectedPad === null) blueprint = blueprint === kind ? null : kind
      else if (placeTower(run, selectedPad, kind)) sfx('place')
      else sfx('deny')
    } else if (act === 'priority') {
      const tower = selectedPad === null ? undefined : towerOnPad(run, selectedPad)
      if (tower) tower.priority = tower.priority === 'strong' ? 'first' : 'strong'
    } else if (act === 'upgrade') {
      const tower = selectedPad === null ? undefined : towerOnPad(run, selectedPad)
      if (tower && upgradeTower(run, tower.id)) sfx('upgrade')
      else sfx('deny')
    } else if (act === 'spec') {
      const tower = selectedPad === null ? undefined : towerOnPad(run, selectedPad)
      const spec = btn.dataset.spec as SpecId
      if (tower && chooseSpec(run, tower.id, spec)) sfx('upgrade')
      else sfx('deny')
    } else if (act === 'sell') {
      const tower = selectedPad === null ? undefined : towerOnPad(run, selectedPad)
      if (tower && sellTower(run, tower.id)) sfx('place')
    } else if (act === 'again') {
      beginFreshRun()
    } else if (act === 'restart') {
      paused = true
      hud.pause.hidden = true
      hud.confirm.hidden = true
      hud.restart.hidden = false
    } else if (act === 'restart-yes') {
      beginFreshRun()
    } else if (act === 'restart-no') {
      hud.restart.hidden = true
      hud.pause.hidden = false
    } else if (act === 'leave') {
      if (run.phase !== 'over' && (run.time > 0 || run.towers.length || run.mines.length)) {
        paused = true
        hud.pause.hidden = true
        hud.confirm.hidden = false
      } else onLeave()
    } else if (act === 'save-exit') {
      onLeave()
    } else if (act === 'stay') {
      hud.confirm.hidden = true
      paused = false
      last = performance.now()
    } else if (act === 'quit' || act === 'home') {
      discarded = true
      clearRun()
      onLeave()
    }
    if (!destroyed) syncHud()
  }

  function onVis(): void {
    if (document.hidden && !paused && hud.help.hidden && run.phase !== 'over') {
      paused = true
      hud.pause.hidden = false
      persist()
    }
  }

  function onHide(): void {
    persist()
  }

  function onKey(ev: KeyboardEvent): void {
    if (!hud.confirm.hidden || !hud.restart.hidden || !hud.help.hidden || ended) return
    if (ev.key === ' ' || ev.key === 'Escape') {
      ev.preventDefault()
      if (paused) {
        paused = false
        hud.pause.hidden = true
      } else {
        paused = true
        hud.pause.hidden = false
      }
    }
  }

  const stageObserver = new ResizeObserver(() => resize())
  stageObserver.observe(stage)

  canvas.addEventListener('pointerdown', onPointer)
  root.addEventListener('click', onClick)
  window.addEventListener('resize', resize)
  document.addEventListener('visibilitychange', onVis)
  window.addEventListener('keydown', onKey)
  window.addEventListener('pagehide', onHide)
  if (restored) hud.pause.hidden = false
  resize()
  syncHud()
  raf = requestAnimationFrame(frame)
  const saveTimer = window.setInterval(persist, 1000)

  return {
    isActive: () => run.phase !== 'over' && run.time > 0.2,
    destroy: () => {
      destroyed = true
      persist()
      window.clearInterval(saveTimer)
      cancelAnimationFrame(raf)
      stageObserver.disconnect()
      canvas.removeEventListener('pointerdown', onPointer)
      root.removeEventListener('click', onClick)
      window.removeEventListener('resize', resize)
      document.removeEventListener('visibilitychange', onVis)
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('pagehide', onHide)
    },
  }
}
