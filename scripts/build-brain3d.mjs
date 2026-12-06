#!/usr/bin/env node
/**
 * Build the 3D brain used by the brainmap `deep` view (model3d: true).
 *
 * Source: "Brain Diagram" by Aeceus, CC BY 4.0
 * https://sketchfab.com/3d-models/brain-diagram-4a8c8a85ec3243f4bfed6017b468460a
 * The source GLB is not in the repo (4.3 MB); keep it next to the owner's
 * assets and pass its path. The structures inside (corpus callosum,
 * thalamus, hypothalamus, pituitary, amygdala, hippocampus, midbrain, pons,
 * medulla) come from BodyParts3D 4.0, CC BY 4.0, © DBCLS
 * https://dbarchive.biosciencedbc.jp/en/bodyparts3d/ : pass the folder of
 * the isa_BP3D_4.0_obj_99 OBJ files (only the FJ files named below are read).
 * They are fitted to the Brain Diagram's box so the lobes close over them.
 *
 *   node scripts/build-brain3d.mjs brain_diagram.glb isa_BP3D_4.0_obj_99
 *
 * Output (public/models/brain3d/v2/; bump the folder when the data changes, files are cached hard): a meta JSON and the mesh data, gzipped and
 * cut into pieces that each fit the per-response budget (scripts/check-budget.mjs),
 * so no single download can stall. The client joins the pieces and inflates
 * them with DecompressionStream.
 *
 * Per part: positions quantised to u16 over the whole model's box, one shade
 * byte per vertex sampled from the model's baked texture (the gyri shading,
 * normalised per part, so our own tones colour it), and u16 triangle indices.
 * The "Labels" mesh (English text) is dropped; our labels are HTML in both
 * languages.
 */
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { gzipSync } from 'node:zlib'
import { MeshoptSimplifier } from 'meshoptimizer'
import sharp from 'sharp'

const PIECE = 12 * 1024
const PARTS = {
  Frontal_2: { id: 'frontal', keep: 0.42 },
  Parietal_5: { id: 'parietal', keep: 0.42 },
  Temporal_6: { id: 'temporal', keep: 0.42 },
  Occipital_4: { id: 'occipital', keep: 0.42 },
  Cerebellum_1: { id: 'cerebellum', keep: 0.42 },
}

const src = process.argv[2]
const bp3d = process.argv[3]
if (!src || !bp3d) {
  console.error(
    'usage: node scripts/build-brain3d.mjs <brain_diagram.glb> <isa_BP3D_4.0_obj_99 folder>',
  )
  process.exit(1)
}
const out = path.resolve('public/models/brain3d/v2')

// --- read the GLB -----------------------------------------------------------
const glb = readFileSync(src)
const jsonLen = glb.readUInt32LE(12)
const gltf = JSON.parse(glb.subarray(20, 20 + jsonLen).toString('utf8'))
const binStart = 20 + jsonLen + 8
const bin = glb.subarray(binStart)

const accessor = (i) => {
  const a = gltf.accessors[i]
  const v = gltf.bufferViews[a.bufferView]
  const n = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 }[a.type]
  const off = (v.byteOffset ?? 0) + (a.byteOffset ?? 0)
  const T = { 5126: Float32Array, 5125: Uint32Array, 5123: Uint16Array }[
    a.componentType
  ]
  const stride = v.byteStride ? v.byteStride / T.BYTES_PER_ELEMENT : n
  const raw = new T(
    bin.buffer.slice(
      bin.byteOffset + off,
      bin.byteOffset + off + v.byteLength - (a.byteOffset ?? 0),
    ),
  )
  const outArr = new T(a.count * n)
  for (let i = 0; i < a.count; i++)
    for (let k = 0; k < n; k++) outArr[i * n + k] = raw[i * stride + k]
  return outArr
}

const mul = (a, b) => {
  const r = new Array(16).fill(0)
  for (let c = 0; c < 4; c++)
    for (let rr = 0; rr < 4; rr++)
      for (let k = 0; k < 4; k++) r[c * 4 + rr] += a[k * 4 + rr] * b[c * 4 + k]
  return r
}
const I4 = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]
const local = (n) => {
  if (n.matrix) return n.matrix
  if (n.translation || n.rotation || n.scale) throw new Error('TRS not handled')
  return I4
}
const world = new Map()
const walk = (i, parent) => {
  const m = mul(parent, local(gltf.nodes[i]))
  world.set(i, m)
  for (const c of gltf.nodes[i].children ?? []) walk(c, m)
}
for (const r of gltf.scenes[gltf.scene ?? 0].nodes) walk(r, I4)

