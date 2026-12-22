import { sfx } from './game/audio.ts'

/** Count 3, 2, 1 in the given element, then call done. Returns a way to cancel. */
export function countDown(counter: HTMLElement, reduce: boolean, done: () => void): () => void {
  let timer = 0
  let left = 3
  const stop = () => {
    window.clearTimeout(timer)
    counter.hidden = true
  }
  const beat = () => {
    if (!left) {
      stop()
      done()
      return
    }
    counter.hidden = false
    counter.textContent = String(left)
    if (!reduce) counter.animate([{ scale: 1.5, opacity: 0 }, { scale: 1, opacity: 1, offset: 0.3 }, { scale: 0.9, opacity: 0.7 }], 520)
    sfx('count')
    left--
    timer = window.setTimeout(beat, 520)
  }
  beat()
  return stop
}
