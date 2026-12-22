let ctx: AudioContext | null = null
let muted = false

export function setMuted(value: boolean): void {
  muted = value
}

export function isMuted(): boolean {
  return muted
}

function audio(): AudioContext | null {
  if (muted) return null
  const Ctor = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
  if (!Ctor) return null
  if (!ctx) ctx = new Ctor()
  if (ctx.state === 'suspended') void ctx.resume()
  return ctx
}

function tone(freq: number, dur: number, type: OscillatorType, gain: number): void {
  const ac = audio()
  if (!ac) return
  const osc = ac.createOscillator()
  const amp = ac.createGain()
  osc.type = type
  osc.frequency.value = freq
  amp.gain.value = gain
  amp.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + dur)
  osc.connect(amp)
  amp.connect(ac.destination)
  osc.start()
  osc.stop(ac.currentTime + dur)
}

export function sfx(kind: 'place' | 'upgrade' | 'shot' | 'kill' | 'leak' | 'wave' | 'deny' | 'hop' | 'land' | 'perfect' | 'slide' | 'merge' | 'bounce' | 'brick' | 'drop' | 'flip' | 'eat'): void {
  if (kind === 'place') tone(420, 0.08, 'triangle', 0.04)
  else if (kind === 'upgrade') tone(620, 0.1, 'triangle', 0.045)
  else if (kind === 'shot') tone(280, 0.04, 'square', 0.015)
  else if (kind === 'kill') tone(180, 0.07, 'sawtooth', 0.02)
  else if (kind === 'leak') tone(110, 0.16, 'sawtooth', 0.05)
  else if (kind === 'wave') tone(520, 0.14, 'sine', 0.04)
  else if (kind === 'hop') tone(392, 0.14, 'sine', 0.09)
  else if (kind === 'land') tone(587, 0.22, 'sine', 0.08)
  else if (kind === 'perfect') {
    tone(784, 0.28, 'sine', 0.06)
    tone(1175, 0.18, 'sine', 0.04)
  }
  else if (kind === 'slide') tone(330, 0.08, 'triangle', 0.04)
  else if (kind === 'merge') {
    tone(523, 0.12, 'sine', 0.05)
    tone(784, 0.16, 'sine', 0.04)
  }
  else if (kind === 'bounce') tone(460, 0.05, 'triangle', 0.03)
  else if (kind === 'brick') tone(640, 0.07, 'square', 0.025)
  else if (kind === 'drop') tone(240, 0.08, 'triangle', 0.04)
  else if (kind === 'flip') tone(510, 0.06, 'sine', 0.035)
  else if (kind === 'eat') tone(700, 0.09, 'sine', 0.045)
  else tone(140, 0.08, 'square', 0.03)
}
