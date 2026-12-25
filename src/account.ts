import { icon } from './icons.ts'
import type { AccountUser } from './cloud/cloud.ts'

type Cloud = typeof import('./cloud/cloud.ts')

/** Who is signed in according to the last visit, without loading Firebase. */
export function accountUser(): AccountUser | null {
  try {
    const user = JSON.parse(localStorage.getItem('fag.cloud.user') ?? 'null') as AccountUser | null
    return user?.email ? user : null
  } catch {
    return null
  }
}

const MESSAGES: Record<string, string> = {
  'auth/popup-blocked': 'Your browser blocked the Google window. Tap the button again, or allow pop-ups for this site.',
  'auth/network-request-failed': 'Google could not be reached. Check your connection and try again.',
  'auth/unauthorized-domain': 'Google sign-in is not switched on for this address yet.',
}
/** The player closed the Google window, which needs no explaining. */
const CLOSED = new Set(['auth/popup-closed-by-user', 'auth/cancelled-popup-request', 'auth/user-cancelled'])

/**
 * The sign-in sheet. It opens at once and loads Firebase behind it, so that the
 * button inside can open Google directly from the tap. iPhone blocks a window
 * that opens after any waiting.
 */
export function openAccount(): void {
  if (document.querySelector('[data-account-sheet]')) return
  const sheet = document.createElement('dialog')
  sheet.className = 'game-menu account-sheet'
  sheet.dataset.accountSheet = ''
  sheet.setAttribute('aria-labelledby', 'account-title')
  sheet.innerHTML = `<h2 id="account-title"></h2><p data-text></p>
    <p class="account-error" role="alert" hidden></p>
    <button class="launch-btn" data-go></button>
    <a href="#/scores" data-scores>${icon('trophy')}My scores</a>
    <button class="secondary" data-close></button>`
  const title = sheet.querySelector('h2')!
  const text = sheet.querySelector<HTMLElement>('[data-text]')!
  const error = sheet.querySelector<HTMLElement>('.account-error')!
  const action = sheet.querySelector<HTMLButtonElement>('[data-go]')!
  const close = sheet.querySelector<HTMLButtonElement>('[data-close]')!
  let cloud: Cloud | null = null
  let busy = false

  const draw = () => {
    const user = accountUser()
    title.textContent = user ? 'You’re signed in' : 'Your account'
    text.textContent = user
      ? `${user.email}. Scores and saved games are shared with every device you sign in on.`
      : 'Sign in with Google to share scores and saved games between your devices. It’s optional: every game works without it.'
    action.disabled = busy || !cloud
    action.innerHTML = !cloud ? 'Getting ready…' : busy ? 'One moment…' : user ? 'Log out' : `${icon('user')}Continue with Google`
    close.textContent = 'Close'
  }
  const fail = (message: string) => {
    error.textContent = message
    error.hidden = !message
  }
  const load = async () => {
    try {
      const module = await import('./cloud/cloud.ts')
      await module.initCloud()
      cloud = module
      fail('')
    } catch {
      fail('Sign-in could not load. Check your connection, then close this and try again.')
    }
    draw()
  }

  action.onclick = () => {
    if (!cloud || busy) return
    fail('')
    // Start before anything else happens, while the browser still counts this as a tap.
    const job = accountUser() ? cloud.signOutCloud() : cloud.signInCloud()
    busy = true
    draw()
    void job.catch((reason: { code?: string }) => {
      const code = reason?.code ?? ''
      if (!CLOSED.has(code)) fail(MESSAGES[code] ?? `Google sign-in did not finish${code ? ` (${code})` : ''}. Your progress is still saved on this device.`)
    }).finally(() => {
      busy = false
      draw()
    })
  }
  close.onclick = () => sheet.close()
  sheet.querySelector<HTMLAnchorElement>('[data-scores]')!.onclick = () => sheet.close()
  sheet.onclick = event => { if (event.target === sheet) sheet.close() }
  const leave = () => sheet.close()
  sheet.onclose = () => {
    window.removeEventListener('fag-account', draw)
    window.removeEventListener('hashchange', leave)
    sheet.remove()
  }
  window.addEventListener('fag-account', draw)
  window.addEventListener('hashchange', leave)
  document.body.append(sheet)
  draw()
  sheet.showModal()
  void load()
}
