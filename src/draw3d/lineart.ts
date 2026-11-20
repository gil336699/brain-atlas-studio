// Line art after ln, the 3D line art engine by Michael Fogleman (MIT License,
// github.com/fogleman/ln). Shapes are drawn only with lines that lie on their
// surfaces: section lines (cuts at even spacing, like the atlas's own coronal
// sections) and silhouettes. Each line is chopped finely, and a piece is kept
// only if no triangle covers it from in front. ln casts a ray toward the eye;
// with an orthographic camera every ray points straight at the viewer, so the
// test is "does any triangle cover this point from in front?". The result is
// pure vector paths, so it exports to SVG at any size.
import type { Mesh } from '../geom/surface'
import { normals, project, type Camera, type Part } from './engine'

/**
 * Chain undirected links (key → [keys]) into polylines, using every link
 * exactly once: open chains start at their ends (odd-degree vertices), then
 * loops are walked round and come back closed. Branch points split chains
 * without losing a link.
 */
export function chainLinks(adj: Map<number, number[]>): number[][] {
  const used = new Set<string>()
  const key = (a: number, b: number) => (a < b ? `${a},${b}` : `${b},${a}`)
  const free = (v: number) => adj.get(v)!.some(n => !used.has(key(v, n)))
  const walk = (start: number) => {
    const line = [start]
    let cur = start
    for (;;) {
      const nb = adj.get(cur)!.find(n => !used.has(key(cur, n)))
      if (nb === undefined) break
      used.add(key(cur, nb))
      line.push(nb)
      cur = nb
    }
    return line
  }
  const out: number[][] = []
  for (const v of adj.keys()) if (adj.get(v)!.length % 2 === 1) while (free(v)) { const l = walk(v); if (l.length >= 2) out.push(l) }
  for (const v of adj.keys()) while (free(v)) { const l = walk(v); if (l.length >= 2) out.push(l) }
  return out
}

/** Cut a mesh with parallel planes along a world axis; each cut point sits on one mesh edge, so segments join exactly. */
export function sliceMesh(mesh: Mesh, axis: 0 | 1 | 2, spacing: number, offset: number): [number, number, number][][] {
  const P = mesh.P, F = mesh.F, nv = mesh.nv, planes = new Map<number, { adj: Map<number, number[]>; pts: Map<number, [number, number, number]> }>()
  for (let t = 0; t < mesh.nf; t++) {
    const id = [F[3 * t]!, F[3 * t + 1]!, F[3 * t + 2]!]
    const v = id.map(i => P[3 * i + axis]!)
    const lo = Math.min(v[0]!, v[1]!, v[2]!), hi = Math.max(v[0]!, v[1]!, v[2]!)
    for (let k = Math.ceil((lo - offset) / spacing); k <= Math.floor((hi - offset) / spacing); k++) {
      const c = offset + k * spacing, hits: [number, number, number, number][] = []
      for (let e = 0; e < 3; e++) {
        const i = id[e]!, j = id[(e + 1) % 3]!, vi = v[e]!, vj = v[(e + 1) % 3]!
        if ((vi > c) === (vj > c)) continue
        const f = (c - vi) / (vj - vi)
        hits.push([i < j ? i * nv + j : j * nv + i, P[3 * i]! + (P[3 * j]! - P[3 * i]!) * f, P[3 * i + 1]! + (P[3 * j + 1]! - P[3 * i + 1]!) * f, P[3 * i + 2]! + (P[3 * j + 2]! - P[3 * i + 2]!) * f])
      }
      if (hits.length !== 2) continue
      let pl = planes.get(k)
      if (!pl) { pl = { adj: new Map(), pts: new Map() }; planes.set(k, pl) }
      for (const hh of hits) { pl.pts.set(hh[0], [hh[1], hh[2], hh[3]]); if (!pl.adj.has(hh[0])) pl.adj.set(hh[0], []) }
      pl.adj.get(hits[0]![0])!.push(hits[1]![0]); pl.adj.get(hits[1]![0])!.push(hits[0]![0])
    }
  }
  const out: [number, number, number][][] = []
  for (const pl of planes.values()) for (const keys of chainLinks(pl.adj)) out.push(keys.map(k => pl.pts.get(k)!))
  return out
}

/**
 * Silhouette lines in view space: edges where the surface turns from facing
 * the viewer to facing away. Face normals, not smoothed ones: a smoothed rim
 * sits just behind the true one, where the rim itself would hide it.
 */
