// Short-lived canvas effects shared by every game. Purely visual: game rules
// never read from here, so a run plays the same with effects switched off.

interface Particle {
  x: number
  y: number
  vx: number
  vy: number
  life: number
  max: number
  size: number
  color: string
  gravity: number
}

interface Floater {
  x: number
  y: number
  text: string
  life: number
  max: number
  color: string
  size: number
}

interface Ring {
  x: number
  y: number
  life: number
  max: number
  radius: number
  color: string
}

export interface BurstOptions {
  count?: number
  speed?: number
  size?: number
  life?: number
  gravity?: number
}

const MAX_PARTICLES = 220

export class Fx {
  private particles: Particle[] = []
  private floaters: Floater[] = []
  private rings: Ring[] = []
  private trauma = 0
  private pause = 0
  private readonly reduce: boolean

  constructor(reduce: boolean) {
    this.reduce = reduce
  }

  burst(x: number, y: number, color: string | string[], options: BurstOptions = {}): void {
    if (this.reduce) return
    const { count = 12, speed = 150, size = 4, life = 0.55, gravity = 260 } = options
    const colors = Array.isArray(color) ? color : [color]
    for (let i = 0; i < count && this.particles.length < MAX_PARTICLES; i++) {
      const angle = Math.random() * Math.PI * 2
      const pace = speed * (0.35 + Math.random() * 0.65)
      const time = life * (0.6 + Math.random() * 0.4)
      this.particles.push({
        x, y,
        vx: Math.cos(angle) * pace,
        vy: Math.sin(angle) * pace,
        life: time,
        max: time,
        size: size * (0.5 + Math.random() * 0.7),
        color: colors[i % colors.length],
        gravity,
      })
    }
  }

  ring(x: number, y: number, color: string, radius = 40): void {
    if (this.reduce) return
    this.rings.push({ x, y, color, radius, life: 0.4, max: 0.4 })
  }

  /** Score text still appears with reduced motion; it just doesn't drift. */
  float(x: number, y: number, text: string, color = '#fff', size = 18): void {
    if (this.floaters.length > 16) this.floaters.shift()
    this.floaters.push({ x, y, text, color, size, life: 0.85, max: 0.85 })
  }

  shake(amount: number): void {
    if (!this.reduce) this.trauma = Math.min(1, this.trauma + amount)
  }

  /** Freeze the action for a beat so a big moment lands. */
  hitStop(seconds: number): void {
    if (!this.reduce) this.pause = Math.max(this.pause, seconds)
  }

  /** Advance effects and return how much time the game itself should move. */
  step(dt: number): number {
    this.trauma = Math.max(0, this.trauma - dt * 2.2)
    for (const p of this.particles) {
      p.life -= dt
      p.vy += p.gravity * dt
      p.x += p.vx * dt
      p.y += p.vy * dt
    }
    for (const f of this.floaters) {
      f.life -= dt
      if (!this.reduce) f.y -= 42 * dt
    }
    for (const r of this.rings) r.life -= dt
    this.particles = this.particles.filter(p => p.life > 0)
    this.floaters = this.floaters.filter(f => f.life > 0)
    this.rings = this.rings.filter(r => r.life > 0)
    if (this.pause <= 0) return dt
    this.pause -= dt
    return 0
  }

  /** Wrap world drawing in begin/end so shake moves the scene, not the HUD. */
  begin(ctx: CanvasRenderingContext2D): void {
    ctx.save()
    const power = this.trauma * this.trauma * 11
    if (power > 0.05) ctx.translate((Math.random() - 0.5) * 2 * power, (Math.random() - 0.5) * 2 * power)
  }

  end(ctx: CanvasRenderingContext2D): void {
    for (const r of this.rings) {
      const t = 1 - r.life / r.max
      ctx.globalAlpha = 1 - t
      ctx.strokeStyle = r.color
      ctx.lineWidth = 4 * (1 - t) + 1
      ctx.beginPath()
      ctx.arc(r.x, r.y, r.radius * (0.3 + t * 0.7), 0, Math.PI * 2)
      ctx.stroke()
    }
    for (const p of this.particles) {
      ctx.globalAlpha = Math.min(1, (p.life / p.max) * 1.6)
      ctx.fillStyle = p.color
      ctx.beginPath()
      ctx.arc(p.x, p.y, p.size * (0.4 + 0.6 * p.life / p.max), 0, Math.PI * 2)
      ctx.fill()
    }
    ctx.textAlign = 'center'
    ctx.lineJoin = 'round'
    for (const f of this.floaters) {
      ctx.globalAlpha = Math.min(1, (f.life / f.max) * 2)
      ctx.font = `900 ${f.size}px "Outfit Variable", sans-serif`
      ctx.lineWidth = 4
      ctx.strokeStyle = '#1b1838aa'
      ctx.strokeText(f.text, f.x, f.y)
      ctx.fillStyle = f.color
      ctx.fillText(f.text, f.x, f.y)
    }
    ctx.globalAlpha = 1
    ctx.restore()
  }

  clear(): void {
    this.particles = []
    this.floaters = []
    this.rings = []
    this.trauma = 0
    this.pause = 0
  }
}

export function ease(from: number, to: number, dt: number, rate = 14): number {
  return to + (from - to) * Math.exp(-rate * dt)
}
