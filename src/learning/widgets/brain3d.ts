/**
 * A small WebGL viewer for the 3D brain of the brainmap `deep` view.
 *
 * No library: three.js would be one download far over the per-response
 * budget, and the model is only fourteen coloured parts. The mesh comes as small
 * gzipped pieces (scripts/build-brain3d.mjs), joined and inflated here.
 *
 * Models: lobes and cerebellum from "Brain Diagram" by Aeceus, CC BY 4.0;
 * the structures inside from BodyParts3D, (c) DBCLS, CC BY 4.0 (both credited
 * under the canvas).
 */

export interface Parts {
  /** region ids the lesson lists: only these can be picked; the rest stay faint */
  listed: string[]
  /** id -> name shown on the model (none in a quiz) */
  labels: Record<string, string>
}

export interface Viewer {
  explode(on: boolean): void
  select(id: string | null): void
  destroy(): void
}

interface Meta {
  min: number[]
  span: number
  pieces: number
  parts: { id: string; v: number; t: number; c: number[] }[]
}

interface Mesh {
  id: string
  buf: WebGLBuffer
  ibuf: WebGLBuffer
  count: number
  c: number[]
  ex: number[]
  rgb: number[]
}

const BASE = '/models/brain3d/v2/'

/** Part colours: the same tones as the 2D deep view. */
const TONE: Record<string, string> = {
  frontal: '#5b8fe8',
  parietal: '#f0b840',
  occipital: '#62b878',
  temporal: '#a27fd8',
  cerebellum: '#e07a68',
  'corpus-callosum': '#ecd3a0',
  thalamus: '#7584e6',
  hypothalamus: '#f29a4c',
  pituitary: '#e8c14a',
  amygdala: '#e2586c',
  hippocampus: '#b56ccf',
  midbrain: '#45b3a3',
  pons: '#62ace6',
  medulla: '#9a8ae0',
}

/** Where each part goes when pulled apart (model units; x is back, y up). */
const OUT: Record<string, number[]> = {
  frontal: [-0.6, 0.2, 0.15],
  parietal: [0.1, 0.55, 0.15],
  occipital: [0.72, 0.1, 0.15],
  temporal: [-0.34, -0.5, 0.35],
  cerebellum: [0.5, -0.5, 0.1],
  'corpus-callosum': [0.0, 0.3, 0],
  thalamus: [0.24, 0.08, 0],
  hypothalamus: [-0.3, 0.1, 0],
  pituitary: [-0.46, -0.1, 0],
  amygdala: [-0.42, -0.26, 0],
  hippocampus: [0.1, -0.3, 0],
  midbrain: [-0.1, -0.16, 0],
  pons: [-0.1, -0.36, 0],
  medulla: [0.04, -0.52, 0],
}

const hex = (h: string) =>
  [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255)

/** One download, with a deadline and a few tries: some networks drop long transfers. */
async function piece(url: string, tries = 4): Promise<Blob> {
  let err: unknown
  for (let k = 0; k < tries; k++) {
    const ac = new AbortController()
    const timer = setTimeout(() => ac.abort(), 12000)
    try {
      const r = await fetch(url, { signal: ac.signal })
      if (!r.ok) throw new Error(String(r.status))
      return await r.blob()
    } catch (e) {
      err = e
      await new Promise((ok) => setTimeout(ok, 400 * (k + 1)))
    } finally {
      clearTimeout(timer)
    }
  }
  throw err
}

async function load(): Promise<{ meta: Meta; data: ArrayBuffer }> {
  const meta: Meta = await (await fetch(`${BASE}brain.json`)).json()
  // Few at a time: a burst of parallel streams is what some links choke on.
  const pieces: Blob[] = new Array(meta.pieces)
  let next = 0
  await Promise.all(
    Array.from({ length: 3 }, async () => {
      while (next < meta.pieces) {
        const i = next++
        pieces[i] = await piece(`${BASE}brain-${i}.bin`)
      }
    }),
  )
  const stream = new Blob(pieces)
    .stream()
    .pipeThrough(new DecompressionStream('gzip'))
  return { meta, data: await new Response(stream).arrayBuffer() }
}

