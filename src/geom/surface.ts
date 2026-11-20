// Surfaces from the atlas label grid: a field that is the share of a
// structure's voxels in each block (so the surface keeps the true volume),
// blurred lightly, then naive surface nets at the half level, Taubin
// smoothing (which smooths without shrinking), and the face neighbours the
// drawing engine needs for silhouettes. Units are CCF micrometres: x = AP
// (front to back), y = DV (top to bottom), z = ML (left to right).
import type { LabelVolume } from '../data/volume'

export interface Mesh {
  key: string
  /** Vertex positions, µm, xyz interleaved. */
  P: Float32Array
  /** Triangles, three vertex ids each, wound outward. */
  F: Uint32Array
  nv: number
  nf: number
  /** For each triangle edge (3 per face): the neighbouring face, -1 open, -2 shared by more than two. */
  nb: Int32Array
  /** Centroid of the vertices, µm. */
  c: [number, number, number]
  /** Enclosed volume of the smoothed surface, mm³. */
  mm3: number
  /** The atlas volume: labelled voxels at the grid spacing, mm³ (the surface runs a little low on thin parts). */
  atlasMm3?: number
}

export interface Field { f: Float32Array; w: number; h: number; d: number; origin: [number, number, number]; step: number }

/**
 * The share of member voxels in each `sub`-cube block of the grid, cropped to
 * the structure with a one-block empty border so every surface closes.
 * Returns null if the structure is absent.
 */
export function structureField(vol: LabelVolume, member: (v: number) => boolean, sub: number): Field | null {
  const { w, h, d, data } = vol
  let x0 = w, y0 = h, z0 = d, x1 = -1, y1 = -1, z1 = -1
  const memo = new Map<number, boolean>()
  const isIn = (v: number) => { let m = memo.get(v); if (m === undefined) { m = v !== 0 && member(v); memo.set(v, m) } return m }
  for (let z = 0; z < d; z++) for (let y = 0; y < h; y++) {
    const row = (z * h + y) * w
    for (let x = 0; x < w; x++) if (isIn(data[row + x]!)) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; if (z < z0) z0 = z; if (z > z1) z1 = z }
  }
  if (x1 < 0) return null
  const bw = Math.ceil((x1 - x0 + 1) / sub) + 2, bh = Math.ceil((y1 - y0 + 1) / sub) + 2, bd = Math.ceil((z1 - z0 + 1) / sub) + 2
  const f = new Float32Array(bw * bh * bd)
  const inv = 1 / (sub * sub * sub)
  for (let z = z0; z <= z1; z++) for (let y = y0; y <= y1; y++) {
    const row = (z * h + y) * w
    const bz = Math.floor((z - z0) / sub) + 1, by = Math.floor((y - y0) / sub) + 1
    for (let x = x0; x <= x1; x++) if (isIn(data[row + x]!)) f[(bz * bh + by) * bw + Math.floor((x - x0) / sub) + 1]! += inv
  }
  const step = vol.step * sub
  // Block centres in µm: voxel i of the 10 µm atlas is centred at 10 i + 5.
  const at = (g0: number) => (g0 - sub) * vol.step + (vol.step * (sub - 1)) / 2 + 5
  return { f, w: bw, h: bh, d: bd, origin: [at(x0), at(y0), at(z0)], step }
}

/** A light [1 2 1] blur along each axis, so block steps become slopes. */
export function blur3(F: Field): void {
  const { f, w, h, d } = F
  const tmp = new Float32Array(f.length)
  const pass = (src: Float32Array, dst: Float32Array, stride: number, n: number, idx: (a: number, b: number, k: number) => number, na: number, nb: number) => {
    for (let a = 0; a < na; a++) for (let b = 0; b < nb; b++) for (let k = 0; k < n; k++) {
      const i = idx(a, b, k)
      const l = k > 0 ? src[i - stride]! : 0, r = k < n - 1 ? src[i + stride]! : 0
      dst[i] = (l + 2 * src[i]! + r) / 4
    }
  }
  pass(f, tmp, 1, w, (y, z, x) => (z * h + y) * w + x, h, d)
  pass(tmp, f, w, h, (x, z, y) => (z * h + y) * w + x, w, d)
  pass(f, tmp, w * h, d, (x, y, z) => (z * h + y) * w + x, w, h)
  f.set(tmp)
}

/**
 * For the outer shell: unlabelled pockets inside the brain (ventricles) that
 * do not connect to the outside are filled, so the shell has no inner surfaces.
 */
