export function currentRoute(): string {
  const hash = location.hash.replace(/^#/, '') || '/'
  return hash.startsWith('/') ? hash : `/${hash}`
}

export function go(path: string): void {
  location.hash = path.startsWith('#') ? path : `#${path}`
}
