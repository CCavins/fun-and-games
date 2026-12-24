import sheet from './fruits.webp'

/** A 4 by 3 sheet: cherry through starfruit, then the golden star for anything beyond. */
export function fruitArt(value: number): string {
  const tier = Math.max(0, Math.min(11, Math.round(Math.log2(value)) - 1))
  return `<i class="fruit-pic" aria-hidden="true" style="background-image:url(${sheet});background-position:${tier % 4 / 3 * 100}% ${Math.floor(tier / 4) / 2 * 100}%"></i>`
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
