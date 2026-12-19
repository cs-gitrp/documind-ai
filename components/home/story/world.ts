/**
 * The tour's 3D world: DocuMind drawn as a plan on a sheet of ruled paper. Everything starts as a pencil outline;
 * a part fills with colour when the story reaches it. No React in here: the story tells it what to light, which
 * route to draw and where to look, and it eases towards that on every frame.
 *
 * Seen from the camera, +x runs down to the right and +z down to the left.
 */

import * as THREE from 'three'
import { LineSegments2 } from 'three/addons/lines/LineSegments2.js'
import { LineSegmentsGeometry } from 'three/addons/lines/LineSegmentsGeometry.js'
import { LineMaterial } from 'three/addons/lines/LineMaterial.js'
import { Line2 } from 'three/addons/lines/Line2.js'
import { LineGeometry } from 'three/addons/lines/LineGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

/** brand: DocuMind at work. evidence: your own words. outside: anything beyond your files. */
export type Tone = 'brand' | 'evidence' | 'outside'
export type Point = [number, number]

export interface View {
  at: Point
  dist: number
  /** degrees above the paper; 90 looks straight down */
  tilt?: number
  /** degrees around it; 0 sees the sheet upright */
  turn?: number
}

const PALETTE = {
  dark: { line: '#efe8dc', lineAlpha: 0.3, paper: '#f3ead9', paperAlpha: 0.022, rule: 0.085, brand: '#f2703f', brandEdge: '#ffb290', evidence: '#e6bf3f', evidenceEdge: '#fff0b3', outside: '#6f97f5', outsideEdge: '#c9d8ff', glow: 0.34, dark: 0.2 },
  light: { line: '#2a2520', lineAlpha: 0.36, paper: '#fffdf8', paperAlpha: 0.9, rule: 0.11, brand: '#e2552b', brandEdge: '#8f2c0f', evidence: '#f2cd45', evidenceEdge: '#86690a', outside: '#5b86ee', outsideEdge: '#1f4197', glow: 0.22, dark: 0.5 },
} as const
type Colors = (typeof PALETTE)[keyof typeof PALETTE]

const SHEET = { x0: -7.8, x1: 6.8, z0: -8.4, z1: 8.2 }
const FOLD = 1.5

/* ── shapes ─────────────────────────────────────────── */

const box = (w: number, h: number, d: number, x = 0, y = h / 2, z = 0) => new THREE.BoxGeometry(w, h, d).translate(x, y, z)

const SHAPES: Record<string, () => THREE.BufferGeometry[]> = {
  // the DocuMind mark, lying on the page: a tile with three lines of text, the middle one highlighted
  core: () => [box(2.5, 0.8, 2.5), box(1.1, 0.09, 0.2, -0.22, 0.86, -0.7), box(1.75, 0.14, 0.42, 0, 0.88, 0), box(0.85, 0.09, 0.2, -0.36, 0.86, 0.7)],
  doc: () => [0, 1, 2, 3].map((i) => box(1.05, 0.06, 1.35, (i % 2) * 0.05, 0.05 + i * 0.17, (i % 2) * -0.05)),
  tile: () => [box(0.62, 0.11, 0.62)],
  you: () => [new THREE.ConeGeometry(0.5, 0.95, 6).translate(0, 0.48, 0), new THREE.IcosahedronGeometry(0.32, 0).translate(0, 1.22, 0)],
  model: () => [new THREE.DodecahedronGeometry(0.78).translate(0, 0.85, 0)],
  check: () => [new THREE.CylinderGeometry(0.72, 0.72, 0.4, 8).translate(0, 0.2, 0), new THREE.CylinderGeometry(0.34, 0.34, 0.3, 8).translate(0, 0.56, 0)],
  globe: () => [new THREE.SphereGeometry(0.85, 10, 7).translate(0, 0.95, 0)],
  app: () => [box(0.9, 0.9, 0.9)],
  folder: () => [box(1.35, 0.5, 1.0), box(0.5, 0.16, 1.0, -0.42, 0.58, 0)],
  book: () => [box(1.15, 0.3, 1.45), box(0.14, 0.4, 1.45, -0.6, 0.2, 0)],
  page: () => [box(0.1, 1.3, 1.0), box(0.06, 0.5, 0.6, 0.12, 0.8, 0)],
  diagram: () => [box(0.42, 0.42, 0.42, 0, 0.21, -0.5), box(0.36, 0.36, 0.36, -0.5, 0.18, 0.45), box(0.36, 0.36, 0.36, 0.5, 0.18, 0.45)],
  table: () => [-0.36, 0, 0.36].flatMap((x) => [-0.36, 0, 0.36].map((z) => box(0.31, 0.12, 0.31, x, 0.06, z))),
  cards: () => [0, 1, 2].map((i) => box(0.9, 0.07, 0.6).rotateY(i * 0.28).translate(0, i * 0.2 + 0.04, 0)),
  sound: () => [0.4, 0.9, 1.3, 0.7, 0.3].map((h, i) => box(0.14, h, 0.14, 0, h / 2, (i - 2) * 0.28)),
  panel: () => [box(0.12, 1.15, 1.0), box(0.9, 0.1, 1.0)],
  phone: () => [box(0.6, 0.12, 1.1), box(0.4, 0.05, 0.75, 0, 0.14, 0)],
}