export function silhouetteLines(p: Part): [number, number, number][][] {
  if (!p.N) normals(p)
  const m = p.mesh, V = p.V!, S = p.N!, adj = new Map<number, number[]>()
  const link = (a: number, b: number) => { let l = adj.get(a); if (!l) { l = []; adj.set(a, l) } l.push(b) }
  for (let t = 0; t < m.nf; t++) {
    const ft = S[3 * t + 2]! > 0
    for (let e = 0; e < 3; e++) {
      const k = m.nb[3 * t + e]!
      if (k <= t || S[3 * k + 2]! > 0 === ft) continue
      const a = m.F[3 * t + e]!, b = m.F[3 * t + ((e + 1) % 3)]!
      link(a, b); link(b, a)
    }
  }
  return chainLinks(adj).map(ids => ids.map(i => [V[3 * i]!, V[3 * i + 1]!, V[3 * i + 2]!] as [number, number, number]))
}

export interface CoverIndex { T: Float32Array; G: number; x0: number; y0: number; cw: number; ch: number; cells: number[][] }
/** A grid over the view plane listing the triangles that cover each cell. */
export function coverIndex(parts: Part[], G: number): CoverIndex {
  let n = 0
  for (const p of parts) n += p.mesh.nf
  const T = new Float32Array(n * 9)
  let k = 0, x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity
  for (const p of parts) {
    const V = p.V!, F = p.mesh.F
    for (let t = 0; t < p.mesh.nf; t++) for (let c = 0; c < 3; c++) {
      const i = F[3 * t + c]! * 3
      T[k++] = V[i]!; T[k++] = V[i + 1]!; T[k++] = V[i + 2]!
      if (V[i]! < x0) x0 = V[i]!; if (V[i]! > x1) x1 = V[i]!; if (V[i + 1]! < y0) y0 = V[i + 1]!; if (V[i + 1]! > y1) y1 = V[i + 1]!
    }
  }
  const cw = (x1 - x0) / G + 1e-6, ch = (y1 - y0) / G + 1e-6
  const cells: number[][] = Array.from({ length: G * G }, () => [])
  for (let t = 0; t < n; t++) {
    const o = t * 9
    const i0 = Math.max(0, Math.floor((Math.min(T[o]!, T[o + 3]!, T[o + 6]!) - x0) / cw)), i1 = Math.min(G - 1, Math.floor((Math.max(T[o]!, T[o + 3]!, T[o + 6]!) - x0) / cw))
    const j0 = Math.max(0, Math.floor((Math.min(T[o + 1]!, T[o + 4]!, T[o + 7]!) - y0) / ch)), j1 = Math.min(G - 1, Math.floor((Math.max(T[o + 1]!, T[o + 4]!, T[o + 7]!) - y0) / ch))
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) cells[j * G + i]!.push(t)
  }
  return { T, G, x0, y0, cw, ch, cells }
}
/** True if a triangle lies in front of the view-space point (x, y, z) by more than eps. */
export function covered(ix: CoverIndex, x: number, y: number, z: number, eps: number): boolean {
  const i = Math.floor((x - ix.x0) / ix.cw), j = Math.floor((y - ix.y0) / ix.ch)
  if (i < 0 || j < 0 || i >= ix.G || j >= ix.G) return false
  const T = ix.T
  for (const t of ix.cells[j * ix.G + i]!) {
    const o = t * 9
    const ax = T[o]!, ay = T[o + 1]!, bx = T[o + 3]!, by = T[o + 4]!, cx = T[o + 6]!, cy = T[o + 7]!
    const d = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy)
    if (Math.abs(d) < 1e-9) continue
    const w0 = ((by - cy) * (x - cx) + (cx - bx) * (y - cy)) / d
    if (w0 < 0 || w0 > 1) continue
    const w1 = ((cy - ay) * (x - cx) + (ax - cx) * (y - cy)) / d
    if (w1 < 0 || w0 + w1 > 1) continue
    if (w0 * T[o + 2]! + w1 * T[o + 5]! + (1 - w0 - w1) * T[o + 8]! > z + eps) return true
  }
  return false
}
/** Ramer–Douglas–Peucker on a flat [x, y, …] polyline. */
export function rdpFlat(a: number[], tol: number): number[] {
  const n = a.length / 2
  if (n < 3) return a
  const keep = new Uint8Array(n); keep[0] = keep[n - 1] = 1
  const stack: [number, number][] = [[0, n - 1]]
  while (stack.length) {
    const [s, e] = stack.pop()!
    const ax = a[2 * s]!, ay = a[2 * s + 1]!, bx = a[2 * e]!, by = a[2 * e + 1]!
    const dx = bx - ax, dy = by - ay, L = Math.hypot(dx, dy) || 1e-9
    let best = -1, bi = -1
    for (let i = s + 1; i < e; i++) { const dd = Math.abs(dy * a[2 * i]! - dx * a[2 * i + 1]! + bx * ay - by * ax) / L; if (dd > best) { best = dd; bi = i } }
    if (best > tol) { keep[bi] = 1; stack.push([s, bi], [bi, e]) }
  }
  const out: number[] = []
  for (let i = 0; i < n; i++) if (keep[i]) out.push(a[2 * i]!, a[2 * i + 1]!)
  return out
}
/** Arc length of a flat [x, y, …] polyline. */
export function lengthFlat(a: number[]): number {
  let t = 0
  for (let k = 2; k < a.length; k += 2) t += Math.hypot(a[k]! - a[k - 2]!, a[k + 1]! - a[k - 1]!)
  return t
}
/**
 * A centred moving average over `k` points on each side, the ends held: it
 * irons out the zigzag that sampling the atlas every 40 µm leaves in small,
 * curved parts, without moving a line's ends.
 */
