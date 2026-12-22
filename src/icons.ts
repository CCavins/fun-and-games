const paths = {
  games: '<rect x="3" y="3" width="7" height="7" rx="2"/><rect x="14" y="3" width="7" height="7" rx="2"/><rect x="3" y="14" width="7" height="7" rx="2"/><rect x="14" y="14" width="7" height="7" rx="2"/>',
  trophy: '<path d="M6 3h12v6a6 6 0 0 1-12 0zM6 5H2v2a5 5 0 0 0 5 5m11-7h4v2a5 5 0 0 1-5 5M12 15v4m-5 2h10l-2-2H9z"/>',
  sound: '<path d="M3 9h4l5-5v16l-5-5H3zM16 8a6 6 0 0 1 0 8m3-11a10 10 0 0 1 0 14"/>',
  muted: '<path d="M3 9h4l5-5v16l-5-5H3zM16 10l5 5m0-5-5 5"/>',
  play: '<path fill="currentColor" stroke="none" d="M5 4.8c0-2.1 1.6-3 3.4-2L21 10.2q2 1.8 0 3.6L8.4 21.2c-1.8 1-3.4.1-3.4-2Z"/>',
  pause: '<path d="M8 5v14M16 5v14" stroke-width="4"/>',
  heart: '<path fill="currentColor" d="M12 21 3 12C-2 4 8 0 12 7c4-7 14-3 9 5z"/>',
  back: '<path d="m10 5-7 7 7 7M3 12h18"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5m0-9v.3"/>',
  shuffle: '<path d="M3 6h2q3 0 7 6t7 6h2m-3-3 3 3-3 3M3 18h2q2 0 4-3m6-6q2-3 4-3h2m-3-3 3 3-3 3"/>',
  cloud: '<path d="M6 19a5 5 0 1 1 0-10 6 6 0 1 1 12 2 4 4 0 1 1 0 8Z"/>',
  shield: '<path d="M12 2 3.5 5v6c0 5 4 9 8.5 11 4.5-2 8.5-6 8.5-11V5zM12 7v9"/>',
  berry: '<circle cx="9" cy="14" r="5"/><circle cx="16" cy="13" r="5"/><path d="M12 8c1-3 4-4 6-3"/>',
  brick: '<rect x="3" y="5" width="8" height="6" rx="1.5"/><rect x="13" y="5" width="8" height="6" rx="1.5"/><rect x="8" y="13" width="8" height="6" rx="1.5"/>',
  moon: '<path d="M15 4.5A8 8 0 1 0 19 18 7 7 0 1 1 15 4.5Z"/>',
  lantern: '<path d="M9 4h6M12 4v2M8 8h8l1 9H7L8 8Z"/><path d="M9 17h6v3H9z"/>',
  snake: '<path d="M4 16c3-7 7-6 8-2 1 3 4 4 6 1"/><circle cx="18.5" cy="8" r="2.2"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  pond: '<circle cx="8" cy="14" r="3.2"/><circle cx="15.5" cy="12" r="4"/><circle cx="12" cy="17.5" r="2.6"/>',
  chime: '<path d="M8 4h8l-1 8H9L8 4Z"/><path d="M12 12v5"/><circle cx="12" cy="19" r="1.6"/>',
  basket: '<path d="M4 10h16l-2 9H6L4 10Z"/><path d="M8 10c0-4 8-4 8 0"/>',
  tiles: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/>',
  lane: '<path d="M8 3v18M16 3v18"/><path d="M12 8v3M12 14v3"/>',
}

export function icon(name: keyof typeof paths): string {
  return `<svg class="glyph" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${paths[name]}</svg>`
}
