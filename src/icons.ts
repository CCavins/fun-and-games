const paths = {
  games: '<rect x="3" y="3" width="7" height="7" rx="2"/><rect x="14" y="3" width="7" height="7" rx="2"/><rect x="3" y="14" width="7" height="7" rx="2"/><rect x="14" y="14" width="7" height="7" rx="2"/>',
  search: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="m15.5 15.5 5 5"/>',
  trophy: '<path d="M6 3h12v6a6 6 0 0 1-12 0zM6 5H2v2a5 5 0 0 0 5 5m11-7h4v2a5 5 0 0 1-5 5M12 15v4m-5 2h10l-2-2H9z"/>',
  sound: '<path d="M3 9h4l5-5v16l-5-5H3zM16 8a6 6 0 0 1 0 8m3-11a10 10 0 0 1 0 14"/>',
  muted: '<path d="M3 9h4l5-5v16l-5-5H3zM16 10l5 5m0-5-5 5"/>',
  play: '<path fill="currentColor" stroke="none" d="M5 4.8c0-2.1 1.6-3 3.4-2L21 10.2q2 1.8 0 3.6L8.4 21.2c-1.8 1-3.4.1-3.4-2Z"/>',
  pause: '<path d="M8 5v14M16 5v14" stroke-width="4"/>',
  heart: '<path fill="currentColor" d="M12 21 3 12C-2 4 8 0 12 7c4-7 14-3 9 5z"/>',
  back: '<path d="m10 5-7 7 7 7M3 12h18"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5m0-9v.3"/>',
  shuffle: '<path d="M3 6h2q3 0 7 6t7 6h2m-3-3 3 3-3 3M3 18h2q2 0 4-3m6-6q2-3 4-3h2m-3-3 3 3-3 3"/>',
  moon: '<path d="M15 4.5A8 8 0 1 0 19 18 7 7 0 1 1 15 4.5Z"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  castle: '<path d="M4 21V5h3v3h3V5h4v3h3V5h3v16h-6v-5a2 2 0 0 0-4 0v5Z"/>',
  supply: '<path fill="currentColor" d="M12 2.5 21 7v10l-9 4.5L3 17V7Z"/><path stroke="#7a4d00" d="m4 7.5 8 4 8-4M12 11.5V21"/>',
  left: '<path d="m15 5-7 7 7 7"/>',
  right: '<path d="m9 5 7 7-7 7"/>',
  flame: '<path d="M12 2c1 4 6 6 6 12a6 6 0 0 1-12 0c0-3 2-4 2-7 2 1 3 2 3 4 1-2 2-5 1-9Z"/>',
  check: '<path d="m4 13 5 5L20 6"/>',
  lock: '<rect x="5" y="11" width="14" height="10" rx="2.5"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
  device: '<rect x="5" y="2" width="14" height="20" rx="3"/><path d="m9 12 2 2 4-4"/>',
}

export function icon(name: keyof typeof paths): string {
  return `<svg class="glyph" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${paths[name]}</svg>`
}