export function fillPockets(F: Field): void {
  const { f, w, h, d } = F
  const outside = new Uint8Array(f.length)
  const stack: number[] = []
  const push = (i: number) => { if (!outside[i] && f[i]! < 0.5) { outside[i] = 1; stack.push(i) } }
  for (let z = 0; z < d; z++) for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (x === 0 || y === 0 || z === 0 || x === w - 1 || y === h - 1 || z === d - 1) push((z * h + y) * w + x)
  while (stack.length) {
    const i = stack.pop()!
    const x = i % w, y = ((i - x) / w) % h, z = Math.floor(i / (w * h))
    if (x > 0) push(i - 1); if (x < w - 1) push(i + 1)
    if (y > 0) push(i - w); if (y < h - 1) push(i + w)
    if (z > 0) push(i - w * h); if (z < d - 1) push(i + w * h)
  }
  for (let i = 0; i < f.length; i++) if (!outside[i] && f[i]! < 0.5) f[i] = 1
}

/** Naive surface nets at `iso`: one vertex per crossed cell, one quad per crossed edge. Positions in µm. */
export function surfaceNets(F: Field, iso = 0.5): { P: Float32Array; F: Uint32Array } {
  const { f, w, h, d, origin, step } = F
  const cw = w - 1, ch = h - 1, cd = d - 1
  const vid = new Int32Array(cw * ch * cd).fill(-1)
  const pts: number[] = []
  const corner = [[0, 0, 0], [1, 0, 0], [0, 1, 0], [1, 1, 0], [0, 0, 1], [1, 0, 1], [0, 1, 1], [1, 1, 1]] as const
  const edges = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]] as const
  const val = new Float32Array(8)
  for (let z = 0; z < cd; z++) for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) {
    let mask = 0
    for (let c = 0; c < 8; c++) {
      const [dx, dy, dz] = corner[c]!
      const v = f[((z + dz) * h + y + dy) * w + x + dx]!
      val[c] = v
      if (v > iso) mask |= 1 << c
    }
    if (mask === 0 || mask === 255) continue
    let sx = 0, sy = 0, sz = 0, n = 0
    for (const [a, b] of edges) {
      const ia = (mask >> a) & 1, ib = (mask >> b) & 1
      if (ia === ib) continue
      const t = (iso - val[a]!) / (val[b]! - val[a]!)
      const A = corner[a]!, B = corner[b]!
      sx += A[0] + (B[0] - A[0]) * t; sy += A[1] + (B[1] - A[1]) * t; sz += A[2] + (B[2] - A[2]) * t; n++
    }
    vid[(z * ch + y) * cw + x] = pts.length / 3
    pts.push(origin[0] + (x + sx / n) * step, origin[1] + (y + sy / n) * step, origin[2] + (z + sz / n) * step)
  }
  const tris: number[] = []
  const cell = (x: number, y: number, z: number) => (x < 0 || y < 0 || z < 0 || x >= cw || y >= ch || z >= cd ? -1 : vid[(z * ch + y) * cw + x]!)
  const quad = (a: number, b: number, c: number, d2: number, flip: boolean) => {
    if (a < 0 || b < 0 || c < 0 || d2 < 0) return
    // Split on the shorter diagonal.
    const dist = (i: number, j: number) => (pts[3 * i]! - pts[3 * j]!) ** 2 + (pts[3 * i + 1]! - pts[3 * j + 1]!) ** 2 + (pts[3 * i + 2]! - pts[3 * j + 2]!) ** 2
    const q = flip ? [a, d2, c, b] : [a, b, c, d2]
    if (dist(q[0]!, q[2]!) <= dist(q[1]!, q[3]!)) tris.push(q[0]!, q[1]!, q[2]!, q[0]!, q[2]!, q[3]!)
    else tris.push(q[0]!, q[1]!, q[3]!, q[1]!, q[2]!, q[3]!)
  }
  for (let z = 0; z < d; z++) for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const here = f[(z * h + y) * w + x]! > iso
    // Edge along x: cells around it vary in y and z.
    if (x < w - 1 && here !== f[(z * h + y) * w + x + 1]! > iso) quad(cell(x, y - 1, z - 1), cell(x, y, z - 1), cell(x, y, z), cell(x, y - 1, z), !here)
    // Along y: cells vary in z and x.
    if (y < h - 1 && here !== f[(z * h + y + 1) * w + x]! > iso) quad(cell(x - 1, y, z - 1), cell(x - 1, y, z), cell(x, y, z), cell(x, y, z - 1), !here)
    // Along z: cells vary in x and y.
    if (z < d - 1 && here !== f[((z + 1) * h + y) * w + x]! > iso) quad(cell(x - 1, y - 1, z), cell(x, y - 1, z), cell(x, y, z), cell(x - 1, y, z), !here)
  }
  return { P: Float32Array.from(pts), F: Uint32Array.from(tris) }
}

