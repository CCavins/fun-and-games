type Canvas = CanvasRenderingContext2D
const INK = '#251b39'
const CHROME = '#c7e5f5'
const GOLD = '#ffbd27'
const paths = new Map<string, Path2D>()

// The silhouettes are static. Animate them with the canvas transform so the
// same paths work both at play size and blown up on the arcade cover.
function paint(ctx: Canvas, d: string, fill: string, width = 0, edge = INK): void {
  let path = paths.get(d)
  if (!path) {
    path = new Path2D(d)
    paths.set(d, path)
  }
  if (fill) {
    ctx.fillStyle = fill
    ctx.fill(path)
  }
  if (width) {
    ctx.strokeStyle = edge
    ctx.lineWidth = width
    ctx.stroke(path)
  }
}

function disc(ctx: Canvas, x: number, y: number, r: number, fill: string): void {
  ctx.beginPath()
  ctx.arc(x, y, r, 0, Math.PI * 2)
  ctx.fillStyle = fill
  ctx.fill()
}

function tire(ctx: Canvas, x: number, spin: number): void {
  ctx.save()
  ctx.translate(x, 0)
  disc(ctx, 0, 0, 14.5, INK)
  disc(ctx, 0, -0.5, 12.8, '#443e59')
  disc(ctx, 0, 1, 12, '#302b45')
  disc(ctx, 0, 0, 10, INK)
  disc(ctx, 0, 0, 8.8, '#8495b1')
  disc(ctx, 0, -0.8, 8, '#edffff')
  disc(ctx, 0, 0, 7.5, INK)
  disc(ctx, 0, 0, 6.4, '#ff8f21')
  disc(ctx, 0, -0.6, 5.7, GOLD)

  // Rotate the tread and rim cutouts, leaving the reflections skyward.
  ctx.rotate(spin)
  for (let i = 0; i < 14; i++) {
    paint(ctx, 'M-2.8 -12.5 L-2 -15.2 H2 L2.7 -12.7 L0 -11.4 Z', '#37334c', 1.2)
    paint(ctx, 'M-1.6 -14.6 H1.6 L-0.5 -13.5 H-2 Z', '#68627d')
    ctx.rotate(Math.PI / 7)
  }
  for (let i = 0; i < 5; i++) {
    paint(ctx, 'M-1.7 -5.4 Q0 -6.1 1.7 -5.4 L0.7 -3.4 H-0.7 Z', INK)
    ctx.rotate(Math.PI * 2 / 5)
  }
  disc(ctx, 0, 0, 2.8, INK)
  disc(ctx, 0, 0, 1.7, CHROME)
  ctx.restore()
}

function exhaust(ctx: Canvas, spin: number): void {
  ctx.save()
  ctx.translate(-38, -16)
  ctx.scale(1 + 0.18 * Math.sin(spin * 4), 1 + 0.1 * Math.cos(spin * 7))
  paint(ctx, 'M1 -2 Q-6 -9 -17 -7 L-13 -4 L-33 -6 L-23 -1 L-40 1 L-16 4 L-20 7 Q-3 7 1 2 Z', '#ff5524', 1.6)
  paint(ctx, 'M0 -2 L-11 -5 L-8 -2 L-22 -3 L-15 0 L-27 1 L-9 3 L-11 5 L0 2 Z', '#ffcf21')
  paint(ctx, 'M0 -1.6 L-8 -2 L-5 -0.5 L-15 1 L0 1.7 Z', '#fffbd4')
  paint(ctx, 'M-25 -8 L-33 -10 M-31 5 L-38 6 M-44 1 H-48', '', 1.8, GOLD)
  ctx.restore()
}

