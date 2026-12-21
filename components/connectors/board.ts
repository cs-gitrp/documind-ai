/**
 * The switchboard's physics: apps are weights on springs, their cords are ropes (Verlet integration), and the hub
 * gives a little when it's pulled. No React and no DOM in here: patch-board.tsx steps it and draws what it says.
 */

/** on: connected · builtin: always there · loose: could be connected · soon: planned */
export type Look = 'on' | 'builtin' | 'loose' | 'soon'

export interface Item {
  id: string
  look: Look
  side: -1 | 1
}

const STEP = 1 / 120
const JOINTS = 14
const GRAVITY = 900
/** Half an app's tile: where its cord goes in. */
export const HALF = 32
export const CORDS = ['oklch(0.62 0.17 38)', 'oklch(0.8 0.13 88)', 'oklch(0.58 0.1 255)', 'oklch(0.62 0.09 155)', 'oklch(0.78 0.04 80)']

interface Rope {
  x: Float64Array
  y: Float64Array
  px: Float64Array
  py: Float64Array
  rest: number
}

export interface Body extends Item {
  colour: string
  x: number
  y: number
  vx: number
  vy: number
  /** tilt, in degrees */
  a: number
  va: number
  /** size: 0 before it comes out of the hub */
  s: number
  delay: number
  hx: number
  hy: number
  /** its hole on the hub, from the hub's centre */
  jx: number
  jy: number
  /** how far the hole is from the app when nothing pulls */
  reach: number
  phase: number
  /** seconds until it next hops */
  hop: number
  drag: { dx: number; dy: number } | null
  /** where it waits while we ask whether to disconnect it */
  hold: { x: number; y: number } | null
  rope: Rope | null
  plugged: boolean
  /** the plug is on its way back to the app */
  reeling: boolean
  /** a loose app held near the hub */
  near: boolean
  /** 0 slack … 1 about to come out */
  pull: number
  alpha: number
}

export type Happening = 'snap' | 'slip' | 'replug' | 'near' | 'far'

interface Spark {
  x: number
  y: number
  vx: number
  vy: number
  life: number
  hot: boolean
}

const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, n))

function rope(x: number, y: number, rest: number): Rope {
  const r: Rope = { x: new Float64Array(JOINTS), y: new Float64Array(JOINTS), px: new Float64Array(JOINTS), py: new Float64Array(JOINTS), rest }
  for (let i = 0; i < JOINTS; i++) {
    r.x[i] = r.px[i] = x
    r.y[i] = r.py[i] = y
  }
  return r
}

export class Board {
  bodies = new Map<string, Body>()
  hub = { x: 0, y: 0, w: 184, h: 400, ox: 0, oy: 0, vx: 0, vy: 0 }
  pointer = { x: -9999, y: -9999, vx: 0, vy: 0 }
  sparks: Spark[] = []
  /** narrow screens: the apps hang under the hub like a wind chime */
  chime = false
  calm = false
  /** how far past its reach an app can be pulled before the plug comes out */
  limit = 130
  t = 0
  private owed = 0
  /** each side's order, kept while the same apps are on it, so unplugging one doesn't shuffle the rest */
  private order = new Map<number, string[]>()
  onHappening: (what: Happening, id: string) => void = () => {}

  // ── Who is on the board, and where ──

  sync(items: Item[]) {
    const ids = new Set(items.map((i) => i.id))
    for (const id of this.bodies.keys()) if (!ids.has(id)) this.bodies.delete(id)
    items.forEach((item, i) => {
      const b = this.bodies.get(item.id)
      if (!b) {
        this.bodies.set(item.id, {
          ...item,
          colour: CORDS[i % CORDS.length],
          x: NaN, y: NaN, vx: 0, vy: 0, a: 0, va: 0, s: 0, delay: 0.15 + i * 0.045,
          hx: 0, hy: 0, jx: 0, jy: 0, reach: 0, phase: i * 1.7, hop: 2.5 + i * 0.7,
          drag: null, hold: null, rope: null,
          plugged: item.look === 'on' || item.look === 'builtin',
          reeling: false, near: false, pull: 0, alpha: 1,
        })
        return
      }
      if (b.look === item.look) return
      const was = b.look
      b.look = item.look
      if (item.look === 'loose' && was === 'on') this.setAdrift(b)
      else if ((item.look === 'on' || item.look === 'builtin') && !b.plugged) this.plugIn(b)
    })
  }

