/** Drag cards with a finger or mouse. A short movement is still an ordinary tap. */

export interface DragOptions {
  /** The cards that would move if this one is dragged, or null if it cannot be. */
  lift(card: HTMLElement): HTMLElement[] | null
  /** Put them down. `box` is where the leading card was let go. */
  drop(box: DOMRect): void
  /** The drag ended without reaching drop, so the table should be redrawn. */
  cancel(): void
}

const SLOP = 7

export function dragCards(board: HTMLElement, host: HTMLElement, options: DragOptions): () => void {
  let start: { x: number; y: number; id: number; card: HTMLElement } | null = null
  let ghost: HTMLElement | null = null
  let origin = { x: 0, y: 0 }
  let dragged = false
  let lifted: HTMLElement[] = []

  const clear = () => {
    ghost?.remove()
    ghost = null
    start = null
    window.removeEventListener('pointermove', move)
    window.removeEventListener('pointerup', up)
    window.removeEventListener('pointercancel', abort)
  }

  function begin(cards: HTMLElement[]): void {
    const lead = cards[0]!.getBoundingClientRect()
    origin = { x: lead.left, y: lead.top }
    ghost = document.createElement('div')
    ghost.className = 'card-ghost'
    for (const card of cards) {
      const box = card.getBoundingClientRect()
      const copy = card.cloneNode(true) as HTMLElement
      copy.removeAttribute('data-card')
      copy.classList.remove('picked', 'target', 'hinted')
      copy.style.cssText += `;left:${box.left - lead.left}px;top:${box.top - lead.top}px;width:${box.width}px;height:${box.height}px;--card-w:${box.width}px`
      ghost.append(copy)
      card.classList.add('lifted')
    }
    lifted = cards
    host.append(ghost)
  }

  function move(event: PointerEvent): void {
    if (!start || event.pointerId !== start.id) return
    const dx = event.clientX - start.x
    const dy = event.clientY - start.y
    if (!ghost) {
      if (Math.hypot(dx, dy) < SLOP) return
      const cards = options.lift(start.card)
      if (!cards?.length) return clear()
      begin(cards)
      dragged = true
    }
    ghost!.style.transform = `translate(${origin.x + dx}px, ${origin.y + dy}px)`
  }

  function up(event: PointerEvent): void {
    if (!start || event.pointerId !== start.id) return
    const lead = ghost?.firstElementChild?.getBoundingClientRect()
    // Leave the hidden originals where they were let go, so they glide on from there.
    if (lead) for (const card of lifted) card.style.transform = `translate(${event.clientX - start.x}px, ${event.clientY - start.y}px)`
    clear()
    if (lead) options.drop(lead)
  }

  function abort(): void {
    const moving = Boolean(ghost)
    clear()
    if (moving) options.cancel()
  }

  const down = (event: PointerEvent) => {
    dragged = false
    const card = (event.target as HTMLElement).closest<HTMLElement>('[data-card]')
    if (!card || start || event.button > 0) return
    start = { x: event.clientX, y: event.clientY, id: event.pointerId, card }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
    window.addEventListener('pointercancel', abort)
  }
  // The click that follows a drag must not also count as a tap.
  const click = (event: Event) => {
    if (!dragged) return
    dragged = false
    event.stopPropagation()
    event.preventDefault()
  }
  board.addEventListener('pointerdown', down)
  board.addEventListener('click', click, true)
  return () => {
    clear()
    board.removeEventListener('pointerdown', down)
    board.removeEventListener('click', click, true)
  }
}

/** The candidate that the dragged card covers most. */
export function overlapped(box: DOMRect, candidates: Iterable<HTMLElement>): HTMLElement[] {
  return [...candidates]
    .map(element => {
      const other = element.getBoundingClientRect()
      const wide = Math.min(box.right, other.right) - Math.max(box.left, other.left)
      const tall = Math.min(box.bottom, other.bottom) - Math.max(box.top, other.top)
      return { element, area: wide > 0 && tall > 0 ? wide * tall : 0 }
    })
    .filter(entry => entry.area > 0)
    .sort((a, b) => b.area - a.area)
    .map(entry => entry.element)
}
