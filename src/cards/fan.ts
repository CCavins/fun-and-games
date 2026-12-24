/**
 * Spread every column as far down as the felt allows. Face-down cards close up
 * first, then face-up ones, and never past what still shows the rank.
 */
export function fanPiles(board: HTMLElement, table: string, tightest = 0.22): void {
  const top = board.querySelector<HTMLElement>(table)
  const sample = top?.querySelector<HTMLElement>('.card')
  if (!top || !sample) return
  const cardH = sample.offsetHeight
  const room = Math.max(cardH * 2, board.clientHeight - top.offsetTop - 8)
  for (const pile of top.querySelectorAll<HTMLElement>('[data-pile]')) {
    const cards = [...pile.querySelectorAll<HTMLElement>('.card')]
    const backs = cards.filter(card => card.classList.contains('back')).length
    const ups = Math.max(0, cards.length - backs - 1)
    let back = cardH * 0.13
    let up = cardH * 0.34
    const fits = () => cardH + backs * back + ups * up <= room
    if (!fits()) back = cardH * 0.07
    if (!fits() && ups) up = Math.max(cardH * tightest, (room - cardH - backs * back) / ups)
    let at = 0
    cards.forEach((card, index) => {
      card.style.top = `${at}px`
      if (index < cards.length - 1) at += card.classList.contains('back') ? back : up
    })
    pile.style.height = `${cardH + at}px`
  }
}