  /** Where everything rests. Returns the holes on the hub and how tall the board is. */
  layout(w: number, items: Item[]): { height: number; jacks: { id: string; x: number; y: number }[] } {
    this.sync(items)
    const rank: Record<Look, number> = { on: 0, builtin: 1, loose: 2, soon: 3 }
    this.chime = w < 820
    let height: number
    if (this.chime) {
      const all = [...items].sort((a, b) => rank[a.look] - rank[b.look])
      const cols = Math.max(3, Math.floor(w / 84))
      const rows = Math.ceil(all.length / cols)
      this.hub.w = Math.min(w - 24, 300)
      this.hub.h = 104
      this.hub.x = w / 2
      this.hub.y = 60
      height = 216 + rows * 98
      this.limit = 90
      all.forEach((item, i) => {
        const b = this.bodies.get(item.id)!
        const row = Math.floor(i / cols)
        const inRow = Math.min(cols, all.length - row * cols)
        b.hx = (w / inRow) * ((i % cols) + 0.5)
        b.hy = 206 + row * 98
        b.jy = this.hub.h / 2
      })
      const across = all.filter((i) => i.look !== 'soon').map((i) => this.bodies.get(i.id)!).sort((p, q) => p.hx - q.hx || p.hy - q.hy)
      across.forEach((b, i) => {
        b.jx = ((i + 0.5) / across.length - 0.5) * (this.hub.w - 40)
      })
    } else {
      const sides = ([-1, 1] as const).map((side) => {
        const list = items.filter((i) => i.side === side).sort((a, b) => rank[a.look] - rank[b.look])
        const kept = this.order.get(side)
        if (kept && kept.length === list.length && list.every((i) => kept.includes(i.id))) list.sort((a, b) => kept.indexOf(a.id) - kept.indexOf(b.id))
        else this.order.set(side, list.map((i) => i.id))
        return list
      })
      const most = Math.max(...sides.map((s) => s.length), 1)
      height = clamp(most * 88, 520, 660)
      this.hub.w = 184
      this.hub.h = Math.min(430, height * 0.7)
      this.hub.x = w / 2
      this.hub.y = height / 2
      this.limit = clamp(w * 0.1, 90, 135)
      const inner = clamp(w * 0.205, 205, 300)
      const outer = Math.min(w / 2 - 78, inner + clamp(w * 0.168, 150, 250))
      for (const list of sides) {
        // a zigzag: outer, inner, outer … with whatever is plugged in standing nearest
        const slots = list.map((_, k) => ({ y: (height * (k + 0.5)) / list.length - 16, x: k % 2 ? inner : outer, out: k % 2 === 0 }))
        const order = [...slots.filter((s) => !s.out), ...slots.filter((s) => s.out)]
        list.forEach((item, k) => {
          const b = this.bodies.get(item.id)!
          // adrift: out in the gap between the ones that are plugged in
          const drift = item.look === 'loose' || item.look === 'soon' ? (order[k].out ? 26 : (outer - inner) * 0.36) : 0
          b.hx = w / 2 + item.side * Math.min(order[k].x + drift, w / 2 - 50)
          b.hy = order[k].y
        })
        const down = [...list].filter((i) => i.look !== 'soon').sort((p, q) => this.bodies.get(p.id)!.hy - this.bodies.get(q.id)!.hy)
        down.forEach((item, k) => {
          const b = this.bodies.get(item.id)!
          b.jx = (item.side * this.hub.w) / 2
          b.jy = ((k + 1) / (down.length + 1) - 0.5) * this.hub.h
        })
      }
    }
    for (const b of this.bodies.values()) {
      if (Number.isNaN(b.x)) {
        b.x = this.calm ? b.hx : this.hub.x
        b.y = this.calm ? b.hy : this.hub.y
        if (this.calm) {
          b.s = 1
          b.delay = 0
        }
      }
      if (b.look === 'soon') continue
      const jx = this.hub.x + b.jx
      const jy = this.hub.y + b.jy
      const end = this.chime ? { x: b.hx, y: b.hy - HALF } : { x: b.hx - b.side * HALF, y: b.hy }
      b.reach = Math.hypot(end.x - jx, end.y - jy)
      b.rope ??= rope(jx, jy, 0)
      b.rope.rest = b.plugged ? this.length(b) : this.chime ? 52 : 78
    }
    return { height, jacks: [...this.bodies.values()].filter((b) => b.look !== 'soon').map((b) => ({ id: b.id, x: b.jx, y: b.jy })) }
  }