export interface NodeSpec {
  id: string
  shape: keyof typeof SHAPES
  at: Point
  label?: string
  tone?: Tone
  href?: string
  /** how high the label sits, when not just above the shape */
  lift?: number
  outside?: boolean
}

const TILES: NodeSpec[] = Array.from({ length: 16 }, (_, i) => ({ id: `t${i}`, shape: 'tile' as const, at: [-3.7 + (i % 4) * 0.85, 4.1 + Math.floor(i / 4) * 0.85] as Point, tone: 'evidence' as const }))
const DOCS: NodeSpec[] = Array.from({ length: 6 }, (_, i) => ({ id: `d${i}`, shape: 'doc' as const, at: [-6.1 + (i % 2) * 1.75, -1.6 + Math.floor(i / 2) * 2.0] as Point, ...(i === 2 && { label: 'Your library', href: '/documents' }) }))

export const NODES: NodeSpec[] = [
  { id: 'core', shape: 'core', at: [0, 0], label: 'DocuMind', href: '/chat' },
  ...DOCS,
  ...TILES,
  { id: 'index', shape: 'tile', at: [-2.42, 7.6], label: 'Search index', tone: 'evidence' },
  { id: 'you', shape: 'you', at: [1.2, -6.6], label: 'You', href: '/chat' },
  { id: 'model', shape: 'model', at: [5.1, -2.4], label: 'Language model', href: '/models' },
  { id: 'check', shape: 'check', at: [5.1, 1.1], label: 'Fact checker', href: '/benchmarks' },
  { id: 'coll', shape: 'folder', at: [-3.0, -5.2], label: 'Collections', href: '/collections' },
  { id: 'note', shape: 'book', at: [-5.2, -5.2], label: 'Notebook', href: '/notebook' },
  { id: 'page', shape: 'page', at: [1.1, 4.4], label: 'Pages', href: '/chat' },
  { id: 'diagram', shape: 'diagram', at: [3.1, 4.4], label: 'Diagrams', href: '/chat' },
  { id: 'table', shape: 'table', at: [5.1, 4.4], label: 'Tables', href: '/chat' },
  { id: 'cards', shape: 'cards', at: [1.1, 6.6], label: 'Flashcards', href: '/documents' },
  { id: 'sound', shape: 'sound', at: [3.1, 6.6], label: 'Audio overview', lift: -0.9, href: '/documents' },
  { id: 'web', shape: 'globe', at: [9.6, -2.4], label: 'The web', tone: 'outside', outside: true },
  { id: 'notion', shape: 'app', at: [9.6, 0.6], label: 'Notion', tone: 'outside', href: '/connectors', outside: true },
  { id: 'linear', shape: 'app', at: [9.6, 2.3], label: 'Linear and Jira', tone: 'outside', href: '/connectors', outside: true },
  { id: 'calendar', shape: 'app', at: [9.6, 4.0], label: 'Calendar', tone: 'outside', href: '/connectors', outside: true },
  { id: 'github', shape: 'app', at: [9.6, 5.7], label: 'GitHub', tone: 'outside', href: '/connectors', outside: true },
  { id: 'ext', shape: 'panel', at: [1.6, -10.6], label: 'Browser extension', tone: 'outside', href: '/connectors', outside: true },
  { id: 'phone', shape: 'phone', at: [4.8, -10.6], label: 'Telegram', tone: 'outside', href: '/connectors', outside: true },
  { id: 'claude', shape: 'app', at: [7.9, -10.6], label: 'Claude, Cursor, VS Code', tone: 'outside', href: '/connectors', outside: true },
]

const ZONES: { id: string; label: string; x0: number; x1: number; z0: number; z1: number; at: Point; outside?: boolean }[] = [
  { id: 'library', label: 'Library', x0: -7.0, x1: -3.4, z0: -2.7, z1: 3.5, at: [-7.0, 3.5] },
  { id: 'passages', label: 'Passages', x0: -4.3, x1: -0.55, z0: 3.6, z1: 7.2, at: [-4.3, 7.2] },
  { id: 'kept', label: 'Kept', x0: -6.2, x1: -2.0, z0: -6.2, z1: -4.2, at: [-6.2, -6.2] },
  { id: 'studio', label: 'Studio', x0: 0.2, x1: 6.0, z0: 3.4, z1: 7.5, at: [6.0, 7.5] },
  { id: 'outside', label: 'Outside your files', x0: 8.6, x1: 10.7, z0: -3.7, z1: 6.6, at: [10.7, 6.6], outside: true },
  { id: 'anywhere', label: 'Wherever you work', x0: 0.5, x1: 9.0, z0: -11.7, z1: -9.6, at: [9.0, -11.7], outside: true },
]

const MAJOR = new Set(['core', 'd2', 'note', 'web', 'github', 'ext'])

/* ── shaders ────────────────────────────────────────── */

const FILL_VS = `varying vec3 vN; varying float vH; uniform float uTop;
void main(){ vN = normalize(mat3(modelMatrix)*normal); vH = clamp(position.y/uTop,0.,1.); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }`
const FILL_FS = `varying vec3 vN; varying float vH; uniform vec3 uColor; uniform float uLit; uniform float uDark;
void main(){ float up = max(vN.y,0.); float side = max(vN.x,0.); float s = mix(uDark, 1.0, up) + side*.14; s *= mix(.78,1.,vH);
  vec3 c = uColor*s; gl_FragColor = vec4(c, uLit*.96); if(gl_FragColor.a < .01) discard;
  #include <colorspace_fragment>
}`

