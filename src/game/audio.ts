let ctx: AudioContext | null = null
let master: AudioNode | null = null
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
  if (!ctx) {
    ctx = new Ctor()
    // Layered sounds can stack up in busy moments; the limiter stops clipping.
    const limiter = ctx.createDynamicsCompressor()
    limiter.threshold.value = -14
    limiter.connect(ctx.destination)
    master = limiter
  }
  if (ctx.state === 'suspended') void ctx.resume()
  return ctx
}

/** The shared output, for music. */
export function output(): { ac: AudioContext; master: AudioNode } | null {
  const ac = audio()
  return ac && master ? { ac, master } : null
}

interface Tone {
  freq: number
  dur: number
  type?: OscillatorType
  gain?: number
  delay?: number
  /** Slide to this frequency by the end of the note. */
  to?: number
}

function tone({ freq, dur, type = 'sine', gain = 0.05, delay = 0, to }: Tone): void {
  const ac = audio()
  if (!ac || !master) return
  const at = ac.currentTime + delay
  const osc = ac.createOscillator()
  const amp = ac.createGain()
  osc.type = type
  osc.frequency.setValueAtTime(freq, at)
  if (to) osc.frequency.exponentialRampToValueAtTime(to, at + dur)
  amp.gain.setValueAtTime(0.0001, at)
  amp.gain.exponentialRampToValueAtTime(gain, at + 0.008)
  amp.gain.exponentialRampToValueAtTime(0.0001, at + dur)
  osc.connect(amp)
  amp.connect(master)
  osc.start(at)
  osc.stop(at + dur + 0.02)
}

function noise(dur: number, gain: number, cutoff: number): void {
  const ac = audio()
  if (!ac || !master) return
  const buffer = ac.createBuffer(1, Math.ceil(ac.sampleRate * dur), ac.sampleRate)
  const data = buffer.getChannelData(0)
  for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length)
  const source = ac.createBufferSource()
  source.buffer = buffer
  const filter = ac.createBiquadFilter()
  filter.type = 'lowpass'
  filter.frequency.value = cutoff
  const amp = ac.createGain()
  amp.gain.value = gain
  source.connect(filter)
  filter.connect(amp)
  amp.connect(master)
  source.start()
}

const SOUNDS = {
  place: () => tone({ freq: 420, dur: 0.08, type: 'triangle', gain: 0.04 }),
  upgrade: () => { tone({ freq: 520, dur: 0.1, type: 'triangle' }); tone({ freq: 780, dur: 0.14, type: 'triangle', delay: 0.07 }) },
  shot: () => tone({ freq: 280, dur: 0.04, type: 'square', gain: 0.015 }),
  kill: () => tone({ freq: 200, to: 90, dur: 0.09, type: 'sawtooth', gain: 0.02 }),
  leak: () => tone({ freq: 130, to: 70, dur: 0.2, type: 'sawtooth' }),
  wave: () => tone({ freq: 520, dur: 0.14, gain: 0.04 }),
  deny: () => tone({ freq: 170, to: 110, dur: 0.12, type: 'square', gain: 0.03 }),
  hop: () => tone({ freq: 330, to: 560, dur: 0.14, gain: 0.08 }),
  land: () => tone({ freq: 587, dur: 0.22, gain: 0.08 }),
  perfect: () => { tone({ freq: 784, dur: 0.28, gain: 0.06 }); tone({ freq: 1175, dur: 0.2, gain: 0.04, delay: 0.04 }) },
  slide: () => tone({ freq: 330, dur: 0.08, type: 'triangle', gain: 0.04 }),
  merge: () => { tone({ freq: 523, dur: 0.12 }); tone({ freq: 784, dur: 0.16, gain: 0.04, delay: 0.03 }) },
  bounce: () => tone({ freq: 460, dur: 0.05, type: 'triangle', gain: 0.03 }),
  brick: () => tone({ freq: 640, dur: 0.07, type: 'square', gain: 0.025 }),
  drop: () => { tone({ freq: 240, to: 150, dur: 0.1, type: 'triangle' }); noise(0.06, 0.03, 700) },
  flip: () => tone({ freq: 510, dur: 0.06, gain: 0.035 }),
  eat: () => tone({ freq: 620, to: 880, dur: 0.1, gain: 0.045 }),
  coin: () => { tone({ freq: 988, dur: 0.07, type: 'square', gain: 0.02 }); tone({ freq: 1319, dur: 0.18, type: 'square', gain: 0.02, delay: 0.06 }) },
  power: () => [523, 659, 784, 1047].forEach((freq, i) => tone({ freq, dur: 0.14, type: 'triangle', delay: i * 0.05 })),
  boom: () => { noise(0.35, 0.16, 900); tone({ freq: 120, to: 42, dur: 0.35, gain: 0.12 }) },
  hurt: () => { noise(0.14, 0.07, 1400); tone({ freq: 220, to: 90, dur: 0.22, type: 'sawtooth', gain: 0.045 }) },
  count: () => tone({ freq: 440, dur: 0.12, type: 'triangle', gain: 0.045 }),
  fanfare: () => [523, 659, 784, 1047, 1319].forEach((freq, i) => tone({ freq, dur: 0.32, type: 'triangle', gain: 0.05, delay: i * 0.09 })),
} satisfies Record<string, () => void>

