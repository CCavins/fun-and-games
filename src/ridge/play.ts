import { Fx } from '../fx.ts'
import { buzz, comboNote, sfx } from '../game/audio.ts'
import { mountShell } from '../shell.ts'
import { isDaily } from '../slot.ts'
import { loadAtlas, loadImage } from '../sprites.ts'
import { drawTruck, useArt } from './art.ts'
import frames from './atlas.json'
import atlasUrl from './atlas.webp'
import { MAX_PART, PARTS, PART_COSTS, STOCK, TRUCKS, activeGoals, buyPart, buyTruck, claimGoals, truckOf, type PartId, type TruckId } from './garage.ts'
import { LANDS, landOf, meters, road, startRun, stats, step, type Event } from './game.ts'
import junglefarUrl from './junglefar.webp'
import junglenearUrl from './junglenear.webp'
import mesasUrl from './mesas.webp'
import obstacleFrames from './obstacles.json'
import obstaclesUrl from './obstacles.webp'
import { drawWorld, useScenery, type View } from './render.ts'
import scrubUrl from './scrub.webp'
import snowfarUrl from './snowfar.webp'
import snownearUrl from './snownear.webp'
import { loadGarage, loadRidge, saveGarage, saveRidge } from './storage.ts'
import truckFrames from './trucks.json'
import trucksUrl from './trucks.webp'
import './play.css'