/** Origin is halfway between the axles. Both angles are in radians. */
export function drawTruck(ctx: Canvas, x: number, y: number, angle: number, spin: number, boosted: boolean): void {
  ctx.save()
  ctx.translate(x, y)
  ctx.rotate(angle)
  ctx.lineJoin = ctx.lineCap = 'round'

  if (boosted) exhaust(ctx, spin)
  paint(ctx, 'M-39 -19 H-29 V-13 H-39 Z', '#8799bd', 2)
  paint(ctx, 'M-38 -17 H-31', '', 1.6, '#fff')

  // Ladder frame, trailing arms and coils on the chrome shocks.
  paint(ctx, 'M-30 -15 H30 L24 -8 H8 L4 -5 H-4 L-8 -8 H-24 Z', '#534962', 2.3)
  for (const side of [-1, 1]) {
    ctx.save()
    ctx.scale(side, 1)
    paint(ctx, 'M1 -8 L18 1 L23 -9', '', 5)
    paint(ctx, 'M1 -8 L18 1 L23 -9', '', 2, '#97aec8')
    paint(ctx, 'M3 -12 L11 0', '', 6)
    paint(ctx, 'M3 -12 L11 0', '', 3.5, CHROME)
    paint(ctx, 'M3 -7 L8 -9 M5 -4 L10 -6 M7 -1 L12 -3', '', 1.6, '#fff')
    ctx.restore()
  }

  // Roll bar, swept cab and split, mirrored blue glass.
  paint(ctx, 'M-26 -22 L-18 -32 H-9', '', 5)
  paint(ctx, 'M-26 -22 L-18 -32 H-9', '', 2, CHROME)
  paint(ctx, 'M-15 -21 L-12 -34 Q-11 -37 -8 -37 H6 Q9 -37 11 -34 L20 -22 Z', '#12ead5', 2.4)
  paint(ctx, 'M-10 -24 L-8 -33 H6 L14 -24 Z', '#293459', 1.7)
  paint(ctx, 'M-8 -25 L-7 -32 H5 L10 -26 L2 -28 Z', '#4388bc')
  paint(ctx, 'M-3 -32 H2 L-4 -25 H-8 Z M4 -32 L5 -31 L0 -25 H-2 Z', '#9ff4ff')
  paint(ctx, 'M3 -33 L7 -24', '', 2.3)
  paint(ctx, 'M-13 -36 L-10 -39 H8 L12 -36 Z', '#068995', 1.7)
  for (const lamp of [-7, -1, 5]) {
    disc(ctx, lamp, -39, 2.9, INK)
    disc(ctx, lamp, -39, 1.7, GOLD)
    disc(ctx, lamp - 0.4, -39.5, 0.8, '#fff')
  }

  // Pickup bed, raised hood scoop and flared wheel arches.
  paint(ctx, 'M18 -23 L22 -27 H30 V-22 Z', '#49718b', 2)
  paint(ctx, 'M24 -25 H29', '', 1.4, '#fff')
  paint(ctx, 'M-35 -23 H17 L32 -22 Q36 -22 36 -18 V-11 H-34 L-36 -19 Z', '#0ad9cb', 2.5)
  paint(ctx, 'M-33 -21 H15 L31 -20 L-33 -19 Z', '#92fff1')
  paint(ctx, 'M-33 -16 L-11 -14 L32 -18 V-11 H-33 Z', '#02929b')
  paint(ctx, 'M-36 -12 Q-22 -26 -9 -11 H9 Q22 -26 37 -12 L35 -8 H-34 Z', '#11607b', 2)
  paint(ctx, 'M-36 -12 Q-23 -26 -10 -12 M10 -12 Q23 -26 36 -12', '', 1.8, '#60fbee')
  paint(ctx, 'M-10 -11 H10 L8 -8 H-8 Z', CHROME, 1.5)

  // Lightning stripe with a warm shadow and a lemon-yellow highlight.
  paint(ctx, 'M-21 -20 L3 -21 L0 -18 L21 -21 L-8 -11 L-4 -16 Z', '#ff7520', 1.6)
  paint(ctx, 'M-19 -19.8 L2 -20.6 L-1.6 -17 L18 -20.3 L-6 -13 L-3 -17 Z', '#ffe32c')
  paint(ctx, 'M-33 -22 H-29 L-30 -17 H-34 Z', '#ff4556', 1.5)
  paint(ctx, 'M27 -21 H36 V-16 H30 Z', '#fff5a0', 1.7)
  paint(ctx, 'M32 -20 H35 V-17 H33 Z', '#fff')
  paint(ctx, 'M32 -15 H39 L38 -10 H32 Z', CHROME, 1.8)
  tire(ctx, -23, spin)
  tire(ctx, 23, spin)
  ctx.restore()
}

function junkCar(ctx: Canvas): void {
  paint(ctx, 'M-27 -7 L-26 -16 L-21 -18 L-15 -25 L4 -24 L14 -17 L25 -15 L27 -7 Z', '#dc4b39', 2)
  paint(ctx, 'M-18 -17 L-14 -22 H2 L10 -16 Z', '#43607a', 1.5)
  paint(ctx, 'M-13 -21 H-8 L-13 -18 H-16 Z M1 -21 L6 -17 H-2 Z', '#8cbac4')
  paint(ctx, 'M-5 -22 V-17 M-2 -21 L0 -19 L-1 -18 L1 -16', '', 1.3)
  paint(ctx, 'M-26 -12 L-18 -13 L-15 -10 L-10 -12 L1 -9 L6 -11 L24 -12 L27 -5 H-26 Z', '#943338', 1.7)
  paint(ctx, 'M-24 -15 H-9 M9 -14 H20', '', 1.6, '#ff8b56')
  paint(ctx, 'M-9 -11 L-4 -13 L0 -11 L-2 -9 L-7 -8 Z M8 -13 L12 -11 L8 -9 Z', '#713342')
  paint(ctx, 'M-28 -9 H-20 V-5 H-28 Z M20 -9 L28 -10 V-6 L20 -5 Z', '#a3979a', 2)
  paint(ctx, 'M20 -15 L25 -14 L26 -11 H21 Z', '#ffd488', 1.3)
  for (const x of [-16, 16]) {
    disc(ctx, x, -6, 6, INK)
    disc(ctx, x, -6, 3.3, '#af98a2')
    disc(ctx, x, -6, 1.7, '#56465c')
  }
}

