/*
 * Screen audit. Run it in the browser console on the dev server, at each size
 * to check; it opens every game and returns what is cut off, covered, too small
 * or not filling its space.
 *
 *   window.__safe = [59, 34]   // optional: pretend there is a notch and home bar
 *   window.__only = ['merge']  // optional: just these games
 */
(async () => {
  if (window.__safe) {
    let tag = document.getElementById('audit-safe')
    if (!tag) { tag = document.createElement('style'); tag.id = 'audit-safe'; document.head.append(tag) }
    tag.textContent = `:root { --safe-t: ${window.__safe[0]}px !important; --safe-b: ${window.__safe[1]}px !important; }`
  } else document.getElementById('audit-safe')?.remove()
  if (!document.getElementById('audit-still')) {
    // The slide-in on a new screen would be measured as overflow.
    const still = document.createElement('style'); still.id = 'audit-still'; still.textContent = 'body.route-in #app { animation: none !important }'; document.head.append(still)
  }
  const GAMES = ['solitaire', 'peaks', 'golf', 'blackjack', 'spider', 'freecell', 'poker', 'sweep', 'gems', 'pantry', 'ridge', 'trail', 'nova', 'rampart', 'swarm', 'comet', 'words', 'hop', 'merge', 'bounce', 'stack', 'match', 'snake', 'pop', 'echo', 'catch', 'slide', 'jigsaw', 'dash', 'siege', 'pinball', 'fling', 'swing']
  const PAGES = ['/', '/scores', '/games/solitaire']
  const routes = window.__only ? window.__only.map(id => `/play/${id}`) : [...PAGES, ...GAMES.map(id => `/play/${id}`)]
  const wait = ms => new Promise(r => setTimeout(r, ms))
  const W = innerWidth, H = innerHeight
  const name = el => {
    const cls = typeof el.className === 'string' ? el.className.trim().split(/\s+/).slice(0, 2).join('.') : ''
    const label = el.getAttribute('aria-label') || el.dataset && Object.keys(el.dataset)[0] || (el.textContent || '').trim().slice(0, 14)
    return `${el.tagName.toLowerCase()}${cls ? '.' + cls : ''}[${label}]`
  }
  const visible = el => {
    if (el.closest('dialog:not([open]), [hidden], [aria-hidden="true"]')) return false
    const s = getComputedStyle(el)
    if (s.visibility === 'hidden' || s.display === 'none' || +s.opacity === 0) return false
    const r = el.getBoundingClientRect()
    return r.width > 0 && r.height > 0
  }
  const out = {}
  for (const route of routes) {
    location.hash = '#' + route
    await wait(route.startsWith('/play') ? 1100 : 500)
    document.querySelector('.countdown')?.setAttribute('hidden', '')
    const game = route.startsWith('/play')
    const issues = []
    const doc = document.scrollingElement
    if (doc.scrollWidth > W + 1) issues.push(`hscroll ${doc.scrollWidth - W}px`)
    if (game && doc.scrollHeight > H + 1) issues.push(`vscroll ${doc.scrollHeight - H}px`)
    const root = (game && document.querySelector('#app main')) || document.querySelector('#app')
    const controls = [...root.querySelectorAll('button, a[href], input, select, [role=button]')].filter(visible)
    const off = [], small = [], covered = []
    for (const el of controls) {
      const r = el.getBoundingClientRect()
      if (r.right > W + 1 || r.left < -1 || (game && (r.bottom > H + 1 || r.top < -1))) { off.push(name(el)); continue }
      if (r.bottom < 0 || r.top > H) continue
      if (Math.min(r.width, r.height) < 36 && !el.classList.contains('card')) small.push(`${name(el)} ${Math.round(r.width)}x${Math.round(r.height)}`)
      if (getComputedStyle(el).pointerEvents === 'none') continue
      const x = Math.min(W - 1, Math.max(0, r.left + r.width / 2)), y = Math.min(H - 1, Math.max(0, r.top + r.height / 2))
      const hit = document.elementFromPoint(x, y)
      if (hit && hit !== el && !el.contains(hit) && !(el.classList.contains('card') && hit.closest('.card'))) covered.push(`${name(el)} by ${name(hit)}`)
    }
    if (game) {
      const big = [...root.querySelectorAll('canvas, .sized, .jig-board, .field, .board, .felt, [data-board], .grid, .band, .sky')].filter(visible)
      for (const c of root.querySelectorAll('canvas')) {
        const r = c.getBoundingClientRect()
        if (!r.width || !c.height) continue
        const want = c.width / c.height, got = r.width / r.height
        if (Math.abs(want - got) / want > 0.03) issues.push(`distorted canvas ${got.toFixed(2)} vs ${want.toFixed(2)}`)
      }
      const largest = big.map(el => el.getBoundingClientRect()).sort((a, b) => b.width * b.height - a.width * a.height)[0]
      if (largest) {
        const fw = largest.width / W, fh = largest.height / H
        if (fw < 0.75 && fh < 0.6) issues.push(`underused ${Math.round(fw * 100)}% wide ${Math.round(fh * 100)}% tall`)
      }
      for (const el of big) {
        const r = el.getBoundingClientRect()
        if (r.bottom > H + 1 || r.right > W + 1 || r.left < -1 || r.top < -1) issues.push(`cut ${name(el)} ${Math.round(r.left)},${Math.round(r.top)}-${Math.round(r.right)},${Math.round(r.bottom)}`)
      }
      for (const area of root.querySelectorAll('.fit')) {
        const board = area.querySelector(':scope > canvas, :scope > .sized')
        if (!board) continue
        const a = area.getBoundingClientRect(), b = board.getBoundingClientRect()
        const fill = Math.max(b.width / a.width, b.height / a.height)
        if (fill < 0.97 || fill > 1.01) issues.push(`board fills ${Math.round(fill * 100)}% of its area (${Math.round(b.width)}x${Math.round(b.height)} in ${Math.round(a.width)}x${Math.round(a.height)})`)
      }
      const scrollers = [...root.querySelectorAll('*')].filter(el => el.scrollHeight > el.clientHeight + 2 && /auto|scroll/.test(getComputedStyle(el).overflowY))
      for (const el of scrollers) issues.push(`inner scroll ${name(el)} ${el.scrollHeight - el.clientHeight}px`)
    }
    if (off.length) issues.push('offscreen: ' + off.slice(0, 5).join(', '))
    if (small.length) issues.push('small: ' + small.slice(0, 6).join(', '))
    if (covered.length) issues.push('covered: ' + covered.slice(0, 4).join(', '))
    if (issues.length) out[route] = issues
  }
  location.hash = '#/'
  return JSON.stringify({ size: `${W}x${H}`, out }, null, 1)
})()
