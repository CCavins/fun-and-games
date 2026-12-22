const stroke = '#2c2458'

function svg(body: string): string {
  return `<svg viewBox="0 0 64 64" aria-hidden="true">${body}</svg>`
}

export const faces = [
  svg(`<path fill="#ffd56a" stroke="${stroke}" stroke-width="3" d="M38 10a18 18 0 1 0 8 32 16 16 0 1 1-8-32Z"/>`),
  svg(`<path fill="#ff8fab" stroke="${stroke}" stroke-width="3" d="m32 8 6 14 15 2-11 10 3 15-13-8-13 8 3-15-11-10 15-2Z"/>`),
  svg(`<path fill="#7ddea2" stroke="${stroke}" stroke-width="3" d="M32 54c-12-8-18-18-14-28 8 2 12 8 14 14 2-6 6-12 14-14 4 10-2 20-14 28Z"/><path fill="none" stroke="${stroke}" stroke-width="3" d="M32 26v28"/>`),
  svg(`<circle fill="#6ec8ff" stroke="${stroke}" stroke-width="3" cx="32" cy="34" r="16"/><path fill="#d7f1ff" d="M24 28c4-6 12-6 16 0-6 2-10 2-16 0Z"/>`),
  svg(`<path fill="#ffb14a" stroke="${stroke}" stroke-width="3" d="M20 40c0-10 5-18 12-22 7 4 12 12 12 22 0 8-5 14-12 14s-12-6-12-14Z"/><path fill="#ffe08a" d="M26 38c2-6 10-6 12 0-4 2-8 2-12 0Z"/>`),
  svg(`<path fill="#c9b6ff" stroke="${stroke}" stroke-width="3" d="M18 40c2-14 10-22 14-24 4 2 12 10 14 24-6 6-22 6-28 0Z"/><circle fill="#fff" cx="26" cy="36" r="2.2"/><circle fill="#fff" cx="38" cy="36" r="2.2"/>`),
  svg(`<rect fill="#ff6d8a" stroke="${stroke}" stroke-width="3" x="16" y="18" width="32" height="30" rx="8"/><path fill="none" stroke="#fff6" stroke-width="3" d="M24 28h16"/>`),
  svg(`<path fill="#8be0c8" stroke="${stroke}" stroke-width="3" d="M32 12 48 28 32 52 16 28Z"/><path fill="#e7fff8" d="M32 20 40 28 32 36 24 28Z"/>`),
  svg(`<circle fill="#ffe08a" stroke="${stroke}" stroke-width="3" cx="32" cy="32" r="16"/><circle fill="#ffb14a" cx="32" cy="32" r="7"/>`),
  svg(`<path fill="#9ad0ff" stroke="${stroke}" stroke-width="3" d="M14 36c8-16 28-16 36 0-8 8-28 8-36 0Z"/><circle fill="#2c2458" cx="26" cy="34" r="2"/><circle fill="#2c2458" cx="38" cy="34" r="2"/>`),
  svg(`<path fill="#f0a36a" stroke="${stroke}" stroke-width="3" d="M22 46V24l10-10 10 10v22Z"/><rect fill="#ffe7c8" x="28" y="32" width="8" height="14" rx="2"/>`),
  svg(`<path fill="#b28cff" stroke="${stroke}" stroke-width="3" d="M18 22h28v8l-6 18H24L18 30Z"/><path fill="none" stroke="#fff8" stroke-width="3" d="M24 22c0-6 16-6 16 0"/>`),
]

export function faceArt(face: number): string {
  return faces[face] ?? faces[0]
}
