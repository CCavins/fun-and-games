const KEY = 'fag.theme'

export type ThemePref = 'system' | 'light' | 'dark'

export function loadTheme(): ThemePref {
  const saved = localStorage.getItem(KEY)
  return saved === 'light' || saved === 'dark' || saved === 'system' ? saved : 'system'
}

export function resolvedTheme(pref = loadTheme()): 'light' | 'dark' {
  if (pref === 'light' || pref === 'dark') return pref
  return matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
}

export function applyTheme(): 'light' | 'dark' {
  const theme = resolvedTheme()
  document.documentElement.dataset.theme = theme
  document.documentElement.style.colorScheme = theme
  const meta = document.querySelector('meta[name="theme-color"]')
  if (meta) meta.setAttribute('content', theme === 'dark' ? '#12131c' : '#f7f7ff')
  return theme
}

export function cycleTheme(): ThemePref {
  const order: ThemePref[] = ['system', 'light', 'dark']
  const next = order[(order.indexOf(loadTheme()) + 1) % order.length]
  localStorage.setItem(KEY, next)
  applyTheme()
  return next
}

export function themeLabel(pref = loadTheme()): string {
  if (pref === 'light') return 'Light theme'
  if (pref === 'dark') return 'Dark theme'
  return 'System theme'
}

export function watchTheme(onChange: () => void): () => void {
  const media = matchMedia('(prefers-color-scheme: dark)')
  const sync = () => {
    if (loadTheme() === 'system') {
      applyTheme()
      onChange()
    }
  }
  media.addEventListener('change', sync)
  return () => media.removeEventListener('change', sync)
}
