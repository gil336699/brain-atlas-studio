// The 3D-to-2D drawing engine: an orthographic camera, a software depth
// buffer, hidden-line removal as on a technical drawing (visible lines solid,
// hidden lines dashed), soft shade after Illustrate (David S Goodsell, Apache
// 2.0: shade only where another part, or a real fold, sits in front), and the
// exploded layout. Ported from the drawing-set mood board. Lines come back as
// polylines, so the screen and the SVG export draw the same geometry.
import type { Mesh } from '../geom/surface'

/**
 * World: CCF µm (x front to back, y top to bottom, z left to right). View: X
 * right, Y up, Z toward the viewer, a right-handed frame, so drawings are
 * never mirror images. At yaw 0 and pitch 0 the viewer faces the nose, so
 * the animal's left is on the right. Yaw turns the viewer round the brain
 * (negative toward the left side: -90 is a side view from the left, nose to
 * the left); pitch raises the viewer (90 looks down from above).
 */
export type Camera = (x: number, y: number, z: number, out: number[]) => void
export function camera(yaw: number, pitch: number): Camera {
  const a = (yaw * Math.PI) / 180, b = (pitch * Math.PI) / 180
  const ca = Math.cos(a), sa = Math.sin(a), cb = Math.cos(b), sb = Math.sin(b)
  return (x, y, z, out) => {
    const X = -z, Y = -y, Z = -x
    const X1 = X * ca + Z * sa, Z1 = -X * sa + Z * ca
    out[0] = X1; out[1] = Y * cb - Z1 * sb; out[2] = Y * sb + Z1 * cb
  }
}

export type Role = 'shell' | 'focus' | 'part'
export interface Part {
  mesh: Mesh
  role: Role
  /** Offset in world µm (exploded views). */
  off?: [number, number, number]
  /** Projected vertices, view units (µm), Y up. */
  V?: Float32Array
  /** Face normals and normals smoothed over neighbours, view space. */
  N?: Float32Array
  S?: Float32Array
  /** Projected centroid, view units with Y down. */
  cs?: [number, number, number]
}
export type BBox = [number, number, number, number]

/** Project parts; returns their bounding box in view units with Y pointing down. */
export function project(parts: Part[], cam: Camera): BBox {
  const o = [0, 0, 0]
  const bb: BBox = [Infinity, Infinity, -Infinity, -Infinity]
  for (const p of parts) {
    const m = p.mesh, off = p.off ?? [0, 0, 0], V = new Float32Array(m.nv * 3)
    for (let i = 0; i < m.nv; i++) {
      cam(m.P[3 * i]! + off[0], m.P[3 * i + 1]! + off[1], m.P[3 * i + 2]! + off[2], o)
      V[3 * i] = o[0]!; V[3 * i + 1] = o[1]!; V[3 * i + 2] = o[2]!
      if (o[0]! < bb[0]) bb[0] = o[0]!; if (o[0]! > bb[2]) bb[2] = o[0]!
      if (-o[1]! < bb[1]) bb[1] = -o[1]!; if (-o[1]! > bb[3]) bb[3] = -o[1]!
    }
    p.V = V; p.N = undefined; p.S = undefined
    cam(m.c[0] + off[0], m.c[1] + off[1], m.c[2] + off[2], o)
    p.cs = [o[0]!, -o[1]!, o[2]!]
  }
  return bb
}