  // ── What can happen to an app ──

  jack(b: Body) {
    return { x: this.hub.x + this.hub.ox + b.jx, y: this.hub.y + this.hub.oy + b.jy }
  }

  /** Where the cord goes into the app. */
  socket(b: Body) {
    return this.chime ? { x: b.x, y: b.y - HALF * 0.8 } : { x: b.x - b.side * HALF, y: b.y }
  }

  /** A cord's own length: a little more than it needs, so it hangs. */
  private length(b: Body) {
    return b.reach * 1.035 + 14
  }

  plugIn(b: Body) {
    b.reeling = true
    b.near = false
    if (b.rope) b.rope.rest = this.length(b)
  }

  /** A twang. */
  pluck(id: string) {
    const b = this.bodies.get(id)
    if (this.calm || !b?.rope || !b.plugged) return
    for (let i = 2; i < JOINTS - 2; i++) b.rope.py[i] += Math.sin((i / (JOINTS - 1)) * Math.PI) * 2.4
  }

  /** Disconnected: it lets go and floats off. */
  setAdrift(b: Body) {
    b.plugged = b.reeling = false
    b.hold = null
    b.vx += b.side * 260
    b.vy -= 140
    b.va += b.side * 160
  }

  /** A knock that spreads from a point, so the others feel it. */
  knock(x: number, y: number, force: number) {
    if (this.calm) return
    for (const b of this.bodies.values()) {
      const dx = b.x - x
      const dy = b.y - y
      const d = Math.hypot(dx, dy) || 1
      const f = (force * 160) / (160 + d)
      b.vx += (dx / d) * f
      b.vy += (dy / d) * f
    }
  }