// --- texture, for the baked shading ----------------------------------------
const img =
  gltf.images[gltf.materials[0].pbrMetallicRoughness.baseColorTexture.index]
const iv = gltf.bufferViews[img.bufferView]
const png = bin.subarray(
  iv.byteOffset ?? 0,
  (iv.byteOffset ?? 0) + iv.byteLength,
)
const tex = await sharp(png)
  .blur(1.2)
  .removeAlpha()
  .raw()
  .toBuffer({ resolveWithObject: true })
const lum = (u, v) => {
  const { width: w, height: h } = tex.info
  const x = Math.min(
    w - 1,
    Math.max(0, Math.round((u - Math.floor(u)) * (w - 1))),
  )
  const y = Math.min(
    h - 1,
    Math.max(0, Math.round((v - Math.floor(v)) * (h - 1))),
  )
  const p = (y * w + x) * 3
  const d = tex.data
  return 0.2126 * d[p] + 0.7152 * d[p + 1] + 0.0722 * d[p + 2]
}

// --- per part: transform, weld, shade, simplify -----------------------------
await MeshoptSimplifier.ready
const parts = []
for (const [ni, node] of gltf.nodes.entries()) {
  const spec = PARTS[node.name]
  if (!spec) continue
  // the mesh sits on this node's child
  const child = (node.children ?? []).find(
    (c) => gltf.nodes[c].mesh !== undefined,
  )
  const mi = child !== undefined ? child : ni
  const mesh = gltf.meshes[gltf.nodes[mi].mesh]
  const m = world.get(mi)
  const prim = mesh.primitives[0]
  const pos = accessor(prim.attributes.POSITION)
  const uv = accessor(prim.attributes.TEXCOORD_0)
  const idx = accessor(prim.indices)

  // weld by position so the simplifier is not stopped by UV seams
  const key = new Map()
  const remap = new Uint32Array(pos.length / 3)
  const P = []
  const S = []
  const C = []
  for (let i = 0; i < pos.length / 3; i++) {
    const x = pos[i * 3]
    const y = pos[i * 3 + 1]
    const z = pos[i * 3 + 2]
    const wx = m[0] * x + m[4] * y + m[8] * z + m[12]
    const wy = m[1] * x + m[5] * y + m[9] * z + m[13]
    const wz = m[2] * x + m[6] * y + m[10] * z + m[14]
    const k = `${wx.toFixed(5)},${wy.toFixed(5)},${wz.toFixed(5)}`
    let j = key.get(k)
    if (j === undefined) {
      j = P.length / 3
      key.set(k, j)
      P.push(wx, wy, wz)
      S.push(0)
      C.push(0)
    }
    remap[i] = j
    S[j] += lum(uv[i * 2], uv[i * 2 + 1])
    C[j]++
  }
  const shade = S.map((s, i) => s / C[i])
  const sorted = [...shade].sort((a, b) => a - b)
  const hi = sorted[Math.floor(sorted.length * 0.95)] || 1
  const lo = sorted[Math.floor(sorted.length * 0.02)] || 0
  const welded = new Uint32Array(idx.length)
  for (let i = 0; i < idx.length; i++) welded[i] = remap[idx[i]]
  const positions = new Float32Array(P)
  const target = Math.floor((welded.length / 3) * spec.keep) * 3
  const [simple] = MeshoptSimplifier.simplify(
    welded,
    positions,
    3,
    target,
    0.002,
    [],
  )

  // compact the kept vertices, in first-use order
  const used = new Map()
  const outIdx = new Uint16Array(simple.length)
  const outP = []
  const outS = []
  for (let i = 0; i < simple.length; i++) {
    let j = used.get(simple[i])
    if (j === undefined) {
      j = used.size
      used.set(simple[i], j)
      const v = simple[i]
      outP.push(P[v * 3], P[v * 3 + 1], P[v * 3 + 2])
      outS.push(
        Math.round(255 * Math.min(1, Math.max(0, (shade[v] - lo) / (hi - lo)))),
      )
    }
    outIdx[i] = j
  }
  if (used.size > 65535) throw new Error(`${spec.id}: too many vertices`)
  parts.push({ id: spec.id, P: outP, S: outS, I: outIdx, from: idx.length / 3 })
}