/** Face normals in view space, and normals smoothed over each face's neighbours. */
export function normals(p: Part): void {
  const m = p.mesh, V = p.V!, nf = m.nf
  const N = new Float32Array(nf * 3), S = new Float32Array(nf * 3)
  for (let t = 0; t < nf; t++) {
    const a = m.F[3 * t]! * 3, b = m.F[3 * t + 1]! * 3, c = m.F[3 * t + 2]! * 3
    const ux = V[b]! - V[a]!, uy = V[b + 1]! - V[a + 1]!, uz = V[b + 2]! - V[a + 2]!
    const wx = V[c]! - V[a]!, wy = V[c + 1]! - V[a + 1]!, wz = V[c + 2]! - V[a + 2]!
    const nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx
    const l = Math.hypot(nx, ny, nz) || 1
    N[3 * t] = nx / l; N[3 * t + 1] = ny / l; N[3 * t + 2] = nz / l
  }
  for (let t = 0; t < nf; t++) {
    let sx = N[3 * t]! * 2, sy = N[3 * t + 1]! * 2, sz = N[3 * t + 2]! * 2
    for (let e = 0; e < 3; e++) { const k = m.nb[3 * t + e]!; if (k >= 0) { sx += N[3 * k]!; sy += N[3 * k + 1]!; sz += N[3 * k + 2]! } }
    const l = Math.hypot(sx, sy, sz) || 1
    S[3 * t] = sx / l; S[3 * t + 1] = sy / l; S[3 * t + 2] = sz / l
  }
  p.N = N; p.S = S
}

/** View units to screen px: x right, y down. */
export interface ViewMap { s: number; X: (x: number) => number; Y: (y: number) => number }
export function viewMap(bb: BBox, rect: { x: number; y: number; w: number; h: number }, pad = 10, s?: number): ViewMap {
  const w = bb[2] - bb[0], h = bb[3] - bb[1]
  const sc = s ?? Math.min((rect.w - 2 * pad) / Math.max(w, 1e-9), (rect.h - 2 * pad) / Math.max(h, 1e-9))
  const ox = rect.x + (rect.w - w * sc) / 2 - bb[0] * sc, oy = rect.y + (rect.h - h * sc) / 2 - bb[1] * sc
  return { s: sc, X: x => ox + x * sc, Y: y => oy + y * sc }
}

export interface DepthBuffer { buf: Float32Array; ids: Uint8Array; W: number; H: number }
/** Nearest surface per pixel (and which part it belongs to), at screen resolution. */
export function zbuffer(parts: Part[], map: ViewMap, W: number, H: number, scale = 1): DepthBuffer {
  W = Math.max(1, Math.round(W * scale)); H = Math.max(1, Math.round(H * scale))
  const buf = new Float32Array(W * H).fill(-Infinity), ids = new Uint8Array(W * H)
  parts.forEach((p, pi) => {
    const m = p.mesh, V = p.V!
    for (let t = 0; t < m.nf; t++) {
      const a = m.F[3 * t]! * 3, b = m.F[3 * t + 1]! * 3, c = m.F[3 * t + 2]! * 3
      const x0 = map.X(V[a]!) * scale, y0 = map.Y(-V[a + 1]!) * scale, z0 = V[a + 2]!
      const x1 = map.X(V[b]!) * scale, y1 = map.Y(-V[b + 1]!) * scale, z1 = V[b + 2]!
      const x2 = map.X(V[c]!) * scale, y2 = map.Y(-V[c + 1]!) * scale, z2 = V[c + 2]!
      const den = (y1 - y2) * (x0 - x2) + (x2 - x1) * (y0 - y2)
      if (Math.abs(den) < 1e-9) continue
      const minX = Math.max(0, Math.floor(Math.min(x0, x1, x2))), maxX = Math.min(W - 1, Math.ceil(Math.max(x0, x1, x2)))
      const minY = Math.max(0, Math.floor(Math.min(y0, y1, y2))), maxY = Math.min(H - 1, Math.ceil(Math.max(y0, y1, y2)))
      for (let y = minY; y <= maxY; y++) {
        const py = y + 0.5
        for (let x = minX; x <= maxX; x++) {
          const px = x + 0.5
          const w0 = ((y1 - y2) * (px - x2) + (x2 - x1) * (py - y2)) / den
          const w1 = ((y2 - y0) * (px - x2) + (x0 - x2) * (py - y2)) / den
          const w2 = 1 - w0 - w1
          if (w0 < -0.01 || w1 < -0.01 || w2 < -0.01) continue
          const z = w0 * z0 + w1 * z1 + w2 * z2, k = y * W + x
          if (z > buf[k]!) { buf[k] = z; ids[k] = pi + 1 }
        }
      }
    }
  })
  return { buf, ids, W, H }
}