export async function mountRidge(root: HTMLElement) {
  const [atlas, trucks, obstacles, ...images] = await Promise.all([
    loadAtlas(atlasUrl, frames), loadAtlas(trucksUrl, truckFrames), loadAtlas(obstaclesUrl, obstacleFrames),
    ...[mesasUrl, scrubUrl, snowfarUrl, snownearUrl, junglefarUrl, junglenearUrl].map(loadImage),
  ])
  useArt(atlas, trucks, obstacles)
  useScenery([0, 2, 4].map(i => ({ far: images[i]!, near: images[i + 1]! })))
  const loaded = loadRidge()
  const garage = loadGarage()
  /** A daily drive is the same for everyone, so it always uses the first truck. */
  const rig = () => isDaily() ? STOCK : garage.rig
  let run = loaded.saved ?? startRun(undefined, rig())
  let record = loaded.best
  let previousBest = record
  let savedAt = 0
  let ending = 0
  let jump = false
  let lift = 0
  /** How far the body sinks onto its springs after a landing. */
  let squash = 0
  let wreckedAt = 0
  let overAt = 0
  let land = landOf(run.x)
  let beaten: string[] = []
  /** A held button carries over: gas becomes a frontflip on take-off, and a flip becomes gas on landing. */
  const held = new Map<string, number>()
  const shell = mountShell(root, {
    id: 'ridge', name: 'Rumble Ridge',
    // A new drive starts at once, so trying again costs no waiting.
    countdown: () => run.x > 0,
    body: `
      <div class="hud-row ridge-stats">
        <span class="hearts"></span>
        <strong data-score></strong>
        <span data-distance></span>
      </div>
      <div class="ridge-field">
        <canvas aria-label="Monster truck track. Tap to jump."></canvas>
        <div class="tank">Fuel <span class="gauge" role="meter" aria-label="Fuel remaining" aria-valuemin="0" aria-valuemax="100"><i></i></span></div>
        <span class="speed" data-speed></span>
        <span class="coins" data-coins aria-label="Coins this drive"></span>
        <span class="streak" data-streak hidden></span>
        <p class="tip" data-tip></p>
      </div>
      <div class="ridge-pad" role="group" aria-label="Truck controls">
        <button data-tilt="-1" aria-label="Brake. In the air, backflip."><span aria-hidden="true"></span><b></b></button>
        <button data-jump>Jump</button>
        <button data-tilt="1" aria-label="Gas. In the air, frontflip."><span aria-hidden="true"></span><b></b></button>
      </div>
      <dialog class="ridge-garage" data-garage aria-labelledby="ridge-garage-title">
        <div class="garage-head"><h2 id="ridge-garage-title">Garage</h2><span class="purse" data-purse></span></div>
        <div class="garage-trucks">
          ${TRUCKS.map(truck => `<button type="button" data-truck="${truck.id}"><canvas width="176" height="120" aria-hidden="true"></canvas><b>${truck.name}</b><em></em></button>`).join('')}
        </div>
        <ul class="garage-parts">
          ${PARTS.map(part => `<li><span><b>${part.name}</b><small>${part.what}</small></span><i data-pips="${part.id}"></i><button type="button" data-part="${part.id}"></button></li>`).join('')}
        </ul>
        <p class="garage-note" data-note></p>
        <button type="button" class="garage-done" data-garage-close>Done</button>
      </dialog>`,
    menu: isDaily() ? '' : '<button type="button" class="secondary" data-open-garage></button>',
    isOver: () => run.over,
    score: () => run.score,
    previousBest: () => previousBest,
    overTitle: () => run.lives ? 'Out of fuel!' : 'Wrecked!',
    summary: () => `${run.score.toLocaleString()} points · ${meters(run)} m · ${run.flips} flips · +${run.coins} coins · Best ${record.toLocaleString()}`,
    goal: () => isDaily() ? '' : [
      ...beaten.map(text => `Done: ${text}`),
      ...activeGoals(garage).map(goal => `Goal: ${goal.text} (+${goal.pay})`),
    ].join('\n'),
    save: persist,
    onPause() {
      window.clearTimeout(ending)
      held.clear()
      jump = false
      light()
      const button = shell.main.querySelector('[data-open-garage]')
      if (button) button.textContent = `Garage · ${garage.coins.toLocaleString()} coins`
    },
    restart() {
      // Coins from a drive abandoned part way still count.
      if (!run.over) bank()
      previousBest = record
      run = startRun(undefined, rig())
      wreckedAt = overAt = 0
      land = 0
      beaten = []
      lift = squash = 0
      held.clear()
      fx.clear()
      persist()
    },
    onKey(event) {
      const key = event.key.toLowerCase()
      if (key === 'arrowleft' || key === 'a') held.set(event.code, -1)
      else if (key === 'arrowright' || key === 'd') held.set(event.code, 1)
      else if (key === ' ' || key === 'arrowup' || key === 'w') {
        if (!event.repeat) jump = true
      } else return
      light()
      event.preventDefault()
    },
  })
  const fx = new Fx(shell.reduce)
  const canvas = shell.get<HTMLCanvasElement>('canvas')
  const ctx = canvas.getContext('2d')!
  const buttons = [...shell.main.querySelectorAll<HTMLButtonElement>('[data-tilt]')]
  const tank = shell.get('.gauge')
  const tip = shell.get('[data-tip]')
  const holding = (dir: number) => [...held.values()].includes(dir)
  let labelled: boolean | null = null
  function light() {
    for (const button of buttons) button.classList.toggle('held', holding(Number(button.dataset.tilt)))
    if (labelled === run.grounded) return
    labelled = run.grounded
    const names = run.grounded ? ['◀', 'Brake', '▶', 'Gas'] : ['↶', 'Backflip', '↷', 'Frontflip']
    buttons.forEach((button, i) => {
      button.children[0]!.textContent = names[i * 2]!
      button.children[1]!.textContent = names[i * 2 + 1]!
    })
    shell.get('.ridge-pad').classList.toggle('air', !run.grounded)
  }
  shell.listen('keyup', event => { held.delete(event.code); light() })
  for (const button of buttons) {
    button.onpointerdown = event => {
      if (!shell.playing()) return
      held.set(String(event.pointerId), Number(button.dataset.tilt))
      try { button.setPointerCapture(event.pointerId) } catch { /* A synthetic pointer cannot be captured. */ }
      light()
    }
    button.onlostpointercapture = button.onpointercancel = button.onpointerup = event => {
      held.delete(String(event.pointerId))
      light()
    }
    button.oncontextmenu = event => event.preventDefault()
  }
  const leap = () => { if (shell.playing()) jump = true }
  canvas.onpointerdown = leap
  shell.get('[data-jump]').onpointerdown = leap
  shell.get('[data-jump]').onclick = event => { if (!event.detail) leap() }

  const dialog = shell.get<HTMLDialogElement>('[data-garage]')
  function paintGarage() {
    const text = (element: HTMLElement, value: string) => { element.textContent = value }
    text(shell.get('[data-purse]'), `${garage.coins.toLocaleString()} coins`)
    for (const button of dialog.querySelectorAll<HTMLButtonElement>('[data-truck]')) {
      const truck = TRUCKS.find(item => item.id === button.dataset.truck)!
      const owned = garage.owned.includes(truck.id)
      const chosen = garage.rig.truck === truck.id
      button.classList.toggle('on', chosen)
      button.setAttribute('aria-pressed', String(chosen))
      button.disabled = !owned && garage.coins < truck.cost
      text(button.querySelector('em')!, chosen ? 'Driving' : owned ? 'Drive' : `● ${truck.cost}`)
      button.setAttribute('aria-label', `${truck.name}. ${truck.perk} ${chosen ? 'Driving' : owned ? 'Drive it' : `${truck.cost} coins`}`)
    }
    for (const part of PARTS) {
      const fitted = garage.rig[part.id]
      const button = dialog.querySelector<HTMLButtonElement>(`[data-part="${part.id}"]`)!
      text(shell.get(`[data-pips="${part.id}"]`), '●'.repeat(fitted) + '○'.repeat(MAX_PART - fitted))
      text(button, fitted >= MAX_PART ? 'Full' : String(PART_COSTS[fitted]))
      button.disabled = fitted >= MAX_PART || garage.coins < PART_COSTS[fitted]!
      button.setAttribute('aria-label', fitted >= MAX_PART ? `${part.name} is full` : `Upgrade ${part.name} for ${PART_COSTS[fitted]} coins`)
    }
    const truck = truckOf(garage.rig)
    text(shell.get('[data-note]'), `${truck.name}: ${truck.perk}${run.over || run.x < 40 ? '' : ' Fitted on your next drive.'}`)
  }
  function bought(worked: boolean) {
    sfx(worked ? 'upgrade' : 'deny')
    if (!worked) return
    saveGarage(garage)
    // A drive that has hardly begun can take the change straight away.
    if (!run.over && run.x < 40) {
      run = startRun(undefined, rig())
      draw()
    }
    paintGarage()
  }
  for (const button of dialog.querySelectorAll<HTMLButtonElement>('[data-truck]')) {
    const thumb = button.querySelector('canvas')!.getContext('2d')!
    thumb.setTransform(2, 0, 0, 2, 88, 84)
    drawTruck(thumb, 0, 0, 0, 0, false, 0, button.dataset.truck as TruckId)
    button.onclick = () => bought(buyTruck(garage, button.dataset.truck as TruckId))
  }
  for (const button of dialog.querySelectorAll<HTMLButtonElement>('[data-part]')) {
    button.onclick = () => bought(buyPart(garage, button.dataset.part as PartId))
  }
  const opener = shell.main.querySelector<HTMLButtonElement>('[data-open-garage]')
  if (opener) opener.onclick = () => {
    paintGarage()
    dialog.showModal()
  }
  shell.get('[data-garage-close]').onclick = () => {
    dialog.close()
    if (opener) opener.textContent = `Garage · ${garage.coins.toLocaleString()} coins`
  }

  function hud() {
    const text = (element: HTMLElement, value: string) => {
      if (element.textContent !== value) element.textContent = value
    }
    shell.hearts(run.lives, truckOf(run.rig).hearts)
    text(shell.get('[data-score]'), run.score.toLocaleString())
    text(shell.get('[data-distance]'), `${meters(run)} m`)
    text(shell.get('[data-speed]'), `${Math.round(run.speed * 0.36)} km/h`)
    text(shell.get('[data-coins]'), String(run.coins))
    const fuel = Math.ceil(run.fuel)
    if (tank.ariaValueNow !== String(fuel)) {
      tank.ariaValueNow = String(fuel)
      tank.querySelector('i')!.style.scale = `${fuel / 100} 1`
      tank.classList.toggle('low', fuel < 25)
    }
    const streak = shell.get('[data-streak]')
    streak.hidden = run.streak < 2
    text(streak, `Flip streak x${Math.min(5, run.streak)}`)
    const boulder = run.props.some(prop => prop.kind === 'rock' && prop.x > run.x && prop.x - run.x < 320)
    const message = run.over ? (run.lives ? 'Out of fuel!' : 'Wrecked!')
      : run.safe ? 'Ouch! −1 heart' : boulder ? 'Boulder! Tap Jump' : run.fuel < 20 ? 'Low fuel! Flip off ramps to refill'
      : run.boost ? 'Nitro!'
      : run.flips ? (run.flips < 4 && run.grounded ? 'More speed, more air, more flips' : '')
      : run.grounded ? 'Hold Gas off a ramp to flip' : 'Let go to land on your wheels'
    light()
    if (tip.textContent !== message) {
      text(tip, message)
      shell.say(message)
    }
    tip.hidden = !message
  }

  function bank() {
    if (isDaily() || !run.coins) return
    garage.coins += run.coins
    saveGarage(garage)
  }

  function persist() {
    record = saveRidge(run)
    hud()
  }

  function goals() {
    if (isDaily()) return
    const done = claimGoals(garage, stats(run))
    if (!done.length) return
    saveGarage(garage)
    for (const [i, goal] of done.entries()) {
      beaten.push(goal.text)
      fx.float(run.x + 60, -run.y - 90 - i * 22, `Goal! +${goal.pay} coins`, '#8dffb0', 17)
      shell.say(`Goal beaten: ${goal.text}`)
    }
    sfx('fanfare')
  }

  function react(event: Event) {
    if (event.type === 'jump' || event.type === 'launch') {
      sfx(event.type === 'jump' ? 'hop' : 'power')
    } else if (event.type === 'pickup') {
      const { x, kind, height } = event.prop
      const y = -road(x) - height
      const smash = kind === 'car' || kind === 'crate' || kind === 'barrel'
      sfx(kind === 'barrel' ? 'boom' : smash ? 'brick' : kind === 'fuel' ? 'power' : 'coin')
      if (smash) {
        fx.shake(kind === 'barrel' ? 0.55 : 0.32)
        buzz(18)
      }
      fx.burst(x, y - 10, kind === 'barrel' ? ['#ff592a', '#ffd23f', '#fff'] : smash ? ['#ffab50', '#ad4736', '#453052'] : ['#ffe779', '#fff'], { count: kind === 'barrel' ? 34 : smash ? 20 : 6, speed: kind === 'barrel' ? 240 : undefined })
      if (kind !== 'star') fx.float(Math.max(x + 24, run.x + 50), y - 63, kind === 'fuel' ? '+Fuel' : kind === 'barrel' ? 'Boom! Nitro' : `Smash! +${event.points}`, '#ffed98')
    } else if (event.type === 'splash') {
      sfx('leak')
      fx.burst(event.prop.x, -road(event.prop.x) - 6, ['#5c3b22', '#8a5a32'], { count: 18, speed: 130 })
    } else if (event.type === 'cleared') {
      sfx('perfect')
      fx.float(run.x + 50, -run.y - 55, 'Cleared! +50', '#8dffb0', 16)
    } else if (event.type === 'spin') {
      comboNote(event.count)
      fx.float(run.x, -run.y - 58, event.count > 1 ? `${event.count} flips!` : '1 flip', '#ffe779', 17)
    } else if (event.type === 'land') {
      squash = 1
      sfx(event.flips ? 'perfect' : 'land')
      fx.burst(run.x, -run.y + 10, '#ffb861', { count: event.flips ? 22 : 10, speed: event.flips ? 150 : 86, life: 0.3 })
      if (event.flips) {
        buzz(25)
        fx.shake(0.25)
        fx.ring(run.x, -run.y, '#ffe779', 60)
      }
      const name = ['Smooth!', 'Flip!', 'Double flip!', 'Triple flip!'][event.flips] ?? `${event.flips} flips!`
      const streak = event.flips && event.streak > 1 ? ` x${Math.min(5, event.streak)}` : ''
      if (event.points) fx.float(run.x + (event.flips ? 70 : 18), -run.y - 62, `${name} +${event.points.toLocaleString()}${streak}`, event.flips ? '#ffe779' : '#fff', event.flips ? 20 : 15)
    } else if (event.type === 'crash') {
      buzz(80)
      sfx('boom')
      fx.shake(0.8)
      fx.burst(run.x, -run.y, ['#ff592a', '#ffd579', '#fff'], { count: 30, speed: 220 })
    } else {
      sfx('leak')
      if (!run.lives) wreckedAt = performance.now()
      overAt = performance.now()
      bank()
      persist()
      ending = window.setTimeout(shell.showMenu, run.lives ? 850 : 1400)
    }
  }

  let view: View = { width: 420, height: 400, camera: 0, base: 300 }
  function draw() {
    const scale = canvas.width / view.width
    const now = performance.now()
    // The game has stopped, but the wreck and its sparks keep moving.
    if (run.over && overAt) {
      fx.step(Math.min(0.032, (now - overAt) / 1000))
      overAt = now
    }
    ctx.setTransform(scale, 0, 0, scale, 0, 0)
    view.camera = run.x - view.width * 0.28
    // Follow a high flight upwards so the truck never leaves the top of the picture.
    view.base = view.height * 0.76 + lift
    fx.begin(ctx)
    drawWorld(ctx, run, view, {
      reduce: shell.reduce, names: LANDS,
      squash: shell.reduce || !squash ? 0 : Math.sin((1 - squash) * 13) * squash * 1.3,
      wreck: wreckedAt ? (now - wreckedAt) / 1000 : 0,
    })
    fx.end(ctx)
  }
  function resize() {
    const box = canvas.getBoundingClientRect()
    if (!box.width || !box.height) return
    const ratio = Math.min(2, window.devicePixelRatio || 1)
    canvas.width = box.width * ratio
    canvas.height = box.height * ratio
    const scale = Math.min(canvas.width / 420, canvas.height / 370)
    const height = canvas.height / scale
    view = { width: canvas.width / scale, height, base: height * 0.76, camera: 0 }
    draw()
  }
  const observer = new ResizeObserver(resize)
  observer.observe(canvas)
  shell.onDestroy(() => {
    observer.disconnect()
    window.clearTimeout(ending)
    if (dialog.open) dialog.close()
  })
  shell.loop((dt, now) => {
    const move = fx.step(dt)
    squash = Math.max(0, squash - dt * 2.2)
    const wanted = Math.max(0, run.y - road(run.x) - view.height * 0.76 + 130)
    lift = shell.reduce ? wanted : lift + (wanted - lift) * Math.min(1, dt * 7)
    if (!move) return
    const lean = Number(holding(1)) - Number(holding(-1))
    step(run, { jump, lean }, move).forEach(react)
    jump = false
    goals()
    if (landOf(run.x) !== land) {
      land = landOf(run.x)
      sfx('wave')
      fx.float(run.x + 80, -run.y - 110, LANDS[land]!, '#fff', 24)
      shell.say(LANDS[land]!)
    }
    hud()
    if (!run.over && now - savedAt > 800) {
      savedAt = now
      saveRidge(run)
    }
  }, draw)
  resize()
  hud()
  shell.start()
  return shell
}
