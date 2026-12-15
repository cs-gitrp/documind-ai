// The cord the page hangs from: a real rope (Verlet integration) on a small canvas. Loose, its plug dangles and can be
// dragged into the page's eyelet to add it; plugged in, it holds the page up. It only runs while something moves.

const W = 220
const H = 96
const N = 9
const STEP = 1 / 120
const JACK = { x: W / 2, y: 1 }
const EYE = { x: W / 2, y: 58 }        // the eyelet's centre (.eyelet in panel.css)

export class Cord {
  /** @param {HTMLCanvasElement} canvas @param {{ onPlug: () => void, onNear: (near: boolean) => void }} on */
  constructor(canvas, on) {
    this.canvas = canvas
    this.on = on
    this.calm = matchMedia('(prefers-reduced-motion: reduce)')
    this.state = 'none'                 // none | loose | plugged
    this.held = null
    this.near = false
    this.sparks = []
    this.x = new Float64Array(N).fill(JACK.x)
    this.y = new Float64Array(N).fill(JACK.y)
    this.px = Float64Array.from(this.x)
    this.py = Float64Array.from(this.y)
    const dpr = Math.min(devicePixelRatio || 1, 2)
    canvas.width = W * dpr
    canvas.height = H * dpr
    this.c = canvas.getContext('2d')
    this.c.setTransform(dpr, 0, 0, dpr, 0, 0)
    canvas.addEventListener('pointermove', (e) => this.hover(e))
    canvas.addEventListener('pointerdown', (e) => this.grab(e))
    canvas.addEventListener('pointerup', (e) => this.drop(e))
    canvas.addEventListener('pointercancel', (e) => this.drop(e))
    matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => this.wake())
  }

  set(state) {
    if (state === this.state) return
    const was = this.state
    this.state = state
    this.setNear(false)
    if (state === 'plugged' && was !== 'none') this.arriving = true
    if (state === 'plugged' && was === 'none') this.place(EYE.x, EYE.y)
    if (state === 'loose' && was === 'none') this.place(JACK.x + 14, 16)
    clearInterval(this.idle)
    // a loose plug stirs now and then
    if (state === 'loose' && !this.calm.matches) this.idle = setInterval(() => !document.hidden && !this.wasOver && !this.held && this.nudge(Math.random() < 0.5 ? 1.5 : -1.5), 4200)
    this.wake()
  }

  place(x, y) {
    for (let i = 0; i < N; i++) {
      const f = i / (N - 1)
      this.x[i] = this.px[i] = JACK.x + (x - JACK.x) * f
      this.y[i] = this.py[i] = JACK.y + (y - JACK.y) * f
    }
  }

  /** A push sideways, as when the page changes. */
  nudge(by = 2.2) {
    if (this.calm.matches) return
    for (let i = 1; i < N; i++) this.px[i] -= by * (i / N)
    this.wake()
  }

  at(e) {
    const r = this.canvas.getBoundingClientRect()
    return { x: ((e.clientX - r.left) / r.width) * W, y: ((e.clientY - r.top) / r.height) * H }
  }

  overPlug(p) {
    return this.state === 'loose' && Math.hypot(p.x - this.x[N - 1], p.y - this.y[N - 1] - 9) < 30
  }

  hover(e) {
    const p = this.at(e)
    if (this.held) {
      this.held = p
      this.setNear(Math.hypot(p.x - EYE.x, p.y - EYE.y) < 24)
      this.wake()
      return
    }
    const over = this.overPlug(p)
    this.canvas.toggleAttribute('data-grab', over)
    if (over && !this.wasOver) this.nudge(1.2)
    this.wasOver = over
  }

  grab(e) {
    const p = this.at(e)
    if (!this.overPlug(p)) return
    this.canvas.setPointerCapture(e.pointerId)
    this.canvas.setAttribute('data-grab', 'held')
    this.held = p
    this.wake()
  }

  drop() {
    if (!this.held) return
    this.held = null
    this.canvas.removeAttribute('data-grab')
    const plug = this.near
    this.setNear(false)
    this.wake()
    if (plug) this.on.onPlug()
  }

  setNear(near) {
    if (near === this.near) return
    this.near = near
    this.on.onNear(near)
  }

  burst() {
    if (this.calm.matches) return
    for (let i = 0; i < 12; i++) {
      const a = Math.random() * Math.PI * 2
      const v = 50 + Math.random() * 130
      this.sparks.push({ x: EYE.x, y: EYE.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 40, life: 1, hot: i % 3 === 0 })
    }
  }

  wake() {
    if (this.running) return
    this.running = true
    this.quiet = 0
    let last = performance.now()
    let owed = 0
    const frame = (now) => {
      owed = Math.min(owed + (now - last) / 1000, 0.05)
      last = now
      let moved = 0
      while (owed >= STEP) {
        owed -= STEP
        moved = Math.max(moved, this.step())
      }
      this.draw()
      this.quiet = moved > 0.012 || this.held || this.sparks.length || this.arriving ? 0 : this.quiet + 1
      if (this.quiet > 30 || document.hidden) {
        this.running = false
        return
      }
      requestAnimationFrame(frame)
    }
    requestAnimationFrame(frame)
  }

  step() {
    const e = N - 1
    const damp = this.calm.matches ? 0.9 : 0.985
    let moved = 0
    for (let i = 1; i < N; i++) {
      const vx = (this.x[i] - this.px[i]) * damp
      const vy = (this.y[i] - this.py[i]) * damp
      this.px[i] = this.x[i]
      this.py[i] = this.y[i]
      this.x[i] += vx
      this.y[i] += vy + 900 * STEP * STEP
      moved = Math.max(moved, Math.hypot(vx, vy))
    }
    let pin = null
    if (this.held) pin = this.near ? { x: this.held.x + (EYE.x - this.held.x) * 0.7, y: this.held.y + (EYE.y - this.held.y) * 0.7 } : this.held
    else if (this.state === 'plugged') {
      pin = EYE
      if (this.arriving) {
        const d = Math.hypot(EYE.x - this.x[e], EYE.y - this.y[e])
        pin = { x: this.x[e] + (EYE.x - this.x[e]) * 0.09, y: this.y[e] + (EYE.y - this.y[e]) * 0.09 }
        if (d < 3) {
          this.arriving = false
          this.burst()
        }
      }
    }
    const seg = (this.state === 'plugged' ? 60 : 17) / e
    for (let k = 0; k < 14; k++) {
      this.x[0] = JACK.x
      this.y[0] = JACK.y
      if (pin) {
        this.x[e] = pin.x
        this.y[e] = pin.y
      }
      for (let i = 0; i < e; i++) {
        const dx = this.x[i + 1] - this.x[i]
        const dy = this.y[i + 1] - this.y[i]
        const d = Math.hypot(dx, dy) || 1e-6
        const off = ((d - seg) / d) * 0.5
        const a = i === 0 ? 0 : pin && i + 1 === e ? 2 : 1
        const b = pin && i + 1 === e ? 0 : i === 0 ? 2 : 1
        this.x[i] += dx * off * a
        this.y[i] += dy * off * a
        this.x[i + 1] -= dx * off * b
        this.y[i + 1] -= dy * off * b
      }
    }
    for (const s of this.sparks) {
      s.vy += 420 * STEP
      s.x += s.vx * STEP
      s.y += s.vy * STEP
      s.life -= STEP * 2
    }
    if (this.sparks.length) this.sparks = this.sparks.filter((s) => s.life > 0)
    return moved
  }

  trace(drop) {
    const { c } = this
    c.beginPath()
    c.moveTo(this.x[0], this.y[0] + drop)
    for (let i = 1; i < N - 1; i++) c.quadraticCurveTo(this.x[i], this.y[i] + drop, (this.x[i] + this.x[i + 1]) / 2, (this.y[i] + this.y[i + 1]) / 2 + drop)
    c.lineTo(this.x[N - 1], this.y[N - 1] + drop)
    c.stroke()
  }

  draw() {
    const { c } = this
    c.clearRect(0, 0, W, H)
    if (this.state === 'none') return
    const dark = matchMedia('(prefers-color-scheme: dark)').matches
    const cord = 'oklch(0.62 0.17 38)'
    c.lineCap = 'round'
    c.lineJoin = 'round'
    c.globalAlpha = dark ? 0.4 : 0.13
    c.strokeStyle = '#000'
    c.lineWidth = 5
    this.trace(4)
    c.globalAlpha = 1
    c.strokeStyle = cord
    c.lineWidth = 4.2
    this.trace(0)
    c.globalAlpha = 0.28
    c.strokeStyle = '#fff'
    c.lineWidth = 1
    this.trace(-1)
    c.globalAlpha = 1
    if (this.state === 'loose' || this.arriving) {
      const e = N - 1
      c.save()
      c.translate(this.x[e], this.y[e])
      c.rotate(Math.atan2(this.y[e] - this.y[e - 2], this.x[e] - this.x[e - 2]))
      c.fillStyle = '#8b8680'
      c.fillRect(13, -2.2, 8, 4.4)
      c.fillStyle = cord
      c.beginPath()
      c.roundRect(-3, -5.5, 17, 11, 3.5)
      c.fill()
      c.globalAlpha = 0.3
      c.fillStyle = '#000'
      c.fillRect(2.5, -5.5, 1.4, 11)
      c.fillRect(6, -5.5, 1.4, 11)
      c.restore()
    }
    // the hole it comes out of
    c.fillStyle = dark ? 'oklch(0.5 0.01 70)' : 'oklch(0.62 0.01 70)'
    c.beginPath()
    c.ellipse(JACK.x, 0, 7, 4.5, 0, 0, Math.PI)
    c.fill()
    for (const s of this.sparks) {
      c.globalAlpha = s.life
      c.fillStyle = s.hot ? 'oklch(0.68 0.2 36)' : 'oklch(0.85 0.15 94)'
      c.beginPath()
      c.arc(s.x, s.y, 1 + s.life * 1.6, 0, 7)
      c.fill()
    }
    c.globalAlpha = 1
  }
}