export function smoothFlat(a: number[], k: number): number[] {
  const n = a.length / 2
  if (n < 3 || k < 1) return a
  const out = new Array<number>(a.length)
  for (let i = 0; i < n; i++) {
    const w = Math.min(k, i, n - 1 - i)
    let sx = 0, sy = 0
    for (let j = i - w; j <= i + w; j++) { sx += a[2 * j]!; sy += a[2 * j + 1]! }
    out[2 * i] = sx / (2 * w + 1); out[2 * i + 1] = sy / (2 * w + 1)
  }
  return out
}
/**
 * Trim a hook from each end of a polyline: when a line's first (or last) stretch
 * shorter than `maxLen` turns back by more than 110° (a silhouette ending at a
 * fold), that stretch is cut off, so the line ends cleanly. Corners are found
 * on a coarse simplification, then cut on the full line.
 */
export function trimHooks(a: number[], maxLen: number, coarseTol: number): number[] {
  if (a.length < 8 || maxLen <= 0) return a
  const c = rdpFlat(a, coarseTol)
  const turn = (i: number) => {
    const ax = c[2 * i]! - c[2 * i - 2]!, ay = c[2 * i + 1]! - c[2 * i - 1]!, bx = c[2 * i + 2]! - c[2 * i]!, by = c[2 * i + 3]! - c[2 * i + 1]!
    const d = Math.hypot(ax, ay) * Math.hypot(bx, by)
    return d ? Math.acos(Math.max(-1, Math.min(1, (ax * bx + ay * by) / d))) : 0
  }
  const nearest = (x: number, y: number) => { let best = 0, bd = Infinity; for (let k = 0; k < a.length; k += 2) { const dd = (a[k]! - x) ** 2 + (a[k + 1]! - y) ** 2; if (dd < bd) { bd = dd; best = k } } return best }
  const n = c.length / 2, at = (k: number) => c[k]!
  let from = 0, to = a.length
  if (n >= 3 && Math.hypot(at(2) - at(0), at(3) - at(1)) < maxLen && turn(1) > (110 * Math.PI) / 180) from = nearest(at(2), at(3))
  if (n >= 3 && Math.hypot(at(2 * n - 2) - at(2 * n - 4), at(2 * n - 1) - at(2 * n - 3)) < maxLen && turn(n - 2) > (110 * Math.PI) / 180) to = nearest(at(2 * n - 4), at(2 * n - 3)) + 2
  return to - from >= 4 ? a.slice(from, to) : a
}
/**
 * Chop a view-space polyline every `step` and keep the visible runs, as flat
 * [x, y] (y down) arrays. One hidden sample alone does not break a run (the
 * depth test flickers along silhouettes), runs shorter than `minLen` are
 * dropped (they read as stray hooks), and each run is smoothed, then simplified.
 */
export function chopVisible(line: [number, number, number][], ix: CoverIndex, step: number, eps: number, tol: number, out: number[][], stats: { tests: number }, minLen = 0, smooth = 0): void {
  let run: number[] = [], hidden = 0
  const flush = () => {
    if (run.length >= 4 && lengthFlat(run) >= minLen) out.push(rdpFlat(trimHooks(smoothFlat(run, smooth), minLen, minLen * 0.15), tol))
    run = []
  }
  for (let s = 0; s < line.length - 1; s++) {
    const a = line[s]!, b = line[s + 1]!
    const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / step))
    for (let i = s === 0 ? 0 : 1; i <= n; i++) {
      const f = i / n, x = a[0] + (b[0] - a[0]) * f, y = a[1] + (b[1] - a[1]) * f, z = a[2] + (b[2] - a[2]) * f
      stats.tests++
      if (covered(ix, x, y, z, eps)) { if (++hidden === 2) flush() } else { hidden = 0; run.push(x, -y) }
    }
  }
  flush()
}

