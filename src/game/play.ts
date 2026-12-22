import {
  BOONS,
  BOON_EVERY,
  BOSSES,
  MAX_LEVEL,
  NOVA_COOLDOWN,
  SELL_RATIO,
  SPECS,
  TOWERS,
  TOWER_ORDER,
  TOWER_UNLOCK,
  bossFor,
  towerUnlocked,
  wavePreview,
  type BoonId,
  type SpecId,
  type TowerKind,
} from './balance.ts'
import { BOARD_H, BOARD_W, MAPS, type MapId } from './map.ts'
import { loadAtlas, drawFrame } from '../sprites.ts'
import { countDown } from '../countdown.ts'
import { boonIcon } from './boons.ts'
import frames from './atlas.json'
import atlasUrl from './atlas.webp'
import { buzz, isMuted, setMuted, sfx } from './audio.ts'
import { TOWER_ART, drawBoard, enemyArt, fitView, screenToBoard, terrainOf, type View } from './render.ts'
import {
  callWave,
  canUsePower,
  chargeSeconds,
  chipIce,
  chooseBoon,
  chooseSpec,
  costOf,
  createRun,
  livingEnemies,
  maxCharges,
  novaSeconds,
  placeMine,
  placeTower,
  restoreRun,
  rushSeconds,
  sellTower,
  snapshotRun,
  statsOf,
  step,
  towerOnPad,
  upgradeTower,
  usePower,
  type SavedRun,
} from './sim.ts'
import { MAX_MINES } from './balance.ts'
import { nextGoal, rewardList, settle } from '../results.ts'
import { clearRun, loadBest, loadMapBests, loadMuted, loadRun, loadSeenHelp, saveBest, saveMapBest, saveMuted, saveRun, saveSeenHelp } from '../storage.ts'
import '../styles/shell.css'
import './play.css'

export interface PlayHandle {
  destroy: () => void
  isActive: () => boolean
}

