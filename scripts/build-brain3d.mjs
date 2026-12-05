#!/usr/bin/env node
/**
 * Build the 3D brain used by the brainmap `deep` view (model3d: true).
 *
 * Source: "Brain Diagram" by Aeceus, CC BY 4.0
 * https://sketchfab.com/3d-models/brain-diagram-4a8c8a85ec3243f4bfed6017b468460a
 * The source GLB is not in the repo (4.3 MB); keep it next to the owner's
 * assets and pass its path:
 *
 *   node scripts/build-brain3d.mjs path/to/brain_diagram.glb
 *
 * Output (public/models/brain3d/): a meta JSON and the mesh data, gzipped and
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

const PIECE = 40 * 1024
const PARTS = {
  Frontal_2: { id: 'frontal', keep: 0.42 },
  Parietal_5: { id: 'parietal', keep: 0.42 },
  Temporal_6: { id: 'temporal', keep: 0.42 },
  Occipital_4: { id: 'occipital', keep: 0.42 },
  Cerebellum_1: { id: 'cerebellum', keep: 0.42 },
  brainstem_Nerves_0: { id: 'brainstem', keep: 0.5 },
}

const src = process.argv[2]
if (!src) {
  console.error('usage: node scripts/build-brain3d.mjs <brain_diagram.glb>')
  process.exit(1)
}
const out = path.resolve('public/models/brain3d')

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