export interface LineSet { visible: number[][]; hidden: number[][] }
/**
 * Hidden-line removal: silhouette edges (and sharp creases, if asked) sampled
 * against the depth buffer. Visible runs and hidden runs come back separately,
 * as screen-px polylines [x0, y0, x1, y1, …].
 */
export function hlrLines(p: Part, map: ViewMap, zb: DepthBuffer, o: { crease?: number; eps?: number; boundary?: boolean } = {}): LineSet {
  if (!p.N) normals(p)
  const m = p.mesh, V = p.V!, N = p.N!, S = p.S!, W = zb.W, H = zb.H, buf = zb.buf
  const eps = o.eps ?? Math.max(25, 2.5 / map.s)
  const cosC = o.crease ? Math.cos(o.crease) : 2
  const out: LineSet = { visible: [], hidden: [] }
  const run = (ax: number, ay: number, az: number, bx: number, by: number, bz: number) => {
    const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) / 1.25))
    let state = -1, cur: number[] = []
    for (let i = 0; i <= n; i++) {
      const t = i / n, x = ax + (bx - ax) * t, y = ay + (by - ay) * t, z = az + (bz - az) * t
      // Depth changes fast near a silhouette: test against the farthest surface around the sample.
      const xi = x | 0, yi = y | 0
      let dmin = Infinity
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const xx = xi + dx, yy = yi + dy
        const d = xx < 0 || yy < 0 || xx >= W || yy >= H ? -Infinity : buf[yy * W + xx]!
        if (d < dmin) dmin = d
      }
      const v = z >= dmin - eps ? 1 : 0
      if (v !== state) {
        if (state !== -1) { cur.push(x, y); (state ? out.visible : out.hidden).push(cur) }
        cur = [x, y]; state = v
      } else cur.push(x, y)
    }
    if (cur.length >= 4) (state ? out.visible : out.hidden).push(cur)
  }
  for (let t = 0; t < m.nf; t++) {
    const ft = S[3 * t + 2]! > 0
    for (let e = 0; e < 3; e++) {
      const k = m.nb[3 * t + e]!
      let draw = false
      if (k === -1) draw = !!o.boundary
      else if (k > t) {
        const fk = S[3 * k + 2]! > 0
        if (ft !== fk) draw = true
        else if (ft && cosC < 1) draw = N[3 * t]! * N[3 * k]! + N[3 * t + 1]! * N[3 * k + 1]! + N[3 * t + 2]! * N[3 * k + 2]! < cosC
      }
      if (!draw) continue
      const a = m.F[3 * t + e]! * 3, b = m.F[3 * t + ((e + 1) % 3)]! * 3
      run(map.X(V[a]!), map.Y(-V[a + 1]!), V[a + 2]!, map.X(V[b]!), map.Y(-V[b + 1]!), V[b + 2]!)
    }
  }
  return out
}

/** Join short collinear-ish runs into longer polylines where their ends meet, so files stay small. */
export function joinRuns(lines: number[][], tol = 0.6): number[][] {
  const out: number[][] = []
  for (const l of lines) {
    const last = out[out.length - 1]
    if (last && Math.abs(last[last.length - 2]! - l[0]!) < tol && Math.abs(last[last.length - 1]! - l[1]!) < tol) last.push(...l.slice(2))
    else out.push(l.slice())
  }
  return out
}

const AO_SAMPLES = (() => {
  const n = 28, out: [number, number, number][] = []
  for (let i = 0; i < n; i++) { const r = Math.sqrt((i + 0.5) / n), a = i * 2.399963; out.push([Math.cos(a) * r, Math.sin(a) * r, r]) }
  return out
})()

