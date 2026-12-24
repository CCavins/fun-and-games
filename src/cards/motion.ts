/** Card movement shared by the card tables. A table repaints freely and the cards glide to their new places. */

interface Place { left: number; top: number; back: boolean }

export interface GlideOptions {
  reduce: boolean
  /** Where cards that were not on the table before fly in from, usually the deck. */
  from?: string
  /** Milliseconds between new cards, for a deal. `data-order` on a card sets its turn. */
  stagger?: number
}

const places = (board: HTMLElement) => new Map(
  [...board.querySelectorAll<HTMLElement>('[data-card]')].map(card => {
    const box = card.getBoundingClientRect()
    return [card.dataset.card!, { left: box.left, top: box.top, back: card.classList.contains('back') } satisfies Place]
  }),
)

export function glide(board: HTMLElement, paint: () => void, { reduce, from, stagger = 0 }: GlideOptions): void {
  if (reduce || !board.animate) return paint()
  const before = places(board)
  const source = from ? board.querySelector(from)?.getBoundingClientRect() : undefined
  paint()
  const origin = source ?? (from ? board.querySelector(from)?.getBoundingClientRect() : undefined)
  let arrivals = 0
  const cards = [...board.querySelectorAll<HTMLElement>('[data-card]')]
  cards.sort((a, b) => Number(a.dataset.order ?? 0) - Number(b.dataset.order ?? 0))
  for (const card of cards) {
    const old = before.get(card.dataset.card!)
    const box = card.getBoundingClientRect()
    const start = old ?? (origin ? { left: origin.left, top: origin.top } : null)
    if (!start) continue
    const dx = start.left - box.left
    const dy = start.top - box.top
    const delay = old ? 0 : arrivals++ * stagger
    if (Math.abs(dx) > 1 || Math.abs(dy) > 1) {
      card.animate(
        [{ transform: `translate(${dx}px, ${dy}px)`, zIndex: 20 }, { transform: 'none', zIndex: 20 }],
        { duration: 220, delay, easing: 'cubic-bezier(.2,.7,.3,1)', fill: 'backwards', composite: 'add' },
      )
    }
    if (old?.back && !card.classList.contains('back')) card.animate([{ scale: '0 1' }, { scale: '1 1' }], { duration: 200, easing: 'ease-out' })
  }
}

/** A burst of cards bouncing down the screen after a win. */
export function shower(host: HTMLElement, cards: string[], reduce: boolean): void {
  if (reduce || !cards.length || !host.animate) return
  const layer = document.createElement('div')
  layer.className = 'card-shower'
  layer.innerHTML = Array.from({ length: 28 }, (_, i) => cards[i % cards.length]).join('')
  host.append(layer)
  const { innerWidth: wide, innerHeight: tall } = window
  ;[...layer.children].forEach((card, i) => {
    const x = Math.random() * (wide - 60)
    const drift = (Math.random() - 0.5) * 240
    const spin = (Math.random() - 0.5) * 540
    const at = (dx: number, y: number, turn: number, offset: number) => ({ transform: `translate(${x + dx}px, ${y}px) rotate(${turn}deg)`, offset })
    card.animate(
      [at(0, -140, 0, 0), at(drift * 0.5, tall - 90, spin * 0.5, 0.55), at(drift * 0.75, tall * 0.6, spin * 0.75, 0.75), at(drift, tall + 120, spin, 1)],
      { duration: 1500 + Math.random() * 700, delay: i * 45, easing: 'ease-in', fill: 'both' },
    )
  })
  window.setTimeout(() => layer.remove(), 3600)
}