  burst(x: number, y: number) {
    if (this.calm) return
    for (let i = 0; i < 16; i++) {
      const a = Math.random() * Math.PI * 2
      const v = 80 + Math.random() * 260
      this.sparks.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 60, life: 1, hot: i % 3 === 0 })
    }
  }

  // ── Time ──

  step(seconds: number) {
    this.owed = Math.min(this.owed + seconds, 0.05)
    while (this.owed >= STEP) {
      this.owed -= STEP
      this.tick(STEP)
    }
  }

  private tick(dt: number) {
    this.t += dt
    const { hub } = this
    let fx = 0
    let fy = 0
    const all = [...this.bodies.values()]

    for (const b of all) {
      if (b.delay > 0) {
        b.delay -= dt
        b.x = hub.x
        b.y = hub.y
        continue
      }
      b.s += (1 - b.s) * 7 * dt
      const free = !b.plugged
      const sway = this.calm || b.drag ? 0 : free ? 13 : 5
      let tx = (b.hold?.x ?? b.hx) + Math.sin(this.t * 0.9 + b.phase) * sway
      let ty = (b.hold?.y ?? b.hy) + Math.cos(this.t * 1.1 + b.phase * 1.6) * sway
      let k = free ? 8 : 58
      let c = free ? 2 : 3.4
      b.hop -= dt
      if (b.hop <= 0) {
        b.hop = 3.5 + Math.random() * 6
        if (!this.calm && !b.drag && b.plugged) {
          b.vy -= b.look === 'on' ? 120 : 66
          b.va += (Math.random() - 0.5) * 70
        }
      }
      if (this.calm) [k, c] = [90, 19]
      if (b.drag) {
        tx = this.pointer.x + b.drag.dx
        ty = this.pointer.y + b.drag.dy
        ;[k, c] = [240, 22]
      }
      let ax = (tx - b.x) * k - b.vx * c
      let ay = (ty - b.y) * k - b.vy * c

      // its cord pulls back, and pulls the hub with it
      const j = this.jack(b)
      const s = this.socket(b)
      const dx = j.x - s.x
      const dy = j.y - s.y
      const d = Math.hypot(dx, dy) || 1
      const over = d - b.reach
      b.pull = b.drag && b.look !== 'soon' ? clamp(over / this.limit, 0, 1) : 0
      if (b.plugged && over > 0) {
        const f = Math.min(over, 240) * (b.drag ? 62 : 8)
        ax += (dx / d) * f
        ay += (dy / d) * f
        if (b.drag) {
          fx -= (dx / d) * over * 8
          fy -= (dy / d) * over * 8
        }
      }
      // apps don't sit on each other
      for (const o of all) {
        if (o === b || b.drag || o.delay > 0) continue
        const ox = b.x - o.x
        const oy = b.y - o.y
        const od = Math.hypot(ox, oy) || 1
        const room = this.chime ? 68 : 104
        if (od < room) {
          ax += (ox / od) * (room - od) * 46
          ay += (oy / od) * (room - od) * 46
        }
      }
      b.vx += ax * dt
      b.vy += ay * dt
      b.x += b.vx * dt
      b.y += b.vy * dt

      const lean = this.calm ? 0 : clamp(b.vx * 0.018, -16, 16) + Math.sin(this.t * 0.7 + b.phase) * (free ? 5 : 1.3)
      b.va += ((lean - b.a) * 60 - b.va * 6) * dt
      b.a += b.va * dt

      if (b.drag) this.whileHeld(b, over)
    }

    hub.vx += ((this.calm ? 0 : fx) - hub.ox * 110 - hub.vx * 9) * dt
    hub.vy += ((this.calm ? 0 : fy) - hub.oy * 110 - hub.vy * 9) * dt
    hub.ox = clamp(hub.ox + hub.vx * dt, -16, 16)
    hub.oy = clamp(hub.oy + hub.vy * dt, -16, 16)

    for (const b of all) if (b.rope && b.delay <= 0) this.swing(b, b.rope, dt)

    for (const p of this.sparks) {
      p.vy += 620 * dt
      p.x += p.vx * dt
      p.y += p.vy * dt
      p.life -= dt * 1.9
    }
    if (this.sparks.length) this.sparks = this.sparks.filter((p) => p.life > 0)
    this.pointer.vx *= 0.9
    this.pointer.vy *= 0.9
  }

  private whileHeld(b: Body, over: number) {
    if (b.plugged && over >= this.limit) {
      const s = this.socket(b)
      if (b.look === 'on') {
        b.plugged = false
        this.burst(s.x, s.y)
        this.knock(this.hub.x, this.hub.y, 320)
        this.onHappening('snap', b.id)
      } else {
        b.drag = null // it's built in: it slips out of your hand instead
        this.knock(b.x, b.y, 140)
        this.onHappening('slip', b.id)
      }
    } else if (!b.plugged && b.look === 'on' && !b.reeling && over < this.limit * 0.3) {
      this.plugIn(b)
      this.onHappening('replug', b.id)
    } else if (b.look === 'loose') {
      const near = Math.abs(b.x - this.hub.x) < this.hub.w / 2 + 120 && Math.abs(b.y - this.hub.y) < this.hub.h / 2 + 90
      if (near !== b.near) {
        b.near = near
        this.onHappening(near ? 'near' : 'far', b.id)
      }
    }
  }

  private swing(b: Body, r: Rope, dt: number) {
    const last = JOINTS - 1
    const j = this.jack(b)
    const s = this.socket(b)
    const wind = this.calm ? 0 : Math.sin(this.t * 1.4 + b.phase) * 70
    for (let i = 1; i <= last; i++) {
      const vx = (r.x[i] - r.px[i]) * 0.992
      const vy = (r.y[i] - r.py[i]) * 0.992
      r.px[i] = r.x[i]
      r.py[i] = r.y[i]
      r.x[i] += vx + wind * dt * dt
      r.y[i] += vy + GRAVITY * dt * dt
      if (!b.plugged && !this.chime) r.x[i] += b.side * 2100 * Math.max(0, 1 - i / 8) * dt * dt
      // the pointer plucks a cord it passes over
      if (!this.calm && i < last && !b.drag) {
        const near = Math.hypot(r.x[i] - this.pointer.x, r.y[i] - this.pointer.y)
        if (near < 20) {
          r.x[i] += clamp(this.pointer.vx * 0.0011, -1.6, 1.6)
          r.y[i] += clamp(this.pointer.vy * 0.0011, -1.6, 1.6)
        }
      }
      if (b.pull > 0.6 && i < last && !this.calm) r.y[i] += (Math.random() - 0.5) * (b.pull - 0.6) * 5 // it trembles
    }
    let ex = r.x[last]
    let ey = r.y[last]
    let held = b.plugged
    if (b.plugged) {
      ex = s.x
      ey = s.y
    } else if (b.reeling || b.near) {
      ex += (s.x - ex) * (b.reeling ? 0.07 : 0.03)
      ey += (s.y - ey) * (b.reeling ? 0.07 : 0.03)
      held = true
      if (b.reeling && Math.hypot(s.x - ex, s.y - ey) < 9) {
        b.reeling = false
        b.plugged = true
        this.burst(s.x, s.y)
        this.knock(s.x, s.y, 90)
      }
    }
    r.rest += ((b.plugged || b.reeling ? this.length(b) : this.chime ? 52 : 78) - r.rest) * Math.min(1, dt * 4)
    const seg = r.rest / last
    for (let n = 0; n < 10; n++) {
      r.x[0] = j.x
      r.y[0] = j.y
      if (held) {
        r.x[last] = ex
        r.y[last] = ey
      }
      for (let i = 0; i < last; i++) {
        const dx = r.x[i + 1] - r.x[i]
        const dy = r.y[i + 1] - r.y[i]
        const d = Math.hypot(dx, dy) || 1e-6
        const off = ((d - seg) / d) * 0.5
        const p0 = i === 0
        const p1 = held && i + 1 === last
        const w0 = p0 ? 0 : p1 ? 2 : 1
        const w1 = p1 ? 0 : p0 ? 2 : 1
        r.x[i] += dx * off * w0
        r.y[i] += dy * off * w0
        r.x[i + 1] -= dx * off * w1
        r.y[i + 1] -= dy * off * w1
      }
    }
  }

  // ── Ink ──

  draw(c: CanvasRenderingContext2D, o: { dark: boolean; hover: string | null; lit: (id: string) => boolean }) {
    c.lineCap = 'round'
    c.lineJoin = 'round'
    for (const b of this.bodies.values()) {
      const r = b.rope
      if (!r || b.delay > 0) continue
      const want = !o.lit(b.id) ? 0.12 : o.hover && o.hover !== b.id ? 0.3 : 1
      b.alpha += (want - b.alpha) * 0.14
      const thin = b.look === 'builtin'
      const tight = clamp(b.pull, 0, 1)
      const width = (thin ? 3.4 : 5.4) * (1 - tight * 0.45)

      c.globalAlpha = b.alpha * (o.dark ? 0.34 : 0.09)
      c.strokeStyle = '#000'
      c.lineWidth = width + 2
      this.trace(c, r, 6)
      c.globalAlpha = b.alpha
      c.strokeStyle = b.colour
      c.lineWidth = width
      this.trace(c, r, 0)
      if (tight > 0.05) {
        c.globalAlpha = b.alpha * tight
        c.strokeStyle = 'oklch(0.68 0.22 30)'
        this.trace(c, r, 0)
      }
      c.globalAlpha = b.alpha * 0.28
      c.strokeStyle = '#fff'
      c.lineWidth = 1
      this.trace(c, r, -width * 0.26)

      // things crossing
      if (b.plugged && !this.calm) {
        const speed = o.hover === b.id ? 0.62 : thin ? 0.16 : 0.26
        const u = (1 - ((this.t * speed + b.phase * 0.37) % 1)) * (JOINTS - 1)
        c.globalAlpha = b.alpha * 0.85
        c.strokeStyle = '#fff'
        c.lineWidth = Math.max(1.6, width * 0.42)
        c.beginPath()
        for (let k = 0; k <= 5; k++) {
          const p = this.along(r, u - k * 0.22)
          if (k) c.lineTo(p.x, p.y)
          else c.moveTo(p.x, p.y)
        }
        c.stroke()
      }
      this.plug(c, b, r)
    }
    for (const p of this.sparks) {
      c.globalAlpha = p.life
      c.fillStyle = p.hot ? 'oklch(0.68 0.2 36)' : 'oklch(0.88 0.15 96)'
      c.beginPath()
      c.arc(p.x, p.y, 1.2 + p.life * 1.8, 0, 7)
      c.fill()
    }
    c.globalAlpha = 1
  }

  private trace(c: CanvasRenderingContext2D, r: Rope, drop: number) {
    const n = JOINTS
    c.beginPath()
    c.moveTo(r.x[0], r.y[0] + drop)
    for (let i = 1; i < n - 1; i++) c.quadraticCurveTo(r.x[i], r.y[i] + drop, (r.x[i] + r.x[i + 1]) / 2, (r.y[i] + r.y[i + 1]) / 2 + drop)
    c.lineTo(r.x[n - 1], r.y[n - 1] + drop)
    c.stroke()
  }

  private along(r: Rope, u: number) {
    const v = clamp(u, 0, JOINTS - 1.001)
    const i = Math.floor(v)
    const f = v - i
    return { x: r.x[i] + (r.x[i + 1] - r.x[i]) * f, y: r.y[i] + (r.y[i + 1] - r.y[i]) * f }
  }

  private plug(c: CanvasRenderingContext2D, b: Body, r: Rope) {
    const e = JOINTS - 1
    if (b.look === 'builtin') return
    c.save()
    c.globalAlpha = b.alpha
    c.translate(r.x[e], r.y[e])
    c.rotate(Math.atan2(r.y[e] - r.y[e - 2], r.x[e] - r.x[e - 2]))
    const loose = !b.plugged
    c.fillStyle = '#8b8680'
    if (loose) c.fillRect(15, -2.5, 9, 5)
    c.fillStyle = b.colour
    c.beginPath()
    c.roundRect(loose ? -3 : -15, -6, 18, 12, 4)
    c.fill()
    c.globalAlpha = b.alpha * 0.3
    c.fillStyle = '#000'
    c.fillRect(loose ? 3 : -9, -6, 1.5, 12)
    c.fillRect(loose ? 7 : -5, -6, 1.5, 12)
    c.restore()
  }
}