export type Sound = keyof typeof SOUNDS

export function sfx(kind: Sound): void {
  SOUNDS[kind]()
}

// A pentatonic ladder sounds good in any order, so a combo can climb it freely.
const LADDER = [0, 2, 4, 7, 9]

/** A note that rises with each step of a combo, up to two octaves. */
export function comboNote(step: number): void {
  const at = Math.max(0, Math.min(10, Math.floor(step)))
  const semis = LADDER[at % 5] + 12 * Math.floor(at / 5)
  const freq = 392 * Math.pow(2, semis / 12)
  tone({ freq, dur: 0.18, type: 'triangle', gain: 0.06 })
  tone({ freq: freq * 2, dur: 0.12, gain: 0.02 })
}

const SCALE = [261.63, 293.66, 329.63, 392, 440, 523.25]

/** Each Echo Chime singer has its own pitch and its own kind of voice, so tunes can be learned by ear. */
export function sing(singer: number, dur = 0.42): void {
  const freq = SCALE[singer] ?? SCALE[0]
  if (singer === 0) { // Frog: a deep croak.
    tone({ freq: freq * 0.94, to: freq, dur, type: 'square', gain: 0.028 })
    tone({ freq: freq / 2, dur: dur * 0.8, type: 'triangle', gain: 0.07 })
  } else if (singer === 1) { // Fox: warm and round.
    tone({ freq, dur, type: 'triangle', gain: 0.1 })
    tone({ freq: freq * 2, dur: dur * 0.6, gain: 0.02 })
  } else if (singer === 2) { // Bird: a whistle that swoops up.
    tone({ freq: freq * 1.8, to: freq * 2, dur: dur * 0.9, gain: 0.06 })
    tone({ freq, dur, gain: 0.05 })
  } else if (singer === 3) { // Pig: a little brassy.
    tone({ freq, dur, type: 'sawtooth', gain: 0.026 })
    tone({ freq, dur, gain: 0.05 })
  } else if (singer === 4) { // Duck: a short, buzzy quack.
    tone({ freq: freq * 1.08, to: freq, dur: dur * 0.7, type: 'square', gain: 0.026 })
    tone({ freq: freq * 3, dur: dur * 0.25, type: 'square', gain: 0.008 })
  } else { // Bat: a high glass bell.
    tone({ freq, dur: dur * 1.3, gain: 0.08 })
    tone({ freq: freq * 2.76, dur: dur * 0.6, gain: 0.018 })
  }
}

/** The backing band behind the singers. */
export function drum(part: 'kick' | 'hat' | 'bass', step = 0): void {
  if (part === 'kick') tone({ freq: 125, to: 46, dur: 0.13, gain: 0.09 })
  else if (part === 'hat') tone({ freq: 6200, dur: 0.03, type: 'square', gain: 0.004 })
  else tone({ freq: [65.41, 98, 110, 98][step % 4], dur: 0.24, type: 'triangle', gain: 0.075 })
}

export function buzz(pattern: number | number[]): void {
  if (!muted) navigator.vibrate?.(pattern)
}