/** Decode one part: positions, shade, indices; then smooth normals. */
function decode(meta: Meta, data: ArrayBuffer) {
  let off = 0
  return meta.parts.map((p) => {
    const n = p.v
    const q = new Uint16Array(data, off, n * 3)
    off += n * 6
    const shade = new Uint8Array(data, off, n)
    off += n + (n % 2)
    const d = new Uint16Array(data, off, p.t * 3)
    off += p.t * 6
    const pos = new Float32Array(n * 3)
    for (let k = 0; k < 3; k++) {
      let v = 0
      for (let i = 0; i < n; i++) {
        v = (v + q[k * n + i]) & 0xffff
        pos[i * 3 + k] = meta.min[k] + (v / 65535) * meta.span
      }
    }
    const idx = new Uint16Array(d.length)
    let hw = 0
    for (let i = 0; i < d.length; i++) {
      const j = (hw - d[i]) & 0xffff
      idx[i] = j
      if (j === hw) hw++
    }
    const nor = new Float32Array(n * 3)
    for (let i = 0; i < idx.length; i += 3) {
      const a = idx[i] * 3
      const b = idx[i + 1] * 3
      const c = idx[i + 2] * 3
      const ux = pos[b] - pos[a]
      const uy = pos[b + 1] - pos[a + 1]
      const uz = pos[b + 2] - pos[a + 2]
      const vx = pos[c] - pos[a]
      const vy = pos[c + 1] - pos[a + 1]
      const vz = pos[c + 2] - pos[a + 2]
      const nx = uy * vz - uz * vy
      const ny = uz * vx - ux * vz
      const nz = ux * vy - uy * vx
      for (const o of [a, b, c]) {
        nor[o] += nx
        nor[o + 1] += ny
        nor[o + 2] += nz
      }
    }
    // interleave: x y z nx ny nz shade
    const vbo = new Float32Array(n * 7)
    for (let i = 0; i < n; i++) {
      const l = Math.hypot(nor[i * 3], nor[i * 3 + 1], nor[i * 3 + 2]) || 1
      vbo.set(
        [
          pos[i * 3],
          pos[i * 3 + 1],
          pos[i * 3 + 2],
          nor[i * 3] / l,
          nor[i * 3 + 1] / l,
          nor[i * 3 + 2] / l,
          shade[i] / 255,
        ],
        i * 7,
      )
    }
    return { id: p.id, c: p.c, vbo, idx }
  })
}

const VS = `
attribute vec3 p; attribute vec3 n; attribute float s;
uniform mat4 mvp; uniform mat3 rot; uniform vec3 off;
varying vec3 vn; varying float vs; varying vec3 vp;
void main(){ vec3 q=p+off; gl_Position=mvp*vec4(q,1.); vn=rot*n; vs=s; vp=rot*q; }`

const FS = `
precision mediump float;
uniform vec3 col; uniform float dim; uniform float pick; uniform vec3 pid;
varying vec3 vn; varying float vs; varying vec3 vp;
void main(){
  if(pick>.5){ gl_FragColor=vec4(pid,1.); return; }
  vec3 N=normalize(vn); if(!gl_FrontFacing) N=-N;
  vec3 L1=normalize(vec3(-.45,.75,.6)); vec3 L2=normalize(vec3(.7,-.2,.4));
  float d=max(dot(N,L1),0.)*.75+max(dot(N,L2),0.)*.22;
  float hemi=.5+.5*N.y;
  float fold=mix(.42,1.08,vs);
  vec3 c=col*fold*(.32+.18*hemi+d);
  vec3 H=normalize(L1+vec3(0,0,1));
  c+=vec3(.9,.95,1.)*pow(max(dot(N,H),0.),28.)*.22*fold;
  float rim=pow(1.-max(N.z,0.),3.);
  c+=col*rim*.25;
  c=mix(vec3(dot(c,vec3(.3,.59,.11)))*.9+.08,c,1.-dim*.75);
  gl_FragColor=vec4(c,1.);
}`

function shader(gl: WebGLRenderingContext, type: number, src: string) {
  const s = gl.createShader(type)!
  gl.shaderSource(s, src)
  gl.compileShader(s)
  return s
}