function crate(ctx: Canvas, x: number, y: number, flip: number): void {
  ctx.save()
  ctx.translate(x, y)
  ctx.scale(flip, 1)
  paint(ctx, 'M-9 -9 H9 V9 H-9 Z', '#f4ac4b', 2)
  paint(ctx, 'M-6 -6 H6 V6 H-6 Z', '#bd622d', 1.3, '#703332')
  paint(ctx, 'M-2 -6 V6 M2 -6 V6', '', 1, '#8f422c')
  paint(ctx, 'M-8 4 L4 -8 H8 V-4 L-4 8 H-8 Z', '#ffc75f', 1.3, '#743332')
  paint(ctx, 'M-8 -8 H2 M-7 4 L4 -7', '', 1.2, '#ffe9a1')
  paint(ctx, 'M-2 8 H8 V-2', '', 1.5, '#d27834')
  disc(ctx, -7, -7, 0.9, INK)
  disc(ctx, 7, 7, 0.9, INK)
  ctx.restore()
}

function mine(ctx: Canvas): void {
  ctx.translate(0, -17)
  for (let i = 0; i < 8; i++) {
    paint(ctx, 'M-4 -10 L0 -16 L4 -10 Z', '#ff4938', 2)
    ctx.rotate(Math.PI / 4)
  }
  disc(ctx, 0, 0, 13, INK)
  disc(ctx, 0, 0, 11.4, '#ef2b3a')
  disc(ctx, 0, 0, 9.5, '#141327')
  paint(ctx, 'M-8 -4 Q-5 -10 2 -8 L-4 -6 L-8 0 Z', '#50435e')
  paint(ctx, 'M-4 6 V3 C-10 0 -6 -7 0 -7 C6 -7 10 0 4 3 V6 Z', '#fff7de')
  paint(ctx, 'M-5 -2 L-1 0 Q-5 3 -5 -2 M5 -2 L1 0 Q5 3 5 -2', INK)
  paint(ctx, 'M-1.4 4 V6 M1.4 4 V6', '', 1.2)
}

function fuel(ctx: Canvas): void {
  paint(ctx, 'M-5 -6 V-11 Q-5 -13 -3 -13 H6 Q9 -13 9 -10 V-5 H5 V-9 H-1 V-6 Z', '#ff5241', 2)
  paint(ctx, 'M-12 -10 L-7 -13 L-4 -8 L-9 -5 Z', '#78819b', 2)
  paint(ctx, 'M-11 -4 L-6 -7 H8 Q11 -7 11 -4 V10 Q11 13 8 13 H-8 Q-11 13 -11 10 Z', '#f73039', 2.3)
  paint(ctx, 'M-10 7 L8 9 V-5 Q10 -5 10 -3 V10 Q10 12 8 12 H-8 Z', '#ab1939')
  paint(ctx, 'M-8 3 V-3 L-5 -5 H4', '', 2, '#ff9680')
  paint(ctx, 'M0 -5 C1 -2 5 1 5 4 A5 5 0 0 1 -5 4 C-5 1 -1 -2 0 -5 Z', '#fffaf0')
  paint(ctx, 'M-3 4 Q-3 6 -1 6.5', '', 1.3, '#ff8574')
}

function star(ctx: Canvas): void {
  paint(ctx, 'M0 -10 L3 -4 L10 -3 L5 2 L6 9 L0 6 L-6 9 L-5 2 L-10 -3 L-3 -4 Z', '#ff9c13', 2)
  paint(ctx, 'M0 -9 L2.5 -3 L9 -2.5 L4 1 L5 6 L0 4 L-5 6 L-4 1 L-9 -2.5 L-2.5 -3 Z', '#ffe334')
  paint(ctx, 'M0 -8 L0.5 -1 L-4 1 L-7 -2 L-2 -2.5 Z', '#fff9b9')
}

/** Obstacles sit on the baseline; floating pickups are centered on (x, y). */
export function drawProp(ctx: Canvas, kind: 'car' | 'crate' | 'fuel' | 'star' | 'mine', x: number, y: number): void {
  ctx.save()
  ctx.translate(x, y)
  ctx.lineJoin = ctx.lineCap = 'round'
  switch (kind) {
    case 'car': junkCar(ctx); break
    case 'crate':
      crate(ctx, -9, -10, 1)
      crate(ctx, 9, -10, -1)
      crate(ctx, 0, -30, 1)
      break
    case 'mine': mine(ctx); break
    case 'fuel': fuel(ctx); break
    case 'star': star(ctx); break
  }
  ctx.restore()
}