// --- the structures inside, from BodyParts3D, fitted to the lobes -----------
// BodyParts3D: x left+, y front-, z up, mm.  Brain Diagram (world): x back+, y up,
// z sideways.  Per axis a scale and an offset map one box onto the other.
const INNER = [
  { id: 'corpus-callosum', fj: ['FJ1742'], keep: 0.15 },
  { id: 'thalamus', fj: ['FJ1782'], keep: 0.9 },
  { id: 'hypothalamus', fj: ['FJ1760'], keep: 0.8 },
  { id: 'pituitary', fj: ['FJ1796'], keep: 0.9 },
  { id: 'amygdala', fj: ['FJ1753'], keep: 1 },
  { id: 'hippocampus', fj: ['FJ1759'], keep: 1 },
  { id: 'midbrain', fj: ['FJ1770'], keep: 0.5 },
  { id: 'pons', fj: ['FJ1775'], keep: 0.4 },
  { id: 'medulla', fj: ['FJ1769'], keep: 0.5 },
]
// the box of the whole brain in both models: cerebrum gyri + cerebellum
const FIT = [
  'FJ1744',
  'FJ1745',
  'FJ1787',
  'FJ1788',
  'FJ1800',
  'FJ1801',
  'FJ1833',
  'FJ1834',
  'FJ1732',
  'FJ1733',
  'FJ1797',
  'FJ1798',
  'FJ1835',
  'FJ1836',
  'FJ1841',
  'FJ1842',
  'FJ1746',
  'FJ1747',
  'FJ1783',
  'FJ1784',
  'FJ1789',
  'FJ1790',
  'FJ1791',
  'FJ1792',
  'FJ1781',
  'FJ1830',
]
const readObj = (fj) => {
  const v = []
  const f = []
  const text = readFileSync(path.join(bp3d, `${fj}.obj`), 'utf8')
  for (const line of text.split(/\r?\n/)) {
    if (line.startsWith('v ')) {
      const t = line.split(/\s+/)
      v.push(+t[1], +t[2], +t[3])
    } else if (line.startsWith('f ')) {
      const t = line.trim().split(/\s+/).slice(1)
      f.push(...t.map((x) => parseInt(x, 10) - 1))
    }
  }
  return { v, f }
}
const boxOf = (arrs) => {
  const lo = [Infinity, Infinity, Infinity]
  const hi = [-Infinity, -Infinity, -Infinity]
  for (const a of arrs)
    for (let i = 0; i < a.length; i += 3)
      for (let k = 0; k < 3; k++) {
        lo[k] = Math.min(lo[k], a[i + k])
        hi[k] = Math.max(hi[k], a[i + k])
      }
  return { lo, hi }
}
const bd = boxOf(parts.map((p) => p.P))
const bp = boxOf(FIT.map((fj) => readObj(fj).v))
// The model is one hemisphere (the left, as in the 2D drawing): the lobes are
// cut at the midline and the inner structures use their left halves, so the
// cut face shows what lies inside. +z is the left side.
const zMid = (bd.lo[2] + bd.hi[2]) / 2
const halve = (part) => {
  const keepIdx = []
  for (let i = 0; i < part.I.length; i += 3) {
    const z =
      (part.P[part.I[i] * 3 + 2] +
        part.P[part.I[i + 1] * 3 + 2] +
        part.P[part.I[i + 2] * 3 + 2]) /
      3
    if (z > zMid) keepIdx.push(part.I[i], part.I[i + 1], part.I[i + 2])
  }
  const map = new Map()
  const P = []
  const S = []
  const I = new Uint16Array(keepIdx.length)
  keepIdx.forEach((v, n) => {
    let j = map.get(v)
    if (j === undefined) {
      j = map.size
      map.set(v, j)
      P.push(part.P[v * 3], part.P[v * 3 + 1], part.P[v * 3 + 2])
      S.push(part.S[v])
    }
    I[n] = j
  })
  part.P = P
  part.S = S
  part.I = I
}
parts.forEach(halve)
// BodyParts3D axis -> Brain Diagram axis: y -> x, z -> y, x -> z
const AX = [1, 2, 0]
const fit = AX.map((a, k) => {
  const sc = (bd.hi[k] - bd.lo[k]) / (bp.hi[a] - bp.lo[a])
  return { a, sc, off: bd.lo[k] - bp.lo[a] * sc }
})
console.log('fit scale (x,y,z):', fit.map((f) => f.sc.toFixed(5)).join(' '))
for (const spec of INNER) {
  const meshes = spec.fj.map(readObj)
  const P = []
  const I = []
  for (const m of meshes) {
    const base = P.length / 3
    for (let i = 0; i < m.v.length; i += 3)
      for (let k = 0; k < 3; k++)
        P.push(m.v[i + fit[k].a] * fit[k].sc + fit[k].off)
    for (const j of m.f) I.push(base + j)
  }
  const positions = new Float32Array(P)
  const idx = Uint32Array.from(I)
  const target = Math.max(60, Math.floor((idx.length / 3) * spec.keep)) * 3
  const [simple] = MeshoptSimplifier.simplify(
    idx,
    positions,
    3,
    target,
    0.003,
    [],
  )
  const used = new Map()
  const outIdx = new Uint16Array(simple.length)
  const outP = []
  const outS = []
  for (let i = 0; i < simple.length; i++) {
    let j = used.get(simple[i])
    if (j === undefined) {
      j = used.size
      used.set(simple[i], j)
      const v = simple[i]
      outP.push(P[v * 3], P[v * 3 + 1], P[v * 3 + 2])
      outS.push(200)
    }
    outIdx[i] = j
  }
  const made = {
    id: spec.id,
    P: outP,
    S: outS,
    I: outIdx,
    from: idx.length / 3,
  }
  if (spec.id === 'corpus-callosum') halve(made)
  parts.push(made)
}

