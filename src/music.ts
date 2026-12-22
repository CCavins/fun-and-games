import { isMuted, output } from './game/audio.ts'

/** Every loop is 14 bars at 120 beats a minute. The file repeats a little past both ends, so any 28 seconds of it joins up. */
const LENGTH = 28
const START = 0.15
const VOLUME = 0.3
const KEY = 'fag.music'

const loops = new Map<string, Promise<AudioBuffer>>()
/** Where each loop left off, so a pause doesn't start it over. */
const places = new Map<string, number>()
let wanted: string | null = null
let current: { url: string; source: AudioBufferSourceNode; gain: GainNode; began: number } | null = null

export function musicOn(): boolean {
  return localStorage.getItem(KEY) !== '0'
}

export function setMusic(on: boolean): void {
  localStorage.setItem(KEY, on ? '1' : '0')
}

/** Play this loop, or nothing. Music stays quiet while sound or music is switched off. */
export function playMusic(url: string | null): void {
  wanted = url && musicOn() && !isMuted() ? url : null
  if (current?.url === wanted) return
  if (current) {
    const { source, gain, url: old, began } = current
    const now = source.context.currentTime
    places.set(old, (now - began) % LENGTH)
    gain.gain.setTargetAtTime(0, now, 0.08)
    source.stop(now + 0.5)
    current = null
  }
  if (wanted) void begin(wanted)
}

async function begin(url: string): Promise<void> {
  const out = output()
  if (!out) return
  const { ac, master } = out
  try {
    if (!loops.has(url)) loops.set(url, fetch(url).then(response => response.arrayBuffer()).then(data => ac.decodeAudioData(data)))
    const buffer = await loops.get(url)!
    if (wanted !== url || current) return
    const source = ac.createBufferSource()
    const gain = ac.createGain()
    source.buffer = buffer
    source.loop = true
    source.loopStart = START
    source.loopEnd = START + LENGTH
    const place = places.get(url) ?? 0
    gain.gain.value = 0
    gain.gain.setTargetAtTime(VOLUME, ac.currentTime, 0.25)
    source.connect(gain).connect(master)
    source.start(0, START + place)
    current = { url, source, gain, began: ac.currentTime - place }
  } catch {
    // The game plays on without music, and the next run tries again.
    loops.delete(url)
  }
}