export interface LineLayer { id: string; key: string; role: 'shell' | 'shellOutline' | 'focus' | 'part'; outline: boolean; lines: number[][] }
export interface LineArt { layers: LineLayer[]; bbox: [number, number, number, number]; ms: number; tests: number; paths: number; shellGap: number; partGap: number }

const apExtent = (m: Mesh) => { let a = Infinity, b = -Infinity; for (let i = 0; i < m.nv; i++) { const x = m.P[3 * i]!; if (x < a) a = x; if (x > b) b = x } return b - a }

/**
 * Line art of a brain shell and parts inside it. The brain hides only its
 * own lines; the parts hide each other, so they show through the brain as in
 * the see-through view. Sections run front to back (coronal), like the atlas.
 */
export function computeLineArt(shell: Mesh | null, parts: Mesh[], focus: string[], cam: Camera): LineArt {
  const t0 = performance.now()
  const S: Part | null = shell ? { mesh: shell, role: 'shell' } : null
  const P: Part[] = parts.map(m => ({ mesh: m, role: focus.includes(m.key) ? 'focus' : 'part' }))
  const focusMeshes = parts.filter(m => focus.includes(m.key))
  const shellGap = S ? apExtent(S.mesh) / 33 : 400
  // Section spacing from the focus parts, else any part, else the shell; never zero or negative
  // (an empty scene would otherwise chop forever).
  const ref = focusMeshes.length ? focusMeshes : parts.length ? parts : shell ? [shell] : []
  if (!ref.length) return { layers: [], bbox: [0, 0, 0, 0], ms: 0, tests: 0, paths: 0, shellGap, partGap: 0 }
  const partGap = Math.max(10, ...ref.map(apExtent)) / 39
  project(S ? [S, ...P] : P, cam)
  for (const p of S ? [S, ...P] : P) normals(p)
  const ixShell = S ? coverIndex([S], 180) : null, ixParts = coverIndex(P, 140)
  const o = [0, 0, 0]
  const toView = (pts: [number, number, number][]) => pts.map(q => { cam(q[0], q[1], q[2], o); return [o[0]!, o[1]!, o[2]!] as [number, number, number] })
  const stats = { tests: 0 }, step = partGap * 0.12, eps = step * 0.66, tol = partGap * 0.01
  // Runs shorter than half a section spacing are stray hooks; smoothing spans about a third of one.
  const minLen = partGap * 0.5, smooth = 3
  const layers: LineLayer[] = []
  if (S && ixShell) {
    const sec: number[][] = [], sil: number[][] = []
    for (const L of sliceMesh(S.mesh, 0, shellGap, shellGap / 2 + 0.37)) chopVisible(toView(L), ixShell, step, eps, tol, sec, stats, minLen, smooth)
    for (const L of silhouetteLines(S)) chopVisible(L, ixShell, step, eps, tol, sil, stats, minLen, smooth)
    layers.push({ id: 'brain-section-lines', key: S.mesh.key, role: 'shell', outline: false, lines: sec }, { id: 'brain-outline', key: S.mesh.key, role: 'shellOutline', outline: true, lines: sil })
  }
  for (const p of P) {
    const s2: number[][] = [], o2: number[][] = []
    for (const L of sliceMesh(p.mesh, 0, partGap, partGap / 2 + 0.37)) chopVisible(toView(L), ixParts, step, eps, tol, s2, stats, minLen, smooth)
    for (const L of silhouetteLines(p)) chopVisible(L, ixParts, step, eps, tol, o2, stats, minLen, smooth)
    const role = p.role === 'focus' ? 'focus' : 'part'
    layers.push({ id: `${p.mesh.key}-section-lines`, key: p.mesh.key, role, outline: false, lines: s2 }, { id: `${p.mesh.key}-outline`, key: p.mesh.key, role, outline: true, lines: o2 })
  }
  const bb: [number, number, number, number] = [Infinity, Infinity, -Infinity, -Infinity]
  for (const L of layers) for (const pl of L.lines) for (let k = 0; k < pl.length; k += 2) {
    if (pl[k]! < bb[0]) bb[0] = pl[k]!; if (pl[k]! > bb[2]) bb[2] = pl[k]!; if (pl[k + 1]! < bb[1]) bb[1] = pl[k + 1]!; if (pl[k + 1]! > bb[3]) bb[3] = pl[k + 1]!
  }
  return { layers, bbox: bb, ms: Math.round(performance.now() - t0), tests: stats.tests, paths: layers.reduce((a, L) => a + L.lines.length, 0), shellGap, partGap }
}