// --- quantise over the whole model and write --------------------------------
const min = [Infinity, Infinity, Infinity]
const max = [-Infinity, -Infinity, -Infinity]
for (const p of parts)
  for (let i = 0; i < p.P.length; i++) {
    min[i % 3] = Math.min(min[i % 3], p.P[i])
    max[i % 3] = Math.max(max[i % 3], p.P[i])
  }
const span = Math.max(...max.map((v, k) => v - min[k]))
const chunks = []
const meta = { min, span, parts: [] }
for (const p of parts) {
  const n = p.P.length / 3
  // positions, delta-coded per axis (small numbers squeeze well)
  const q = new Uint16Array(n * 3)
  const prev = [0, 0, 0]
  const c = [0, 0, 0]
  for (let i = 0; i < n; i++)
    for (let k = 0; k < 3; k++) {
      const v = Math.round(((p.P[i * 3 + k] - min[k]) / span) * 65535)
      c[k] += v
      q[k * n + i] = (v - prev[k]) & 0xffff
      prev[k] = v
    }
  // indices: each as (high-water mark - index), mostly tiny
  const d = new Uint16Array(p.I.length)
  let hw = 0
  for (let i = 0; i < p.I.length; i++) {
    d[i] = (hw - p.I[i]) & 0xffff
    if (p.I[i] === hw) hw++
  }
  chunks.push(
    Buffer.from(q.buffer),
    Buffer.from(Uint8Array.from(p.S)),
    Buffer.from(d.buffer),
  )
  const ctr = c.map((s, k) => min[k] + (s / n / 65535) * span)
  meta.parts.push({
    id: p.id,
    v: n,
    t: p.I.length / 3,
    c: ctr.map((x) => +x.toFixed(4)),
  })
  console.log(
    `${p.id}: ${p.from} -> ${p.I.length / 3} triangles, ${n} vertices`,
  )
}
const raw = Buffer.concat(
  chunks.map((b) => (b.length % 2 ? Buffer.concat([b, Buffer.alloc(1)]) : b)),
)
const gz = gzipSync(raw, { level: 9 })
rmSync(out, { recursive: true, force: true })
mkdirSync(out, { recursive: true })
meta.pieces = Math.ceil(gz.length / PIECE)
meta.bytes = raw.length
for (let i = 0; i < meta.pieces; i++)
  writeFileSync(
    path.join(out, `brain-${i}.bin`),
    gz.subarray(i * PIECE, (i + 1) * PIECE),
  )
writeFileSync(path.join(out, 'brain.json'), JSON.stringify(meta))
console.log(
  `raw ${(raw.length / 1024).toFixed(0)} KB, gzip ${(gz.length / 1024).toFixed(0)} KB in ${meta.pieces} pieces`,
)