const persp = (fov: number, asp: number, near: number, far: number) => {
  const f = 1 / Math.tan(fov / 2)
  const nf = 1 / (near - far)
  return [
    f / asp,
    0,
    0,
    0,
    0,
    f,
    0,
    0,
    0,
    0,
    (far + near) * nf,
    -1,
    0,
    0,
    2 * far * near * nf,
    0,
  ]
}
const mul = (a: number[], b: number[]) => {
  const r = new Array(16).fill(0)
  for (let c = 0; c < 4; c++)
    for (let i = 0; i < 4; i++)
      for (let k = 0; k < 4; k++) r[c * 4 + i] += a[k * 4 + i] * b[c * 4 + k]
  return r
}
/** rotation: yaw around y, then pitch around x; column-major mat4 */
const rotYX = (yaw: number, pitch: number) => {
  const cy = Math.cos(yaw)
  const sy = Math.sin(yaw)
  const cp = Math.cos(pitch)
  const sp = Math.sin(pitch)
  return [
    cy,
    sp * sy,
    -cp * sy,
    0,
    0,
    cp,
    sp,
    0,
    sy,
    -sp * cy,
    cp * cy,
    0,
    0,
    0,
    0,
    1,
  ]
}

export async function mount(
  host: HTMLElement,
  cfg: Parts,
  opts: { reduced: boolean; onPick: (id: string) => void },
): Promise<Viewer> {
  const { meta, data } = await load()
  const canvas = document.createElement('canvas')
  canvas.className = 'lx-b3__canvas'
  canvas.tabIndex = 0
  canvas.setAttribute('role', 'img')
  const labels = document.createElement('div')
  labels.className = 'lx-b3__labels'
  labels.setAttribute('aria-hidden', 'true')
  host.append(canvas, labels)
  const gl = canvas.getContext('webgl', { antialias: true, alpha: true })
  if (!gl) throw new Error('webgl')
  const prog = gl.createProgram()!
  gl.attachShader(prog, shader(gl, gl.VERTEX_SHADER, VS))
  gl.attachShader(prog, shader(gl, gl.FRAGMENT_SHADER, FS))
  gl.linkProgram(prog)
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error('shader')
  gl.useProgram(prog)
  const at = (n: string) => gl.getAttribLocation(prog, n)
  const un = (n: string) => gl.getUniformLocation(prog, n)
  const U = {
    mvp: un('mvp'),
    rot: un('rot'),
    off: un('off'),
    col: un('col'),
    dim: un('dim'),
    pick: un('pick'),
    pid: un('pid'),
  }
  const A = { p: at('p'), n: at('n'), s: at('s') }

  const meshes: Mesh[] = decode(meta, data).map((d) => {
    const buf = gl.createBuffer()!
    gl.bindBuffer(gl.ARRAY_BUFFER, buf)
    gl.bufferData(gl.ARRAY_BUFFER, d.vbo, gl.STATIC_DRAW)
    const ibuf = gl.createBuffer()!
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibuf)
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, d.idx, gl.STATIC_DRAW)
    return {
      id: d.id,
      buf,
      ibuf,
      count: d.idx.length,
      c: d.c,
      ex: OUT[d.id] ?? [0, 0, 0],
      rgb: hex(TONE[d.id] ?? '#999999'),
    }
  })
  // centre of the whole brain
  const ctrBox = [0, 1, 2].map((k) => {
    const cs = meshes.map((m) => m.c[k])
    return (Math.min(...cs) + Math.max(...cs)) / 2
  })

  // view state
  let yaw = -0.3
  let pitch = 0.12
  let k = 0 // explode amount 0..1
  let goal = 0
  let sel: string | null = null
  let hover: string | null = null
  let raf = 0
  let alive = true

  const label = new Map<string, HTMLElement>()
  for (const p of meta.parts) {
    const el = document.createElement('span')
    el.className = 'lx-b3__pill'
    el.textContent = cfg.labels[p.id] ?? ''
    labels.append(el)
    label.set(p.id, el)
  }
  canvas.setAttribute('aria-label', Object.values(cfg.labels).join('، '))
  const listed = new Set(cfg.listed)

  let mvp: number[] = []
  const size = () => {
    const r = canvas.getBoundingClientRect()
    const dpr = Math.min(2, window.devicePixelRatio || 1)
    const w = Math.max(1, Math.round(r.width * dpr))
    const h = Math.max(1, Math.round(r.height * dpr))
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w
      canvas.height = h
    }
    return { w, h, cw: r.width, ch: r.height }
  }

  const ease = (x: number) => x * x * (3 - 2 * x)

  const draw = (pickAt?: { x: number; y: number }) => {
    const { w, h, cw, ch } = size()
    gl.viewport(0, 0, w, h)
    gl.enable(gl.DEPTH_TEST)
    gl.clearColor(0, 0, 0, 0)
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)
    const R = rotYX(yaw, pitch)
    const e = ease(k)
    const dist = (3.05 + 0.65 * e) * (cw / ch < 1.25 ? 1.22 : 1)
    const view = mul(
      [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, -dist, 1],
      mul(R, [
        1,
        0,
        0,
        0,
        0,
        1,
        0,
        0,
        0,
        0,
        1,
        0,
        -ctrBox[0],
        -ctrBox[1],
        -ctrBox[2],
        1,
      ]),
    )
    mvp = mul(persp(0.62, w / h, 0.1, 20), view)
    gl.uniformMatrix4fv(U.mvp, false, mvp)
    gl.uniformMatrix3fv(U.rot, false, [
      R[0],
      R[1],
      R[2],
      R[4],
      R[5],
      R[6],
      R[8],
      R[9],
      R[10],
    ])
    gl.uniform1f(U.pick, pickAt ? 1 : 0)
    const focus = sel ?? hover
    meshes.forEach((m, i) => {
      gl.bindBuffer(gl.ARRAY_BUFFER, m.buf)
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, m.ibuf)
      gl.enableVertexAttribArray(A.p)
      gl.enableVertexAttribArray(A.n)
      gl.enableVertexAttribArray(A.s)
      gl.vertexAttribPointer(A.p, 3, gl.FLOAT, false, 28, 0)
      gl.vertexAttribPointer(A.n, 3, gl.FLOAT, false, 28, 12)
      gl.vertexAttribPointer(A.s, 1, gl.FLOAT, false, 28, 24)
      gl.uniform3fv(
        U.off,
        m.ex.map((v) => v * e),
      )
      gl.uniform3fv(U.col, m.rgb)
      const on = listed.has(m.id)
      gl.uniform1f(U.dim, !on || (focus && focus !== m.id) ? 1 : 0)
      gl.uniform3fv(U.pid, [on ? (i + 1) / 255 : 0, 0, 0])
      gl.drawElements(gl.TRIANGLES, m.count, gl.UNSIGNED_SHORT, 0)
    })
    if (pickAt) {
      const px = new Uint8Array(4)
      gl.readPixels(
        Math.round(pickAt.x * (w / cw)),
        Math.round(h - pickAt.y * (h / ch)),
        1,
        1,
        gl.RGBA,
        gl.UNSIGNED_BYTE,
        px,
      )
      draw()
      return px[3] ? (meshes[px[0] - 1]?.id ?? null) : null
    }
    // labels at each part's projected centre; shown ones are kept apart
    const spots: { m: Mesh; el: HTMLElement; x: number; y: number }[] = []
    for (const m of meshes) {
      const el = label.get(m.id)
      if (!el || !el.textContent) continue
      const p = [0, 1, 2].map((j) => m.c[j] + m.ex[j] * e)
      const v = [0, 1, 2, 3].map(
        (r) =>
          mvp[r] * p[0] + mvp[4 + r] * p[1] + mvp[8 + r] * p[2] + mvp[12 + r],
      )
      spots.push({
        m,
        el,
        x: ((v[0] / v[3]) * 0.5 + 0.5) * cw,
        y: (0.5 - (v[1] / v[3]) * 0.5) * ch,
      })
    }
    const placed: { x: number; y: number; w: number }[] = []
    const H = 17
    for (const s of spots.sort((a, b) => a.y - b.y)) {
      const shown = e > 0.6 || s.m.id === focus
      const w = s.el.offsetWidth || 70
      s.x = Math.min(cw - w / 2 - 3, Math.max(w / 2 + 3, s.x))
      s.y = Math.min(ch - H / 2 - 3, Math.max(H / 2 + 3, s.y))
      if (shown) {
        // slide down (then up) until no other label is under this one
        for (const dir of [1, -1])
          for (let t = 0; t < 14; t++) {
            const hit = placed.find(
              (q) =>
                Math.abs(s.x - q.x) < (w + q.w) / 2 + 3 &&
                Math.abs(s.y - q.y) < H,
            )
            if (!hit) break
            const y = s.y + dir * (H - Math.abs(s.y - hit.y) + 1)
            if (y < H / 2 + 3 || y > ch - H / 2 - 3) break
            s.y = y
          }
        placed.push({ x: s.x, y: s.y, w })
      }
      s.el.style.transform = `translate(${s.x.toFixed(1)}px, ${s.y.toFixed(1)}px) translate(-50%, -50%)`
      s.el.classList.toggle('is-shown', shown)
      s.el.classList.toggle('is-on', s.m.id === focus)
    }
    return null
  }

  const loop = () => {
    raf = 0
    if (!alive) return
    const step = opts.reduced ? 1 : 0.045
    if (k !== goal) {
      k = goal > k ? Math.min(goal, k + step) : Math.max(goal, k - step)
      raf = requestAnimationFrame(loop)
    }
    draw()
  }
  const kick = () => {
    if (!raf) raf = requestAnimationFrame(loop)
  }

  // drag to turn; a click without a drag picks a part
  let drag: { x: number; y: number; moved: boolean } | null = null
  canvas.addEventListener('pointerdown', (e) => {
    drag = { x: e.clientX, y: e.clientY, moved: false }
    canvas.setPointerCapture(e.pointerId)
  })
  canvas.addEventListener('pointermove', (e) => {
    if (!drag) {
      const r = canvas.getBoundingClientRect()
      const id = draw({ x: e.clientX - r.left, y: e.clientY - r.top })
      if (id !== hover) {
        hover = id
        canvas.style.cursor = id ? 'pointer' : 'grab'
        kick()
      }
      return
    }
    const dx = e.clientX - drag.x
    const dy = e.clientY - drag.y
    if (Math.abs(dx) + Math.abs(dy) > 3) drag.moved = true
    if (!drag.moved) return
    yaw += dx * 0.01
    pitch = Math.max(-1.2, Math.min(1.2, pitch + dy * 0.01))
    drag.x = e.clientX
    drag.y = e.clientY
    kick()
  })
  canvas.addEventListener('pointerup', (e) => {
    const was = drag
    drag = null
    if (!was || was.moved) return
    const r = canvas.getBoundingClientRect()
    const id = draw({ x: e.clientX - r.left, y: e.clientY - r.top })
    if (id) opts.onPick(id)
  })
  canvas.addEventListener('pointerleave', () => {
    if (hover) {
      hover = null
      kick()
    }
  })
  canvas.addEventListener('keydown', (e) => {
    const turn: Record<string, [number, number]> = {
      ArrowLeft: [-0.15, 0],
      ArrowRight: [0.15, 0],
      ArrowUp: [0, -0.15],
      ArrowDown: [0, 0.15],
    }
    const t = turn[e.key]
    if (!t) return
    e.preventDefault()
    yaw += t[0]
    pitch = Math.max(-1.2, Math.min(1.2, pitch + t[1]))
    kick()
  })
  const ro = new ResizeObserver(kick)
  ro.observe(canvas)
  kick()

  return {
    explode(on) {
      goal = on ? 1 : 0
      kick()
    },
    select(id) {
      sel = id
      kick()
    },
    destroy() {
      alive = false
      ro.disconnect()
      cancelAnimationFrame(raf)
      gl.getExtension('WEBGL_lose_context')?.loseContext()
      canvas.remove()
      labels.remove()
    },
  }
}

/** Can this browser show the 3D view at all? */
export const can3d = () =>
  typeof DecompressionStream !== 'undefined' &&
  !!document.createElement('canvas').getContext('webgl')