/** Taubin smoothing: alternate shrink (λ) and inflate (μ) steps over each vertex's neighbours. */
export function taubin(P: Float32Array, F: Uint32Array, iterations = 6, lambda = 0.5, mu = -0.53): void {
  const nv = P.length / 3
  const deg = new Uint32Array(nv)
  for (let t = 0; t < F.length; t += 3) for (let e = 0; e < 3; e++) deg[F[t + e]!]! += 2
  const start = new Uint32Array(nv + 1)
  for (let i = 0; i < nv; i++) start[i + 1] = start[i]! + deg[i]!
  const adj = new Uint32Array(start[nv]!), fill = start.slice(0, nv)
  for (let t = 0; t < F.length; t += 3) for (let e = 0; e < 3; e++) {
    const a = F[t + e]!, b = F[t + ((e + 1) % 3)]!
    adj[fill[a]!++] = b; adj[fill[b]!++] = a
  }
  const L = new Float32Array(P.length)
  const step = (k: number) => {
    for (let i = 0; i < nv; i++) {
      const s = start[i]!, n = start[i + 1]! - s
      if (!n) continue
      let mx = 0, my = 0, mz = 0
      for (let q = s; q < s + n; q++) { const j = adj[q]!; mx += P[3 * j]!; my += P[3 * j + 1]!; mz += P[3 * j + 2]! }
      L[3 * i] = mx / n - P[3 * i]!; L[3 * i + 1] = my / n - P[3 * i + 1]!; L[3 * i + 2] = mz / n - P[3 * i + 2]!
    }
    for (let i = 0; i < P.length; i++) P[i]! += k * L[i]!
  }
  for (let it = 0; it < iterations; it++) { step(lambda); step(mu) }
}

/** Neighbours, centroid and volume; makes every face wind outward. */
export function finishMesh(key: string, P: Float32Array, F: Uint32Array): Mesh {
  const nv = P.length / 3, nf = F.length / 3
  let vol = 0
  for (let t = 0; t < nf; t++) {
    const a = F[3 * t]! * 3, b = F[3 * t + 1]! * 3, c = F[3 * t + 2]! * 3
    vol += P[a]! * (P[b + 1]! * P[c + 2]! - P[b + 2]! * P[c + 1]!) - P[a + 1]! * (P[b]! * P[c + 2]! - P[b + 2]! * P[c]!) + P[a + 2]! * (P[b]! * P[c + 1]! - P[b + 1]! * P[c]!)
  }
  if (vol < 0) for (let t = 0; t < nf; t++) { const k = F[3 * t + 1]!; F[3 * t + 1] = F[3 * t + 2]!; F[3 * t + 2] = k }
  const map = new Map<number, number>(), nb = new Int32Array(nf * 3).fill(-1)
  for (let t = 0; t < nf; t++) for (let e = 0; e < 3; e++) {
    const a = F[3 * t + e]!, b = F[3 * t + ((e + 1) % 3)]!
    const k = a < b ? a * nv + b : b * nv + a
    const prev = map.get(k)
    if (prev === undefined) map.set(k, t * 3 + e)
    else if (prev >= 0) { nb[t * 3 + e] = (prev / 3) | 0; nb[prev] = t; map.set(k, -1) }
    else nb[t * 3 + e] = -2
  }
  let cx = 0, cy = 0, cz = 0
  for (let i = 0; i < nv; i++) { cx += P[3 * i]!; cy += P[3 * i + 1]!; cz += P[3 * i + 2]! }
  return { key, P, F, nv, nf, nb, c: [cx / Math.max(1, nv), cy / Math.max(1, nv), cz / Math.max(1, nv)], mm3: Math.abs(vol) / 6 / 1e9 }
}

/** One structure's surface from the label grid, at a block size that keeps it under about `maxCells` across. */
export function structureMesh(vol: LabelVolume, key: string, member: (v: number) => boolean, o: { maxCells?: number; sub?: number; shell?: boolean; smooth?: number } = {}): Mesh | null {
  // The block size: as asked, or from the structure's extent.
  let sub = 1
  const probe = structureField(vol, member, 1)
  if (!probe) return null
  const extent = Math.max(probe.w, probe.h, probe.d) - 2
  if (o.sub) sub = o.sub
  else while (extent / sub > (o.maxCells ?? 64) && sub < 8) sub *= 2
  // True atlas volume: every member voxel of the grid, before blocks and smoothing.
  let voxels = 0
  for (let i = 0; i < probe.f.length; i++) voxels += probe.f[i]!
  const atlasMm3 = voxels * (vol.step / 1000) ** 3
  const F = sub === 1 ? probe : structureField(vol, member, sub)!
  if (o.shell) fillPockets(F)
  blur3(F)
  const s = surfaceNets(F, 0.5)
  if (!s.F.length) return null
  taubin(s.P, s.F, o.smooth ?? 6)
  return { ...finishMesh(key, s.P, s.F), atlasMm3 }
}
