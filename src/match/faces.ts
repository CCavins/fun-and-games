import sheet from './faces.webp'

/** Twelve festival pictures on a 4 by 3 sheet. */
export function faceArt(face: number): string {
  const at = face >= 0 && face < 12 ? face : 0
  return `<i class="face-pic" aria-hidden="true" style="background-image:url(${sheet});background-position:${at % 4 / 3 * 100}% ${Math.floor(at / 4) / 2 * 100}%"></i>`
}