const SHEET_VS = `varying vec2 vP; void main(){ vec4 w = modelMatrix*vec4(position,1.); vP = w.xz; gl_Position = projectionMatrix*viewMatrix*w; }`
const SHEET_FS = `varying vec2 vP; uniform vec3 uLine; uniform vec3 uPaper; uniform vec3 uMargin; uniform vec3 uHi; uniform float uRule; uniform float uPaperA; uniform float uShow; uniform float uScan; uniform vec2 uMouse; uniform vec4 uBox; uniform float uFold;
float ln(float v, float w){ float f = abs(fract(v-.5)-.5)/fwidth(v); return 1.-smoothstep(w-.5,w+.5,f); }
float at(float v, float w){ float f = abs(v)/fwidth(v); return 1.-smoothstep(w-.5,w+.5,f); }
void main(){
  float cut = (vP.x-uBox.y)+(uBox.z-vP.y)+uFold; if(cut>0.) discard;
  float grow = uShow*1.25; float d = (vP.y-uBox.z)/(uBox.w-uBox.z); if(d>grow) discard;
  float near = exp(-dot(vP-uMouse,vP-uMouse)/7.);
  float rule = ln(vP.y, .55)*(uRule+near*.22);
  float edge = max(max(at(vP.x-uBox.x-.02,1.),at(uBox.y-vP.x-.02,1.)),max(at(vP.y-uBox.z-.02,1.),at(uBox.w-vP.y-.02,1.)));
  edge = max(edge, at(cut+.02,1.)); edge = max(edge, at(cut+uFold*.0+.02,1.));
  float margin = at(vP.x+7.25,.8);
  float scan = exp(-pow((vP.y-uScan)*1.1,2.)) * step(uBox.z,uScan);
  vec3 c = uPaper; float a = uPaperA + near*uPaperA*.6;
  c = mix(c,uLine,rule); a = max(a, rule);
  c = mix(c,uMargin,margin*.7); a = max(a, margin*.5);
  c = mix(c,uLine,edge); a = max(a, edge*.34);
  c = mix(c,uHi,scan*.55); a = max(a, scan*.3);
  float lead = smoothstep(.06,.0,abs(d-grow))*step(uShow,.99); c = mix(c,uHi,lead); a = max(a,lead*.6);
  gl_FragColor = vec4(c,a);
  #include <colorspace_fragment>
}`

const GLOW_VS = `varying vec2 vU; void main(){ vU = uv-.5; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }`
const GLOW_FS = `varying vec2 vU; uniform vec3 uColor; uniform float uA; void main(){ float d = length(vU)*2.; float a = pow(max(0.,1.-d),2.2)*uA; gl_FragColor = vec4(uColor,a);
  #include <colorspace_fragment>
}`
const WALL_VS = `varying float vH; varying vec2 vQ; void main(){ vH = uv.y; vQ = position.xz; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }`
const WALL_FS = `varying float vH; uniform vec3 uColor; uniform float uA; void main(){ float l = 1.-smoothstep(0.,.03,abs(vH-.985)); gl_FragColor = vec4(uColor, uA*((1.-vH)*.28 + l*.8));
  #include <colorspace_fragment>
}`

/* ── engine ─────────────────────────────────────────── */

interface NodeRT {
  spec: NodeSpec
  group: THREE.Group
  edges: LineSegments2
  edgeMat: LineMaterial
  fillMat: THREE.ShaderMaterial
  glowMat: THREE.ShaderMaterial
  mesh: THREE.Mesh
  top: number
  lit: number
  target: number
  tone: Tone
  color: THREE.Color
  y: number
  yTarget: number
  rise: number
  riseAt: number
  el?: HTMLDivElement
  tag?: HTMLSpanElement
}

interface RouteRT {
  line: Line2
  halo: Line2
  mat: LineMaterial
  haloMat: LineMaterial
  len: number
  p: number
  alpha: number
  dying: boolean
  pulse: THREE.Mesh
  curve: THREE.CurvePath<THREE.Vector3>
  t: number
  tone: Tone
  speed: number
}

interface CourierRT {
  mesh: THREE.Mesh
  curve: THREE.QuadraticBezierCurve3
  t: number
  wait: number
  spin: number
}

const damp = (a: number, b: number, k: number, dt: number) => a + (b - a) * (1 - Math.exp(-k * dt))
const rad = (d: number) => (d * Math.PI) / 180

function roundedPath(points: Point[], r = 0.55, y = 0.04) {
  const v = points.map(([x, z]) => new THREE.Vector3(x, y, z))
  const path = new THREE.CurvePath<THREE.Vector3>()
  let from = v[0]
  for (let i = 1; i < v.length; i++) {
    if (i === v.length - 1) {
      path.add(new THREE.LineCurve3(from, v[i]))
      break
    }
    const a = v[i].clone().add(v[i - 1].clone().sub(v[i]).setLength(Math.min(r, v[i].distanceTo(v[i - 1]) / 2)))
    const b = v[i].clone().add(v[i + 1].clone().sub(v[i]).setLength(Math.min(r, v[i].distanceTo(v[i + 1]) / 2)))
    path.add(new THREE.LineCurve3(from, a))
    path.add(new THREE.QuadraticBezierCurve3(a, v[i], b))
    from = b
  }
  return path
}