const hexRgb = (h: string): [number, number, number] => { const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255] }

export interface Shade { rgba: Uint8ClampedArray; ids: Uint8Array; w: number; h: number; ss: number }
/**
 * Local color with soft shade, after Illustrate: each part is one flat
 * colour, darkened (at most `strength`) only where another part, or a true
 * fold of the same part, sits in front nearby. Drawn at `ss` x resolution.
 */
export function softShade(parts: Part[], map: ViewMap, W: number, H: number, colors: string[], o: { ss?: number; radius?: number; strength?: number; flat?: boolean } = {}): Shade {
  const ss = o.ss ?? 2
  const zb = zbuffer(parts, map, W, H, ss)
  const { buf: depth, ids } = zb, w = zb.W, h = zb.H
  const f = 2 * ss, aw = Math.ceil(w / f), ah = Math.ceil(h / f)
  const dA = new Float32Array(aw * ah).fill(-Infinity), idA = new Uint8Array(aw * ah)
  for (let j = 0; j < ah; j++) for (let i = 0; i < aw; i++) {
    const x = Math.min(w - 1, Math.floor(i * f + f / 2)), y = Math.min(h - 1, Math.floor(j * f + f / 2))
    dA[j * aw + i] = depth[y * w + x]!; idA[j * aw + i] = ids[y * w + x]!
  }
  const fin = (v: number) => v !== -Infinity
  const R = (o.radius ?? 22) / 2, umPer = 2 / map.s, depthScale = 220
  const occ = new Float32Array(aw * ah)
  if (!o.flat) {
    for (let j = 0; j < ah; j++) for (let i = 0; i < aw; i++) {
      const zc = dA[j * aw + i]!
      if (!fin(zc)) continue
      const idc = idA[j * aw + i]
      let sum = 0, wsum = 0
      for (const [dx, dy, r] of AO_SAMPLES) {
        const di = Math.round(dx * R), dj = Math.round(dy * R)
        const qi = i + di, qj = j + dj
        const fall = 1 - r * r
        wsum += fall
        if (qi < 0 || qj < 0 || qi >= aw || qj >= ah) continue
        const zq = dA[qj * aw + qi]!
        if (!fin(zq) || zq <= zc) continue
        const rise = zq - zc, dist = Math.max(0.5, Math.hypot(di, dj)) * umPer
        // The same smooth surface casts no shade: no bands on plain slopes.
        if (idA[qj * aw + qi] === idc && rise / dist < 4) continue
        const t = Math.min(1, rise / depthScale)
        sum += fall * t * t * (3 - 2 * t)
      }
      occ[j * aw + i] = wsum ? sum / wsum : 0
    }
    const tmp = new Float32Array(aw * ah)
    for (let pass = 0; pass < 2; pass++) {
      for (let j = 0; j < ah; j++) for (let i = 0; i < aw; i++) {
        let s = 0, n = 0
        for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
          const qi = i + di, qj = j + dj
          if (qi < 0 || qj < 0 || qi >= aw || qj >= ah || !fin(dA[qj * aw + qi]!)) continue
          s += occ[qj * aw + qi]!; n++
        }
        tmp[j * aw + i] = n ? s / n : 0
      }
      occ.set(tmp)
    }
  }
  const cols = colors.map(hexRgb)
  const strength = o.flat ? 0 : o.strength ?? 0.42, gain = 1.6
  const rgba = new Uint8ClampedArray(w * h * 4), D = rgba
  for (let y = 0; y < h; y++) {
    const fy = Math.max(0, Math.min(ah - 1.001, y / f - 0.5)), j0 = Math.floor(fy), ty = fy - j0
    for (let x = 0; x < w; x++) {
      const k = y * w + x, id = ids[k]!
      if (!id) continue
      const fx = Math.max(0, Math.min(aw - 1.001, x / f - 0.5)), i0 = Math.floor(fx), tx = fx - i0
      const o00 = occ[j0 * aw + i0]!, o10 = occ[j0 * aw + i0 + 1]!, o01 = occ[(j0 + 1) * aw + i0]!, o11 = occ[(j0 + 1) * aw + i0 + 1]!
      const oc = (o00 * (1 - tx) + o10 * tx) * (1 - ty) + (o01 * (1 - tx) + o11 * tx) * ty
      const s1 = Math.min(1, oc * gain), sh = 1 - strength * s1 * s1 * (3 - 2 * s1)
      const c = cols[id - 1] ?? [229, 229, 234]
      D[4 * k] = c[0] * sh; D[4 * k + 1] = c[1] * sh; D[4 * k + 2] = c[2] * sh; D[4 * k + 3] = 255
    }
  }
  return { rgba, ids, w, h, ss }
}

