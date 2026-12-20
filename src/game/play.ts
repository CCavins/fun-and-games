import {
  MAX_LEVEL,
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
import { clearRun, loadMuted, loadRun, loadSeenHelp, saveBest, saveMuted, saveRun, saveSeenHelp } from '../storage.ts'

export interface PlayHandle {
  destroy: () => void
  isActive: () => boolean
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
        <button class="call-btn" data-act="call" type="button" hidden>Call wave</button>
        <div class="powers">
          <button class="power" data-act="mine" type="button"><strong>Mine</strong><span>Plant on the path</span></button>
          <button class="power" data-act="overcharge" type="button"><strong>Rush</strong><span>Faster fire, 8s</span></button>
          <button class="power" data-act="nova" type="button"><strong>Nova</strong><span>Slow all, 3s</span></button>
        </div>
        <p class="power-note" data-k="charges">1/3 charges</p>
        <div class="inspect" data-k="inspect"></div>
        <div class="shop" data-k="shop"></div>
      </div>
      <div class="overlay" data-k="help" ${loadSeenHelp() || restored ? 'hidden' : ''}>
        <div class="sheet">
          <p class="eyebrow">Siege Run</p>
          <h2>Hold the keep</h2>
          <p>Tap a pad, then a tower. You start with Bolt, Cannon, and Frost. Every 10 cleared waves unlocks another tower. Charges refill for Mine, Rush, and Nova. Towers can climb to level 30, and later upgrades cost much more.</p>
          <button class="primary" data-act="help" type="button">Start</button>
        </div>
      </div>
      <div class="overlay" data-k="pause" hidden>
        <div class="sheet">
          <h2>Paused</h2>
          <button class="primary" data-act="resume" type="button">Resume</button>
          <button class="ghost" data-act="mute" type="button">${isMuted() ? 'Unmute' : 'Mute'}</button>
          <button class="ghost" data-act="restart" type="button">Start over</button>
          <button class="ghost" data-act="leave" type="button">Leave run</button>
        </div>
      </div>
      <div class="overlay" data-k="over" hidden>
        <div class="sheet">
          <p class="eyebrow">Run over</p>
          <h2 data-k="final-score">0</h2>
          <p data-k="final-detail"></p>
          <button class="primary" data-act="again" type="button">Play again</button>
          <button class="ghost" data-act="home" type="button">Back to games</button>
        </div>
      </div>
      <div class="overlay" data-k="confirm" hidden>
        <div class="sheet">
          <h2>Leave this run?</h2>
          <p>This ends the current run. Your best score stays.</p>
          <button class="primary" data-act="stay" type="button">Keep playing</button>
          <button class="ghost" data-act="restart" type="button">Start over</button>
          <button class="ghost" data-act="quit" type="button">Leave</button>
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
  }

  function syncHud(): void {
    hud.wave.textContent = String(run.wave)
    hud.lives.textContent = String(run.lives)
    hud.gold.textContent = String(run.gold)
    hud.score.textContent = String(run.score)
    const showBanner = run.bannerLife > 0
    hud.banner.hidden = !showBanner
    hud.banner.textContent = run.banner
    const canCall = run.phase === 'prep' && run.countdown > 0.15 && !paused && run.towers.length > 0
    hud.call.hidden = !canCall
    hud.call.textContent = `Call wave · +${Math.ceil(Math.max(0, run.countdown) * 5)} gold`
    const refill = run.charges >= MAX_CHARGES ? 'full' : `next in ${Math.max(0, CHARGE_SECONDS - run.chargeClock).toFixed(0)}s`
    hud.charges.textContent = `${run.charges}/${MAX_CHARGES} charges · ${refill} · mines ${run.mines.length}/${MAX_MINES}`
    const mineBtn = root.querySelector<HTMLButtonElement>('[data-act="mine"]')!
    const rushBtn = root.querySelector<HTMLButtonElement>('[data-act="overcharge"]')!
    const novaBtn = root.querySelector<HTMLButtonElement>('[data-act="nova"]')!
    mineBtn.disabled = run.charges < 1 || run.mines.length >= MAX_MINES
    rushBtn.disabled = run.charges < 1 || run.time < run.rushReadyAt
    novaBtn.disabled = run.charges < 1 || run.time < run.novaReadyAt
    rushBtn.querySelector('span')!.textContent = run.time < run.rushReadyAt ? `Ready in ${Math.ceil(run.rushReadyAt - run.time)}s` : 'Faster fire, 8s'
    novaBtn.querySelector('span')!.textContent = run.time < run.novaReadyAt ? `Ready in ${Math.ceil(run.novaReadyAt - run.time)}s` : 'Slow all, 3s'
    mineBtn.querySelector('span')!.textContent = run.mines.length >= MAX_MINES ? 'Mine limit reached' : 'Plant on the path'
    renderDock()
  }

  function renderDock(): void {
    const tower = selectedPad === null ? undefined : towerOnPad(run, selectedPad)
    const key = [
      run.gold,
      selectedPad,
      tower?.id ?? 0,
      tower?.level ?? 0,
      tower?.spec ?? '',
      tower && tower.level >= 3 && !tower.spec ? 'pick' : '',
      run.phase,
      run.mineMode ? 'mine' : '',
      run.charges,
      run.wavesCleared,
      run.phase === 'prep' ? Math.ceil(run.countdown) : livingEnemies(run),
    ].join('|')
    if (key === dockKey) return
    dockKey = key
    if (tower) {
      const stats = statsOf(tower)
      const def = TOWERS[tower.kind]
      const nextCost = upgradeCost(tower.kind, tower.level)
      const specName = tower.spec ? SPECS[tower.spec].name : 'No specialty yet'
      let actions = ''
      if (tower.level < 3) {
        actions = `<button class="primary" data-act="upgrade" type="button" ${run.gold < nextCost ? 'disabled' : ''}>Upgrade · ${nextCost}</button>`
      } else if (tower.level >= 3 && !tower.spec) {
        actions = def.specs
          .map((id) => {
            const spec = SPECS[id]
            return `<button class="spec" data-act="spec" data-spec="${id}" type="button"><strong>${spec.name}</strong><span>${spec.blurb}</span></button>`
          })
          .join('')
      } else if (tower.level < MAX_LEVEL) {
        actions = `<button class="primary" data-act="upgrade" type="button" ${run.gold < nextCost ? 'disabled' : ''}>Upgrade · ${nextCost}</button>`
      } else {
        actions = `<p class="muted">Max level</p>`
      }
      hud.inspect.innerHTML = `
        <div class="inspect-head">
          <div>
            <strong>${def.name} · Lv ${tower.level}</strong>
            <span>${specName}</span>
          </div>
          <button class="ghost" data-act="sell" type="button">Sell</button>
        </div>
        <p class="stats">Dmg ${stats.damage.toFixed(0)} · Rng ${stats.range.toFixed(0)} · ${ (1 / stats.cooldown).toFixed(1)}/s</p>
        <div class="spec-row">${actions}</div>
      `
    } else if (run.mineMode) {
      hud.inspect.innerHTML = `<p class="hint">Tap the path to plant a mine. Up to ${MAX_MINES} at once. Each costs 1 charge.</p>`
    } else if (selectedPad !== null) {
      hud.inspect.innerHTML = `<p class="hint">Empty pad. Pick a tower below.</p>`
    } else {
      const waiting = run.phase === 'prep' ? `Next wave in ${Math.max(0, run.countdown).toFixed(1)}s` : `${livingEnemies(run)} on the path`
      hud.inspect.innerHTML = `<p class="hint">${waiting}</p>`
    }

    hud.shop.innerHTML = TOWER_ORDER.map((kind) => {
      const def = TOWERS[kind]
      const unlocked = towerUnlocked(kind, run.wavesCleared)
      const afford = run.gold >= def.cost
      const locked = !unlocked
      return `<button class="tower-btn" data-act="buy" data-kind="${kind}" type="button" ${locked || !afford || selectedPad === null || tower ? 'disabled' : ''}>
        <i style="background:${def.color}"></i>
        <strong>${def.name}</strong>
        <span>${locked ? `Wave ${TOWER_UNLOCK[kind]}` : def.cost}</span>
      </button>`
    }).join('')
  }

  function finishRun(): void {
    if (ended) return
    ended = true
    clearRun()
    const best = saveBest(run.score, run.wavesCleared)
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
    if (!paused && run.phase !== 'over' && hud.help.hidden) {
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
    drawBoard(ctx, run, view, selectedPad, reducedMotion)
    syncHud()
    if (run.phase === 'over') finishRun()
    raf = requestAnimationFrame(frame)
  }

  function persist(): void {
    if (discarded || run.phase === 'over' || run.time < 0.4) return
    saveRun(snapshotRun(run))
  }

  function beginFreshRun(): void {
    discarded = true
    clearRun()
    run = createRun()
    discarded = false
    selectedPad = null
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
      renderDock()
      persist()
      return
    }
    let best: number | null = null
    let bestD = 22
    for (const pad of PADS) {
      const d = Math.hypot(pad.x - board.x, pad.y - board.y)
      if (d < bestD) {
        bestD = d
        best = pad.id
      }
    }
    selectedPad = best
    renderDock()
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
      hud.mute.textContent = next ? 'Unmute' : 'Mute'
    } else if (act === 'mine' || act === 'overcharge' || act === 'nova') {
      if (usePower(run, act)) sfx('upgrade')
      else sfx('deny')
      dockKey = ''
    } else if (act === 'call') {
      if (callWave(run)) sfx('wave')
    } else if (act === 'buy') {
      const kind = btn.dataset.kind as TowerKind
      if (selectedPad === null) return
      if (placeTower(run, selectedPad, kind)) sfx('place')
      else sfx('deny')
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
      if (run.phase !== 'over' && run.time > 0.5) {
        paused = true
        hud.confirm.hidden = false
      } else onLeave()
    } else if (act === 'stay') {
      hud.confirm.hidden = true
      paused = false
      last = performance.now()
    } else if (act === 'quit' || act === 'home') {
      discarded = true
      clearRun()
      onLeave()
    }
  }

  function onVis(): void {
    if (document.hidden && run.phase !== 'over') {
      paused = true
      hud.pause.hidden = false
      persist()
    }
  }

  function onHide(): void {
    persist()
  }

  function onKey(ev: KeyboardEvent): void {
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
