import type { BoonId } from './balance.ts'

const paths: Record<BoonId, string> = {
  might: 'M20 3 9 14m-3-1 5 5m-6-2-3 3 3 3 3-3M20 3l-1 5-8 8M20 3l-5 1-8 8',
  haste: 'M13 3 5 13h6l-1 8 9-11h-7Z',
  reach: 'M12 12h.01M12 7a5 5 0 1 0 0 10 5 5 0 0 0 0-10ZM12 2v3m0 14v3M2 12h3m14 0h3',
  bounty: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Zm3 6c-1-2-6-2-6 .5S15 12 15 14.500s-5 2.500-6 .5M12 6v12',
  mason: 'M14 6l4 4M4 20l9-9m-1-6 7 7 2-2-7-7Z',
  battery: 'M4 8h14v9H4ZM21 11v3M11 9l-3 4h5l-3 3',
  reserve: 'M6 9h12l1 11H5ZM9 9V6a3 3 0 0 1 6 0v3M12 12v5m-2.500-2.500h5',
  powder: 'M10 9a6.500 6.500 0 1 0 0 13 6.500 6.500 0 0 0 0-13Zm4 1 3-3m0 0 2-4m-2 4 4-1',
  hourglass: 'M6 3h12M6 21h12M7 3c0 6 5 6 5 9s-5 3-5 9m10-18c0 6-5 6-5 9s5 3 5 9',
  repairs: 'M12 21 4 13C-1 6 8 1 12 8c4-7 13-2 8 5Zm0-11v6m-3-3h6',
  skywatch: 'M12 9c-2-5-7-5-10-3 3 0 3 3 3 5 2-1 4 0 5 3l2 4 2-4c1-3 3-4 5-3 0-2 0-5 3-5-3-2-8-2-10 3Z',
  giants: 'M5 11C3 9 3 6 4 3c2 3 4 3 8 3s6 0 8-3c1 3 1 6-1 8v4l-4 6H9l-4-6Zm4 2h.01m6 0h.01M9 17h6',
  chill: 'M12 2v20M4 7l16 10M4 17 20 7M9 4l3 3 3-3M9 20l3-3 3 3',
}

export function boonIcon(id: BoonId): string {
  return `<svg class="boon-icon" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="${paths[id]}"/></svg>`
}