export class World {
  private renderer: THREE.WebGLRenderer
  private scene = new THREE.Scene()
  private camera = new THREE.PerspectiveCamera(22, 1, 1, 200)
  private nodes = new Map<string, NodeRT>()
  private zones: { spec: (typeof ZONES)[number]; line: LineSegments2; mat: LineMaterial; el: HTMLDivElement; alpha: number; target: number }[] = []
  private routes: RouteRT[] = []
  private couriers: CourierRT[] = []
  private sheet: THREE.Mesh
  private sheetMat: THREE.ShaderMaterial
  private wall: THREE.Mesh
  private wallMat: THREE.ShaderMaterial
  private mats: LineMaterial[] = []
  private colors: Colors = PALETTE.dark
  private w = 1
  private h = 1
  private raf = 0
  private last = 0
  private running = false
  private clock = 0
  private born = -1
  private view = { x: 0, z: 0, dist: 44, tilt: 88, turn: 0 }
  private goal = { x: 0, z: 0, dist: 44, tilt: 88, turn: 0 }
  private offset = { x: 0, y: 0 }
  private offsetGoal = { x: 0, y: 0 }
  private mouse = { x: 0, y: 0, sx: 0, sy: 0, on: false }
  private ray = new THREE.Raycaster()
  private floor = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0)
  private hovered: string | null = null
  private privacy = 0
  private privacyGoal = 0
  private scanT = -1
  private showNames = false
  private breathing = false
  private unlisten: () => void
  /** share of full resolution; drops by itself when the graphics card can't keep up */
  private quality = 1
  private slow = 0
  private frames = 0

  constructor(
    private canvas: HTMLCanvasElement,
    private labels: HTMLElement,
    private opts: { reduced: boolean; onPick?: (href: string) => void },
  ) {
    this.renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'high-performance' })
    this.renderer.setClearAlpha(0)

    this.sheetMat = new THREE.ShaderMaterial({
      vertexShader: SHEET_VS,
      fragmentShader: SHEET_FS,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      uniforms: {
        uLine: { value: new THREE.Color() }, uPaper: { value: new THREE.Color() }, uMargin: { value: new THREE.Color() }, uHi: { value: new THREE.Color() },
        uRule: { value: 0.1 }, uPaperA: { value: 0.05 }, uShow: { value: 0 }, uScan: { value: -99 }, uMouse: { value: new THREE.Vector2(99, 99) },
        uBox: { value: new THREE.Vector4(SHEET.x0, SHEET.x1, SHEET.z0, SHEET.z1) }, uFold: { value: FOLD },
      },
    })
    const geo = new THREE.PlaneGeometry(SHEET.x1 - SHEET.x0, SHEET.z1 - SHEET.z0).rotateX(-Math.PI / 2).translate((SHEET.x0 + SHEET.x1) / 2, -0.01, (SHEET.z0 + SHEET.z1) / 2)
    this.sheet = new THREE.Mesh(geo, this.sheetMat)
    this.sheet.renderOrder = -2
    this.scene.add(this.sheet)

    this.wallMat = new THREE.ShaderMaterial({ vertexShader: WALL_VS, fragmentShader: WALL_FS, transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { uColor: { value: new THREE.Color() }, uA: { value: 0 } } })
    const wallGeo = new THREE.CylinderGeometry(1, 1, 1, 4, 1, true).rotateY(Math.PI / 4).scale((SHEET.x1 - SHEET.x0) / Math.SQRT2, 2.2, (SHEET.z1 - SHEET.z0) / Math.SQRT2).translate((SHEET.x0 + SHEET.x1) / 2, 1.1, (SHEET.z0 + SHEET.z1) / 2)
    this.wall = new THREE.Mesh(wallGeo, this.wallMat)
    this.wall.renderOrder = 5
    this.wall.visible = false
    this.scene.add(this.wall)

    ZONES.forEach((z) => this.addZone(z))
    NODES.forEach((n) => this.addNode(n))

    const onMove = (e: PointerEvent) => {
      const r = this.canvas.getBoundingClientRect()
      this.mouse.x = ((e.clientX - r.left) / r.width) * 2 - 1
      this.mouse.y = -((e.clientY - r.top) / r.height) * 2 + 1
      this.mouse.on = e.pointerType === 'mouse' && Math.abs(this.mouse.x) <= 1 && Math.abs(this.mouse.y) <= 1
    }
    const onClick = () => {
      const href = this.hovered && this.nodes.get(this.hovered)?.spec.href
      if (href) this.opts.onPick?.(href)
    }
    window.addEventListener('pointermove', onMove, { passive: true })
    canvas.addEventListener('click', onClick)
    this.unlisten = () => {
      window.removeEventListener('pointermove', onMove)
      canvas.removeEventListener('click', onClick)
    }
  }

  /* building */

  private lineMat(width: number) {
    const m = new LineMaterial({ color: 0xffffff, linewidth: width, transparent: true, opacity: 0, depthWrite: false })
    this.mats.push(m)
    return m
  }

  private addZone(spec: (typeof ZONES)[number]) {
    const { x0, x1, z0, z1 } = spec
    const pos: number[] = []
    const dash = (ax: number, az: number, bx: number, bz: number) => {
      const len = Math.hypot(bx - ax, bz - az)
      const n = Math.round(len / 0.34)
      for (let i = 0; i < n; i++) {
        const a = i / n
        const b = (i + 0.5) / n
        pos.push(ax + (bx - ax) * a, 0.005, az + (bz - az) * a, ax + (bx - ax) * b, 0.005, az + (bz - az) * b)
      }
    }
    dash(x0, z0, x1, z0)
    dash(x1, z0, x1, z1)
    dash(x1, z1, x0, z1)
    dash(x0, z1, x0, z0)
    const mat = this.lineMat(1)
    const line = new LineSegments2(new LineSegmentsGeometry().setPositions(pos), mat)
    line.renderOrder = -1
    this.scene.add(line)
    const el = document.createElement('div')
    el.className = 'w-zone'
    el.textContent = spec.label
    this.labels.appendChild(el)
    this.zones.push({ spec, line, mat, el, alpha: 0, target: 0.5 })
  }

  private addNode(spec: NodeSpec) {
    const parts = SHAPES[spec.shape]().map((g) => {
      const n = g.index ? g.toNonIndexed() : g
      n.deleteAttribute('uv')
      n.computeVertexNormals()
      return n
    })
    const pos: number[] = []
    parts.forEach((g) => pos.push(...(new THREE.EdgesGeometry(g, spec.shape === 'globe' ? 1 : 18).attributes.position.array as unknown as number[])))
    const solid = mergeGeometries(parts)
    solid.computeBoundingBox()
    const top = solid.boundingBox!.max.y
    const edgeMat = this.lineMat(1.1)
    const edges = new LineSegments2(new LineSegmentsGeometry().setPositions(pos), edgeMat)
    const fillMat = new THREE.ShaderMaterial({ vertexShader: FILL_VS, fragmentShader: FILL_FS, transparent: true, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1, uniforms: { uColor: { value: new THREE.Color() }, uLit: { value: 0 }, uTop: { value: top }, uDark: { value: 0.4 } } })
    const mesh = new THREE.Mesh(solid, fillMat)
    mesh.userData.id = spec.id
    const size = spec.shape === 'core' ? 7 : spec.shape === 'tile' ? 1.5 : 3.4
    const glowMat = new THREE.ShaderMaterial({ vertexShader: GLOW_VS, fragmentShader: GLOW_FS, transparent: true, depthWrite: false, uniforms: { uColor: { value: new THREE.Color() }, uA: { value: 0 } } })
    const glow = new THREE.Mesh(new THREE.PlaneGeometry(size, size).rotateX(-Math.PI / 2).translate(0, 0.01, 0), glowMat)
    glow.renderOrder = -1
    const group = new THREE.Group()
    group.position.set(spec.at[0], 0, spec.at[1])
    group.add(glow, mesh, edges)
    this.scene.add(group)

    const rt: NodeRT = { spec, group, edges, edgeMat, fillMat, glowMat, mesh, top, lit: 0, target: 0, tone: spec.tone ?? 'brand', color: new THREE.Color(), y: 0, yTarget: 0, rise: 0, riseAt: 0.35 + Math.hypot(spec.at[0], spec.at[1]) * 0.07 }
    if (spec.label) {
      const el = document.createElement('div')
      el.className = 'w-label'
      const dot = document.createElement('i')
      const name = document.createElement('b')
      name.textContent = spec.label
      const tag = document.createElement('span')
      el.append(dot, name, tag)
      this.labels.appendChild(el)
      rt.el = el
      rt.tag = tag
    }
    this.nodes.set(spec.id, rt)
  }

  /* what the story calls */

  setTheme(theme: 'light' | 'dark') {
    const c = (this.colors = PALETTE[theme])
    const u = this.sheetMat.uniforms
    u.uLine.value.set(c.line)
    u.uPaper.value.set(c.paper)
    u.uMargin.value.set(c.brand)
    u.uHi.value.set(c.evidence)
    u.uRule.value = c.rule
    u.uPaperA.value = c.paperAlpha
    this.wallMat.uniforms.uColor.value.set(c.brand)
    this.routes.forEach((r) => this.paintRoute(r))
    this.nodes.forEach((n) => {
      n.fillMat.uniforms.uDark.value = c.dark
    })
  }

  resize(w: number, h: number) {
    this.w = Math.max(1, w)
    this.h = Math.max(1, h)
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, w < 700 ? 1.5 : 1.75) * this.quality)
    this.renderer.setSize(this.w, this.h, false)
    this.camera.aspect = this.w / this.h
    this.mats.forEach((m) => m.resolution.set(this.w, this.h))
  }

  /** Moves the picture within the canvas, as a share of it: room for the words beside or under it. */
  setOffset(x: number, y: number) {
    this.offsetGoal = { x, y }
  }

  look(v: View, instant = false) {
    this.goal = { x: v.at[0], z: v.at[1], dist: v.dist, tilt: v.tilt ?? 33, turn: v.turn ?? 45 }
    if (instant) this.view = { ...this.goal }
  }

  /** Everything back to a pencil drawing. */
  clear(keep: string[] = []) {
    this.nodes.forEach((n) => {
      if (!keep.includes(n.spec.id)) n.target = 0
      n.yTarget = 0
      n.tone = n.spec.tone ?? 'brand'
      if (n.tag) n.tag.textContent = ''
    })
    this.routes.forEach((r) => (r.dying = true))
    this.couriers.forEach((c) => this.drop(c.mesh))
    this.couriers = []
    this.privacyGoal = 0
    this.showNames = false
    this.breathing = false
    this.zones.forEach((z) => (z.target = 0.5))
  }

  light(ids: string[], tone?: Tone) {
    ids.forEach((id) => {
      const n = this.nodes.get(id)
      if (!n) return
      n.target = 1
      if (tone) n.tone = tone
    })
  }

  unlight(ids: string[]) {
    ids.forEach((id) => {
      const n = this.nodes.get(id)
      if (n) n.target = 0
    })
  }

  lift(ids: string[], y: number) {
    ids.forEach((id) => {
      const n = this.nodes.get(id)
      if (n) n.yTarget = y
    })
  }

  tag(id: string, text: string) {
    const n = this.nodes.get(id)
    if (n?.tag) n.tag.textContent = text
  }

  /** Every part lit and named: the map at the end. */
  showAll() {
    this.nodes.forEach((n) => (n.target = 1))
    this.showNames = true
    this.breathing = true
  }

  private at(p: Point | string): Point {
    return typeof p === 'string' ? (this.nodes.get(p)?.spec.at ?? [0, 0]) : p
  }

  route(points: (Point | string)[], tone: Tone = 'brand', speed = 1) {
    const curve = roundedPath(points.map((p) => this.at(p)))
    const pts = curve.getSpacedPoints(Math.max(24, Math.round(curve.getLength() * 8)))
    const flat = pts.flatMap((p) => [p.x, p.y, p.z])
    const make = (width: number) => {
      const mat = this.lineMat(width)
      mat.dashed = true
      mat.dashScale = 1
      mat.resolution.set(this.w, this.h)
      const line = new Line2(new LineGeometry().setPositions(flat), mat)
      line.computeLineDistances()
      this.scene.add(line)
      return { line, mat }
    }
    const a = make(2.4)
    const b = make(11)
    const pulse = new THREE.Mesh(new THREE.SphereGeometry(0.075, 10, 8), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0 }))
    this.scene.add(pulse)
    const r: RouteRT = { line: a.line, mat: a.mat, halo: b.line, haloMat: b.mat, len: curve.getLength(), p: this.opts.reduced ? 1 : 0, alpha: 1, dying: false, pulse, curve, t: 0, tone, speed }
    this.paintRoute(r)
    this.routes.push(r)
  }

  private paintRoute(r: RouteRT) {
    const c = this.colors
    r.mat.color.set(c[r.tone])
    r.haloMat.color.set(c[r.tone])
    ;(r.pulse.material as THREE.MeshBasicMaterial).color.set(c[`${r.tone}Edge`])
  }

  /** Small sheets of paper flying from one part to another. */
  send(from: Point | string, to: Point | string, count = 1, tone: Tone = 'evidence', gap = 0.16) {
    if (this.opts.reduced) return
    const [ax, az] = this.at(from)
    const [bx, bz] = this.at(to)
    for (let i = 0; i < count; i++) {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.05, 0.64), new THREE.MeshBasicMaterial({ color: this.colors[tone], transparent: true, opacity: 0 }))
      const j = () => (Math.random() - 0.5) * 0.9
      const curve = new THREE.QuadraticBezierCurve3(new THREE.Vector3(ax + j() * 0.4, 0.6, az + j() * 0.4), new THREE.Vector3((ax + bx) / 2 + j(), 3.4 + Math.random(), (az + bz) / 2 + j()), new THREE.Vector3(bx + j() * 0.4, 0.4, bz + j() * 0.4))
      this.scene.add(mesh)
      this.couriers.push({ mesh, curve, t: 0, wait: i * gap, spin: Math.random() * 4 - 2 })
    }
  }

  /** A highlighter's light passing down the sheet. */
  scan() {
    if (!this.opts.reduced) this.scanT = 0
  }

  /** Walls around the sheet; everything outside goes quiet. */
  seal(on: boolean) {
    this.privacyGoal = on ? 1 : 0
  }

  start() {
    if (this.running) return
    this.running = true
    this.last = performance.now()
    if (this.born < 0) this.born = this.clock
    const tick = (now: number) => {
      if (!this.running) return
      this.raf = requestAnimationFrame(tick)
      const dt = Math.min(0.05, (now - this.last) / 1000)
      this.pace((now - this.last) / 1000)
      this.last = now
      this.frame(dt)
    }
    this.raf = requestAnimationFrame(tick)
  }

  /** Over each second and a half of drawing: if too many frames came late, draw fewer pixels. */
  private pace(gap: number) {
    if (gap > 0.25) return // the tab was away
    this.frames++
    if (gap > 0.03) this.slow++
    if (this.frames < 60) return
    if (this.slow > 24 && this.quality > 0.5) {
      this.quality = Math.max(0.5, this.quality - 0.2)
      this.resize(this.w, this.h)
    }
    this.frames = this.slow = 0
  }

  stop() {
    this.running = false
    cancelAnimationFrame(this.raf)
  }

  private drop(o: THREE.Object3D) {
    this.scene.remove(o)
    const m = o as THREE.Mesh
    m.geometry?.dispose()
    ;(m.material as THREE.Material)?.dispose?.()
  }

  dispose() {
    this.stop()
    this.unlisten()
    this.scene.traverse((o) => {
      const m = o as THREE.Mesh
      m.geometry?.dispose?.()
      ;(m.material as THREE.Material | undefined)?.dispose?.()
    })
    this.labels.replaceChildren()
    this.renderer.dispose()
  }

  /* one frame */

  private tmp = new THREE.Vector3()
  private tmp2 = new THREE.Vector3()

  private frame(dt: number) {
    this.clock += dt
    const still = this.opts.reduced
    const age = still ? 99 : this.clock - this.born
    const c = this.colors
    const k = still ? 60 : 3.2

    // the sheet unrolls, then the drawing rises off it
    this.sheetMat.uniforms.uShow.value = Math.min(1, age / 1.1)

    // camera
    const v = this.view
    const g = this.goal
    v.x = damp(v.x, g.x, k * 0.8, dt)
    v.z = damp(v.z, g.z, k * 0.8, dt)
    v.dist = damp(v.dist, g.dist, k * 0.8, dt)
    v.tilt = damp(v.tilt, g.tilt, k, dt)
    v.turn = damp(v.turn, g.turn, k, dt)
    this.offset.x = damp(this.offset.x, this.offsetGoal.x, k, dt)
    this.offset.y = damp(this.offset.y, this.offsetGoal.y, k, dt)
    this.mouse.sx = damp(this.mouse.sx, this.mouse.on ? this.mouse.x : 0, 3, dt)
    this.mouse.sy = damp(this.mouse.sy, this.mouse.on ? this.mouse.y : 0, 3, dt)
    const flat = Math.min(1, Math.max(0, (90 - v.tilt) / 45))
    const az = rad(v.turn + (still ? 0 : this.mouse.sx * 4 * flat))
    const el = rad(Math.min(89.5, v.tilt - (still ? 0 : this.mouse.sy * 2.5 * flat)))
    const dist = v.dist * Math.max(1, 1.5 / this.camera.aspect)
    this.camera.position.set(v.x + dist * Math.cos(el) * Math.sin(az), dist * Math.sin(el), v.z + dist * Math.cos(el) * Math.cos(az))
    this.camera.up.set(0, 1, 0)
    this.camera.lookAt(v.x, 0, v.z)
    this.camera.setViewOffset(this.w, this.h, -this.offset.x * this.w, -this.offset.y * this.h, this.w, this.h)
    this.camera.updateMatrixWorld()

    // pointer: a soft light on the paper, and the part under it
    if (this.mouse.on) {
      this.ray.setFromCamera(new THREE.Vector2(this.mouse.x, this.mouse.y), this.camera)
      if (this.ray.ray.intersectPlane(this.floor, this.tmp)) (this.sheetMat.uniforms.uMouse.value as THREE.Vector2).set(this.tmp.x, this.tmp.z)
      const hits = this.ray.intersectObjects([...this.nodes.values()].map((n) => n.mesh), false)
      const id = hits.map((h) => h.object.userData.id as string).find((i) => this.nodes.get(i)?.spec.label) ?? null
      if (id !== this.hovered) {
        this.hovered = id
        this.canvas.style.cursor = id && this.nodes.get(id)?.spec.href ? 'pointer' : ''
      }
    } else {
      ;(this.sheetMat.uniforms.uMouse.value as THREE.Vector2).set(99, 99)
      this.hovered = null
    }

    // highlighter sweep
    if (this.scanT >= 0) {
      this.scanT += dt / 1.5
      this.sheetMat.uniforms.uScan.value = this.scanT > 1 ? -99 : SHEET.z0 + (SHEET.z1 - SHEET.z0) * this.scanT
      if (this.scanT > 1) this.scanT = -1
    }

    // walls
    this.privacy = damp(this.privacy, this.privacyGoal, 3, dt)
    this.wall.visible = this.privacy > 0.01
    this.wall.scale.y = Math.max(0.001, this.privacy)
    this.wallMat.uniforms.uA.value = this.privacy

    this.camera.getWorldDirection(this.tmp2)
    this.nodes.forEach((n) => this.drawNode(n, dt, age, c))
    this.zones.forEach((z) => {
      const quiet = z.spec.outside ? 1 - this.privacy * 0.85 : 1
      z.alpha = damp(z.alpha, age > 0.9 ? z.target * quiet : 0, 3, dt)
      z.mat.color.set(c.line)
      z.mat.opacity = z.alpha * 0.5
      this.place(z.el, z.spec.at[0], 0, z.spec.at[1], Math.min(1, z.alpha * 1.5) * flat)
    })

    // routes
    this.routes = this.routes.filter((r) => {
      r.p = Math.min(1, r.p + (dt * 9 * r.speed) / Math.max(4, r.len))
      const e = 1 - Math.pow(1 - r.p, 2)
      ;[r.mat, r.haloMat].forEach((m) => {
        m.dashSize = Math.max(0.0001, r.len * e * 1.02)
        m.gapSize = r.len * 3
      })
      r.alpha = damp(r.alpha, r.dying ? 0 : 1, 5, dt)
      r.mat.opacity = r.alpha
      r.haloMat.opacity = r.alpha * 0.13
      r.t = (r.t + (dt * 4.2) / r.len) % 1
      const pm = r.pulse.material as THREE.MeshBasicMaterial
      pm.opacity = r.p >= 1 && !still ? r.alpha : 0
      if (r.p >= 1) r.pulse.position.copy(r.curve.getPointAt(r.t)).setY(0.1)
      if (r.dying && r.alpha < 0.02) {
        this.drop(r.line)
        this.drop(r.halo)
        this.drop(r.pulse)
        this.mats = this.mats.filter((m) => m !== r.mat && m !== r.haloMat)
        return false
      }
      return true
    })

    // paper in flight
    this.couriers = this.couriers.filter((q) => {
      if ((q.wait -= dt) > 0) return true
      q.t += dt / 1.15
      const t = Math.min(1, q.t)
      const e = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2
      q.mesh.position.copy(q.curve.getPoint(e))
      q.mesh.rotation.set(Math.sin(e * Math.PI) * 0.5, q.spin * (1 - e), Math.sin(e * Math.PI) * 0.35)
      ;(q.mesh.material as THREE.MeshBasicMaterial).opacity = Math.min(1, Math.sin(Math.min(1, t) * Math.PI) * 2.4)
      if (q.t >= 1) {
        this.drop(q.mesh)
        return false
      }
      return true
    })

    this.renderer.render(this.scene, this.camera)
  }

  private edgeColor = new THREE.Color()
  private lineColor = new THREE.Color()

  private drawNode(n: NodeRT, dt: number, age: number, c: Colors) {
    const still = this.opts.reduced
    const hover = this.hovered === n.spec.id
    const quiet = n.spec.outside ? 1 - this.privacy * 0.85 : 1
    n.rise = damp(n.rise, age > n.riseAt ? 1 : 0, 4.5, dt)
    n.lit = damp(n.lit, hover ? Math.max(0.75, n.target) : n.target, still ? 60 : 5, dt)
    n.y = damp(n.y, n.yTarget, 4, dt)
    const bob = n.yTarget > 0 && !still ? Math.sin(this.clock * 2 + n.spec.at[0]) * 0.05 : 0
    n.group.position.y = n.y + bob
    n.group.scale.set(1, Math.max(0.001, n.rise), 1)
    // a small hop as it lights
    const hop = Math.sin(Math.min(1, Math.max(0, n.lit)) * Math.PI) * 0.12
    n.mesh.position.y = hop
    n.edges.position.y = hop
    if (n.spec.shape === 'model' && !still) {
      n.mesh.rotation.y += dt * (0.15 + n.lit * 0.9)
      n.edges.rotation.y = n.mesh.rotation.y
    }
    n.color.set(c[n.tone])
    const alpha = n.lit * quiet
    n.fillMat.uniforms.uLit.value = alpha
    ;(n.fillMat.uniforms.uColor.value as THREE.Color).copy(n.color)
    n.fillMat.depthWrite = alpha > 0.5
    n.mesh.visible = alpha > 0.01 || hover
    const pulse = n.spec.id === 'core' && !still ? 0.85 + Math.sin(this.clock * 1.7) * 0.15 : 1
    ;(n.glowMat.uniforms.uColor.value as THREE.Color).copy(n.color)
    n.glowMat.uniforms.uA.value = alpha * c.glow * pulse * (n.y > 0.2 ? 0.4 : 1)
    this.lineColor.set(c.line)
    this.edgeColor.set(c[`${n.tone}Edge`])
    n.edgeMat.color.copy(this.lineColor).lerp(this.edgeColor, n.lit)
    n.edgeMat.opacity = n.rise * quiet * (c.lineAlpha + (0.95 - c.lineAlpha) * n.lit)
    n.edgeMat.linewidth = 1.1 + n.lit * 0.35
    if (n.el) {
      // on a phone the map has room for a few names only
      const named = hover || (this.showNames ? this.w >= 700 || MAJOR.has(n.spec.id) : n.target > 0.5)
      const tilt = Math.min(1, Math.max(0, (80 - this.view.tilt) / 25))
      this.place(n.el, n.spec.at[0], n.y + (n.spec.lift ?? n.top + 0.35), n.spec.at[1], named ? Math.min(1, n.lit * 1.4) * quiet * tilt : 0)
      n.el.dataset.tone = n.tone
    }
  }

  private place(el: HTMLElement, x: number, y: number, z: number, alpha: number) {
    const o = alpha < 0.02 ? 0 : alpha
    if (o === 0) {
      if (el.style.opacity !== '0') el.style.opacity = '0'
      return
    }
    const p = this.tmp.set(x, y, z).project(this.camera)
    el.style.opacity = o.toFixed(2)
    el.style.transform = `translate3d(${(((p.x + 1) / 2) * this.w).toFixed(1)}px, ${(((1 - p.y) / 2) * this.h).toFixed(1)}px, 0) translate(-50%, -100%)`
  }
}