/** A label anchor on each part's visible area: the visible pixel nearest the centre of its visible pixels. */
export function visibleAnchors(sh: { ids: Uint8Array; w: number; h: number; ss: number }, n: number, minPx = 40): ([number, number] | null)[] {
  const sx = new Float64Array(n), sy = new Float64Array(n), c = new Uint32Array(n)
  for (let y = 0; y < sh.h; y += 2) for (let x = 0; x < sh.w; x += 2) { const id = sh.ids[y * sh.w + x]!; if (id) { sx[id - 1]! += x; sy[id - 1]! += y; c[id - 1]!++ } }
  return Array.from({ length: n }, (_, i) => {
    if (c[i]! < minPx) return null
    const mx = sx[i]! / c[i]!, my = sy[i]! / c[i]!
    let best: [number, number] | null = null, bd = Infinity
    for (let y = 0; y < sh.h; y += 2) for (let x = 0; x < sh.w; x += 2) if (sh.ids[y * sh.w + x] === i + 1) { const d = (x - mx) ** 2 + (y - my) ** 2; if (d < bd) { bd = d; best = [x / sh.ss, y / sh.ss] } }
    return best
  })
}

/**
 * Exploded layout: move each group along one direction until its screen box
 * clears every group placed before it, like parts on an exploded drawing.
 * Returns each part's full offset (µm), keyed by mesh key.
 */
export function explodeLayout(groups: Part[][], cam: Camera, dir: [number, number, number], gap: number): Record<string, [number, number, number]> {
  const o = [0, 0, 0], placed: BBox[] = [], offs: Record<string, [number, number, number]> = {}
  const box = (grp: Part[], t: number): BBox => {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity
    for (const p of grp) {
      const m = p.mesh
      for (let i = 0; i < m.nv; i += 2) {
        cam(m.P[3 * i]! + dir[0] * t, m.P[3 * i + 1]! + dir[1] * t, m.P[3 * i + 2]! + dir[2] * t, o)
        if (o[0]! < x0) x0 = o[0]!; if (o[0]! > x1) x1 = o[0]!; if (-o[1]! < y0) y0 = -o[1]!; if (-o[1]! > y1) y1 = -o[1]!
      }
    }
    return [x0, y0, x1, y1]
  }
  let t = 0
  groups.forEach((grp, k) => {
    let bb = box(grp, t), guard = 0
    if (k > 0) while (placed.some(q => !(bb[2] < q[0] - gap || bb[0] > q[2] + gap || bb[3] < q[1] - gap || bb[1] > q[3] + gap)) && guard++ < 800) { t += 60; bb = box(grp, t) }
    placed.push(bb)
    for (const p of grp) offs[p.mesh.key] = [dir[0] * t, dir[1] * t, dir[2] * t]
  })
  return offs
}

/** Smoothstep easing, so parts start and settle gently. */
export const ease = (t: number) => { const c = Math.max(0, Math.min(1, t)); return c * c * (3 - 2 * c) }
