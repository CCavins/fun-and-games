const stroke = '#3a2a48'

function svg(body: string): string {
  return `<svg viewBox="0 0 64 64" aria-hidden="true">${body}</svg>`
}

const art: Record<number, string> = {
  2: svg(`<path fill="#e23d4a" stroke="${stroke}" stroke-width="3" d="M22 40c0-8 6-14 10-14s10 6 10 14-5 14-10 14-10-6-10-14Z"/><path fill="#ff6b73" stroke="${stroke}" stroke-width="3" d="M34 40c0-8 6-14 10-14s8 6 8 14-4 14-9 14-9-6-9-14Z"/><path fill="none" stroke="#3f8f46" stroke-width="3" stroke-linecap="round" d="M32 27c2-8 8-12 14-12M42 27c-1-7 2-12 6-14"/><circle fill="#fff" cx="28" cy="38" r="2.2"/>`),
  4: svg(`<path fill="#ff5d6c" stroke="${stroke}" stroke-width="3" d="M32 54c-12 0-18-10-16-20 2-8 8-12 16-14 8 2 14 6 16 14 2 10-4 20-16 20Z"/><path fill="#3f8f46" stroke="${stroke}" stroke-width="3" d="M22 24c4-8 16-8 20 0-6 3-14 3-20 0Z"/><g fill="#ffe08a"><circle cx="26" cy="34" r="1.6"/><circle cx="36" cy="32" r="1.6"/><circle cx="32" cy="40" r="1.6"/><circle cx="24" cy="42" r="1.6"/><circle cx="40" cy="40" r="1.6"/></g>`),
  8: svg(`<circle fill="#5b6fe0" stroke="${stroke}" stroke-width="3" cx="24" cy="38" r="12"/><circle fill="#6d82f0" stroke="${stroke}" stroke-width="3" cx="38" cy="34" r="13"/><circle fill="#4a5dcc" stroke="${stroke}" stroke-width="3" cx="34" cy="46" r="10"/><path fill="#3f8f46" stroke="${stroke}" stroke-width="2.5" d="M36 18c4 2 6 6 4 10-5-1-8-4-8-8 2-1 3-2 4-2Z"/><circle fill="#fff" cx="34" cy="30" r="2"/>`),
  16: svg(`<path fill="#ffb15a" stroke="${stroke}" stroke-width="3" d="M32 54c-13 0-20-10-18-22 2-10 8-16 18-18 10 2 16 8 18 18 2 12-5 22-18 22Z"/><path fill="none" stroke="#f08a3a" stroke-width="3" d="M32 16c0 10-2 22 0 36"/><path fill="#3f8f46" stroke="${stroke}" stroke-width="2.5" d="M32 16c6-8 14-6 16-2-6 2-10 4-16 2Z"/><circle fill="#fff" cx="24" cy="32" r="2.2"/>`),
  32: svg(`<path fill="#ef4d45" stroke="${stroke}" stroke-width="3" d="M32 54c-12-1-20-10-18-22 1-8 7-14 14-16 2 6 4 8 8 8s6-2 8-8c7 2 13 8 14 16 2 12-6 21-18 22Z"/><path fill="#3f8f46" stroke="${stroke}" stroke-width="2.5" d="M34 16c1-6 6-8 10-6-2 4-5 6-10 6Z"/><path fill="none" stroke="#7a3b28" stroke-width="3" stroke-linecap="round" d="M32 18v-6"/><circle fill="#ffd0c8" cx="24" cy="32" r="3"/>`),
  64: svg(`<path fill="#c6e36a" stroke="${stroke}" stroke-width="3" d="M34 54c-10 1-18-8-16-20 1-8 6-16 12-20 8 4 16 10 18 20 2 12-4 20-14 20Z"/><path fill="#8fbf3f" stroke="${stroke}" stroke-width="2.5" d="M30 16c-2-6 2-10 8-8 0 5-3 8-8 8Z"/><circle fill="#f4ffd0" cx="28" cy="34" r="3"/>`),
  128: svg(`<circle fill="#ff9a2e" stroke="${stroke}" stroke-width="3" cx="32" cy="36" r="18"/><path fill="#3f8f46" stroke="${stroke}" stroke-width="2.5" d="M30 18c8-8 16-4 16 0-6 1-10 2-16 0Z"/><path fill="none" stroke="#f0c27a" stroke-width="3" stroke-linecap="round" d="M22 32c4-4 8-4 10 0"/><circle fill="#ffe7b0" cx="24" cy="34" r="2.4"/>`),
  256: svg(`<ellipse fill="#ffe15a" stroke="${stroke}" stroke-width="3" cx="32" cy="36" rx="16" ry="18"/><path fill="#3f8f46" stroke="${stroke}" stroke-width="2.5" d="M28 18c6-8 14-6 16-1-6 2-10 3-16 1Z"/><path fill="none" stroke="#f0c43a" stroke-width="2.5" d="M24 36h16M32 26v20"/><circle fill="#fff8c8" cx="26" cy="30" r="2.2"/>`),
  512: svg(`<ellipse fill="#7dce57" stroke="${stroke}" stroke-width="3" cx="32" cy="36" rx="20" ry="16"/><path fill="none" stroke="#3f8f46" stroke-width="2.5" d="M14 36c8 4 28 4 36 0M16 30c8-3 24-3 32 0M16 42c8 3 24 3 32 0"/><path fill="#3f8f46" stroke="${stroke}" stroke-width="2.5" d="M30 20c2-6 8-8 12-4-4 3-8 4-12 4Z"/>`),
  1024: svg(`<path fill="#f0c14a" stroke="${stroke}" stroke-width="3" d="M32 56c-10 0-16-8-14-20 2-10 6-16 14-18 8 2 12 8 14 18 2 12-4 20-14 20Z"/><path fill="#3f8f46" stroke="${stroke}" stroke-width="2.5" d="M32 18 24 8h6l2-4 2 4h6Z"/><path fill="none" stroke="#d39a2c" stroke-width="2" d="M22 32h20M20 40h24M24 48h16"/>`),
  2048: svg(`<path fill="#ffd84a" stroke="${stroke}" stroke-width="3" d="m32 8 6 14 15 2-11 10 3 15-13-8-13 8 3-15-11-10 15-2Z"/><circle fill="#fff4b0" cx="28" cy="28" r="2.4"/>`),
}

export function fruitArt(value: number): string {
  if (art[value]) return art[value]
  return art[2048]
}

export const fruitTones: Record<number, string> = {
  2: '#ffe0e2',
  4: '#ffd5d0',
  8: '#d9ddff',
  16: '#ffe2c4',
  32: '#ffd2cc',
  64: '#e7f6c4',
  128: '#ffe0b0',
  256: '#fff3b0',
  512: '#d9f3c4',
  1024: '#ffe7a8',
  2048: '#fff1a6',
}