export async function mountPlay(root: HTMLElement, onLeave: () => void): Promise<PlayHandle> {
  const atlas = await loadAtlas(atlasUrl, frames)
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
        <div class="countdown" aria-hidden="true" hidden></div>
      </div>
      <div class="dock">
        <button class="call-btn" data-act="call" type="button" disabled>
          <span class="call-text"><strong></strong><span></span></span>
          <span class="preview" data-k="preview"></span>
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
      <div class="overlay" data-k="help" hidden>
        <div class="sheet start">
          <h2>Pick your ground</h2>
          ${loadSeenHelp() ? '' : '<p>Tap a + pad to build a tower, and tap it again to upgrade. Stop the raiders before they reach your castle.</p>'}
          <div class="maps" data-k="maps"></div>
        </div>
      </div>
      <div class="overlay" data-k="boons" hidden>
        <div class="sheet boons">
          <p class="eyebrow" data-k="boon-count"></p>
          <h2>Choose an upgrade</h2>
          <div data-k="boon-list"></div>
          <p class="fine">It lasts for this whole run.</p>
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
  let stopCount: (() => void) | null = null
  let previewKey = ''
  let lastBoom = 0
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
    boons: root.querySelector<HTMLElement>('[data-k="boons"]')!,
    preview: root.querySelector<HTMLElement>('[data-k="preview"]')!,
    counter: root.querySelector<HTMLElement>('.countdown')!,
    speed: root.querySelector<HTMLButtonElement>('[data-act="speed"]')!,
    mute: root.querySelector<HTMLButtonElement>('[data-act="mute"]')!,
    charges: root.querySelector('[data-k="charges"]')!,
  }

  /** Fill every sprite placeholder inside an element. */
  function paint(box: HTMLElement): void {
    for (const icon of box.querySelectorAll<HTMLCanvasElement>('canvas[data-sprite]')) {
      const name = icon.dataset.sprite!
      const [, , w, h, ax, ay] = atlas.frames[name]
      const scale = Math.min(icon.width / w, icon.height / h)
      drawFrame(icon.getContext('2d')!, atlas, name, (icon.width - w * scale) / 2 + ax * scale, (icon.height - h * scale) / 2 + ay * scale, { scale })
    }
  }

  function showMaps(): void {
    const bests = loadMapBests()
    const list = root.querySelector<HTMLElement>('[data-k="maps"]')!
    list.innerHTML = MAPS.map(map => `<button class="map" data-act="map" data-map="${map.id}" type="button">
      <canvas width="120" height="187" aria-hidden="true"></canvas>
      <span><strong>${map.name}</strong><span>${map.note}</span><em>${bests[map.id] ? `Best: ${bests[map.id]} waves` : 'Not played yet'}</em></span>
    </button>`).join('')
    list.querySelectorAll('canvas').forEach((mini, i) => mini.getContext('2d')!.drawImage(terrainOf(MAPS[i], atlas), 0, 0, 120, 120 * BOARD_H / BOARD_W))
    hud.help.hidden = false
  }

  function showBoons(): void {
    root.querySelector('[data-k="boon-count"]')!.textContent = `${run.boons.length * BOON_EVERY + BOON_EVERY} waves cleared`
    root.querySelector('[data-k="boon-list"]')!.innerHTML = run.offer.map(id => {
      const have = run.boons.filter(boon => boon === id).length
      return `<button class="boon" data-act="boon" data-boon="${id}" type="button">${boonIcon(id)}<span><strong>${BOONS[id].name}</strong><span>${BOONS[id].blurb}</span></span>${have ? `<em>Have ${have}</em>` : ''}</button>`
    }).join('')
    hud.boons.hidden = false
    sfx('power')
    hud.boons.querySelector<HTMLElement>('.boon')!.focus({ preventScroll: true })
  }

  /** Give the player a moment to find their place when enemies are already on the road. */
  function unpause(): void {
    hud.pause.hidden = true
    hud.confirm.hidden = true
    stopCount?.()
    const go = () => {
      stopCount = null
      paused = false
      last = performance.now()
    }
    if (run.phase === 'wave') stopCount = countDown(hud.counter, reducedMotion, go)
    else go()
  }

  function pause(): void {
    stopCount?.()
    stopCount = null
    paused = true
    persist()
    hud.pause.hidden = false
  }

  function resize(): void {
    const rect = stage.getBoundingClientRect()
    const dpr = Math.min(2, window.devicePixelRatio || 1)
    canvas.width = Math.max(1, Math.floor(rect.width * dpr))
    canvas.height = Math.max(1, Math.floor(rect.height * dpr))
    canvas.style.width = `${rect.width}px`
    canvas.style.height = `${rect.height}px`
    view = fitView(rect.width, rect.height, dpr)
    drawBoard(ctx, atlas, run, view, selectedPad, reducedMotion)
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
    const label = run.wave % 10 === 0 ? 'Boss' : 'Wave'
    const callText = hud.call.children[0]
    text(callText.children[0], canCall ? `Call wave · +${Math.ceil(run.countdown * 5)} gold` : run.wave % 10 === 0 ? BOSSES[bossFor(run.wave)].name : `Wave ${run.wave}`)
    text(callText.children[1], awaitingBuild() ? 'Build to start' : prep ? `${label} in ${Math.ceil(run.countdown)}s` : `${active} here · ${pending} to come`)
    if (previewKey !== String(run.wave)) {
      previewKey = String(run.wave)
      const list = wavePreview(run.wave)
      hud.preview.ariaLabel = 'Coming: ' + list.map(({ kind, count }) => `${count} ${kind}`).join(', ')
      hud.preview.innerHTML = list.map(({ kind, count }) => `<span><canvas data-sprite="${enemyArt(kind, bossFor(run.wave))}" width="60" height="60"></canvas><b>${count}</b></span>`).join('')
      hud.preview.classList.toggle('tight', list.length > 5)
      paint(hud.preview)
    }
    const refill = awaitingBuild() ? 'build to recharge' : run.charges >= maxCharges(run) ? 'full' : `+1 in ${Math.ceil(chargeSeconds(run) - run.chargeClock)}s`
    text(hud.charges, `${run.charges}/${maxCharges(run)} charges · ${refill}  •  Mines ${run.mines.length}/${MAX_MINES}`)
    const rush = Math.ceil(run.overchargeUntil - run.time)
    const nova = Math.ceil(run.novaReadyAt - run.time)
    const slow = nova - NOVA_COOLDOWN + 3
    for (const [button, power, boosted] of [
      [hud.mine, 'mine', run.mineMode],
      [hud.rush, 'overcharge', rush > 0],
      [hud.nova, 'nova', slow > 0],
    ] as const) {
      const enabled = canUsePower(run, power)
      if (button.disabled === enabled) button.disabled = !enabled
      button.classList.toggle('active', boosted)
    }
    text(hud.rush.children[1], rush > 0 ? `Active · ${rush}s` : `+40% fire · ${rushSeconds(run)}s`)
    text(hud.nova.children[1], slow > 0 ? `Slowed · ${slow}s` : nova > 0 ? `Ready in ${nova}s` : `−60% speed · ${novaSeconds(run)}s`)
    text(hud.mine.children[1], run.mineMode ? 'Tap to cancel' : run.mines.length >= MAX_MINES ? 'Limit reached' : 'Trap the road')
    renderDock()
  }

  function renderDock(): void {
    const tower = selectedPad === null ? undefined : towerOnPad(run, selectedPad)
    const nextCost = tower ? costOf(run, tower) : 0
    const key = [selectedPad, blueprint, tower?.id, tower?.level, tower?.spec, tower?.priority,
      run.mineMode, run.wavesCleared, run.boons.length, tower ? run.gold >= nextCost : TOWER_ORDER.map(kind => run.gold >= TOWERS[kind].cost)].join('|')
    if (key === dockKey) return
    dockKey = key
    hud.shop.hidden = Boolean(tower) || run.mineMode
    if (run.mineMode) {
      hud.inspect.innerHTML = `<p class="hint">Tap the road to plant a mine · 1 charge<br>Blasts nearby ground enemies. No cooldown.</p>`
      return
    }
    if (tower) {
      const stats = statsOf(run, tower)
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
        <canvas data-sprite="${TOWER_ART[kind]}" width="68" height="68" aria-hidden="true"></canvas>
        <strong>${def.name}</strong>
        <span>${locked ? `Clear ${TOWER_UNLOCK[kind]}` : `${def.cost} gold`}</span>
      </button>`
    }).join('')
    paint(hud.shop)
  }

  function finishRun(): void {
    if (ended) return
    ended = true
    clearRun()
    const previous = loadBest().score
    const best = saveBest(run.score, run.wavesCleared)
    saveMapBest(run.map.id, run.wavesCleared)
    const rewards = settle('siege', run.score, previous, true)
    root.querySelector('[data-k="rewards"]')!.innerHTML = rewardList(rewards)
    root.querySelector('[data-k="next"]')!.textContent = nextGoal('siege', run.score, previous)
    if (rewards.length) sfx('fanfare')
    const scoreEl = root.querySelector('[data-k="final-score"]')!
    const detail = root.querySelector('[data-k="final-detail"]')!
    scoreEl.textContent = String(run.score)
    detail.textContent = `${run.map.name} · Cleared ${run.wavesCleared} waves · ${run.kills} kills · Best ${best.score}`
    hud.over.hidden = false
  }

  function frame(now: number): void {
    if (destroyed) return
    const dt = Math.min(0.05, (now - last) / 1000)
    last = now
    if (!paused && !awaitingBuild() && run.phase !== 'over' && hud.help.hidden && hud.boons.hidden) {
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
      if (run.offer.length) showBoons()
      if (run.shake > lastBoom + 0.3) buzz(30)
      lastBoom = run.shake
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
      drawBoard(ctx, atlas, run, view, selectedPad, reducedMotion)
      syncHud()
      if (run.phase === 'over') finishRun()
    }
    raf = requestAnimationFrame(frame)
  }

  function persist(): void {
    if (discarded || run.phase === 'over' || (awaitingBuild() && !run.mines.length)) return
    saveRun(snapshotRun(run))
  }

  function beginFreshRun(map: MapId = run.map.id): void {
    discarded = true
    clearRun()
    stopCount?.()
    stopCount = null
    run = createRun(map)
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
    previewKey = ''
    hud.boons.hidden = true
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
    for (const pad of run.map.pads) {
      const d = Math.hypot(pad.x - board.x, pad.y - board.y)
      if (d < bestD) {
        bestD = d
        best = pad.id
      }
    }
    const iced = best === null ? undefined : towerOnPad(run, best)
    if (iced && chipIce(run, iced)) {
      sfx('brick')
      return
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
    if (act === 'map') {
      saveSeenHelp()
      beginFreshRun(btn.dataset.map as MapId)
      sfx('wave')
    } else if (act === 'boon') {
      if (chooseBoon(run, btn.dataset.boon as BoonId)) sfx('upgrade')
      hud.boons.hidden = true
      last = performance.now()
      persist()
    } else if (act === 'pause') {
      pause()
    } else if (act === 'resume') {
      unpause()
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
      showMaps()
    } else if (act === 'restart') {
      paused = true
      hud.pause.hidden = true
      hud.confirm.hidden = true
      hud.restart.hidden = false
    } else if (act === 'restart-yes') {
      beginFreshRun()
      showMaps()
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
      unpause()
    } else if (act === 'quit' || act === 'home') {
      discarded = true
      clearRun()
      onLeave()
    }
    if (!destroyed) syncHud()
  }

  function onVis(): void {
    if (document.hidden && (!paused || stopCount) && hud.help.hidden && run.phase !== 'over') pause()
  }

  function onHide(): void {
    persist()
  }

  function onKey(ev: KeyboardEvent): void {
    if (!hud.confirm.hidden || !hud.restart.hidden || !hud.help.hidden || !hud.boons.hidden || ended) return
    // Space on a focused button should press it.
    if (ev.key === ' ' && (ev.target as Element | null)?.closest?.('button, a')) return
    if (ev.key === ' ' || ev.key === 'Escape') {
      ev.preventDefault()
      if (paused && !stopCount) unpause()
      else pause()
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
  else showMaps()
  resize()
  syncHud()
  raf = requestAnimationFrame(frame)
  const saveTimer = window.setInterval(persist, 1000)

  return {
    isActive: () => run.phase !== 'over' && run.time > 0.2,
    destroy: () => {
      destroyed = true
      stopCount?.()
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
