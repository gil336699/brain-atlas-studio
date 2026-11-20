// Grid helpers for turning scattered cells into region maps: splat each cell's
// label onto a grid, fill the small gaps between cells, and smooth speckle, so
// boundary tracing gives clean region lines.

export interface LabelGrid { grid: Uint16Array; occ: Uint8Array; w: number; h: number; x0: number; y0: number; cell: number }

/** Labels 1.. are regions; 0 means "a cell with no region" (still tissue). */
export function splat(xs: Float32Array, ys: Float32Array, ids: ArrayLike<number>, bbox: [number, number, number, number], cell: number, pad = 3): LabelGrid {
  const x0 = bbox[0] - pad * cell, y0 = bbox[1] - pad * cell
  const w = Math.ceil((bbox[2] - x0) / cell) + pad + 1, h = Math.ceil((bbox[3] - y0) / cell) + pad + 1
  const grid = new Uint16Array(w * h), occ = new Uint8Array(w * h)
  for (let i = 0; i < xs.length; i++) {
    const gx = Math.floor((xs[i]! - x0) / cell), gy = Math.floor((ys[i]! - y0) / cell)
    if (gx < 0 || gy < 0 || gx >= w || gy >= h) continue
    const k = gy * w + gx
    occ[k] = 1
    if (ids[i]) grid[k] = ids[i]!
  }
  return { grid, occ, w, h, x0, y0, cell }
}

/** Most common non-zero label among the 8 neighbours, with its count. */
function neighbourMode(g: Uint16Array, w: number, h: number, i: number, j: number): [number, number, number] {
  const seen: number[] = [], counts: number[] = []
  let filled = 0
  for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
    if (!di && !dj) continue
    const x = i + di, y = j + dj
    if (x < 0 || y < 0 || x >= w || y >= h) continue
    const v = g[y * w + x]!
    if (!v) continue
    filled++
    const k = seen.indexOf(v)
    if (k < 0) { seen.push(v); counts.push(1) } else counts[k]!++
  }
  let best = 0, bc = 0
  seen.forEach((v, k) => { if (counts[k]! > bc) { bc = counts[k]!; best = v } })
  return [best, bc, filled]
}

/** Fill unlabelled grid cells from their neighbours (gaps between cells). */
export function fillGaps(L: LabelGrid, passes = 3, minNeighbours = 3): void {
  const { w, h } = L
  for (let p = 0; p < passes; p++) {
    const next = L.grid.slice()
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      const k = j * w + i
      if (L.grid[k]) continue
      const [mode, , filled] = neighbourMode(L.grid, w, h, i, j)
      if (mode && filled >= minNeighbours) { next[k] = mode; L.occ[k] = 1 }
    }
    L.grid.set(next)
  }
}

/** Replace each label with its neighbourhood majority, to calm speckle. */
export function modeFilter(L: LabelGrid): void {
  const { w, h } = L
  const next = L.grid.slice()
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const k = j * w + i
    if (!L.grid[k]) continue
    const [mode, count] = neighbourMode(L.grid, w, h, i, j)
    if (mode && mode !== L.grid[k] && count >= 5) next[k] = mode
  }
  L.grid.set(next)
}

/** Morphological close on the occupancy mask: grow then shrink. */
export function closeMask(m: Uint8Array, w: number, h: number, r = 2): Uint8Array {
  let cur = m
  const step = (src: Uint8Array, grow: boolean) => {
    const out = src.slice()
    for (let j = 1; j < h - 1; j++) for (let i = 1; i < w - 1; i++) {
      const k = j * w + i
      const nb = src[k - 1]! + src[k + 1]! + src[k - w]! + src[k + w]!
      if (grow && !src[k] && nb > 0) out[k] = 1
      if (!grow && src[k] && nb < 4) out[k] = 0
    }
    return out
  }
  for (let i = 0; i < r; i++) cur = step(cur, true)
  for (let i = 0; i < r; i++) cur = step(cur, false)
  return cur
}

/** A polygon (flat [x, y, ...] ring) as a scanline mask for fast inside tests. */
export function polygonMask(ring: number[], cell: number): (x: number, y: number) => boolean {
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity
  for (let k = 0; k < ring.length; k += 2) { x0 = Math.min(x0, ring[k]!); x1 = Math.max(x1, ring[k]!); y0 = Math.min(y0, ring[k + 1]!); y1 = Math.max(y1, ring[k + 1]!) }
  const w = Math.ceil((x1 - x0) / cell) + 2, h = Math.ceil((y1 - y0) / cell) + 2
  const mask = new Uint8Array(w * h)
  const n = ring.length / 2
  for (let j = 0; j < h; j++) {
    const yc = y0 + (j + 0.5) * cell
    const xs: number[] = []
    for (let k = 0; k < n; k++) {
      const ax = ring[2 * k]!, ay = ring[2 * k + 1]!, bx = ring[2 * ((k + 1) % n)]!, by = ring[2 * ((k + 1) % n) + 1]!
      if ((ay <= yc && yc < by) || (by <= yc && yc < ay)) xs.push(ax + ((yc - ay) * (bx - ax)) / (by - ay))
    }
    xs.sort((a, b) => a - b)
    for (let q = 0; q + 1 < xs.length; q += 2) {
      for (let i = Math.max(0, Math.floor((xs[q]! - x0) / cell)); i <= Math.min(w - 1, Math.floor((xs[q + 1]! - x0) / cell)); i++) mask[j * w + i] = 1
    }
  }
  return (x, y) => {
    const i = Math.floor((x - x0) / cell), j = Math.floor((y - y0) / cell)
    return i >= 0 && j >= 0 && i < w && j < h && mask[j * w + i] === 1
  }
}

/**
 * The cell deepest inside a mask: the largest distance to the mask's edge (or
 * the grid's edge), by a two-pass chamfer distance. This is where a label
 * anchor belongs. For a thin, curved region (the tail of the caudoputamen,
 * the substantia nigra) the centroid can fall outside the region; this point
 * always lies inside it, on its thickest part. Returns -1 for an empty mask.
 */
export function deepestCell(mask: Uint8Array, w: number, h: number): number {
  const D = 1.4142
  const d = new Float32Array(w * h)
  for (let k = 0; k < w * h; k++) d[k] = mask[k] ? 1e9 : 0
  for (let j = 0; j < h; j++) {
    for (let i = 0; i < w; i++) {
      const k = j * w + i
      if (!d[k]) continue
      let v = i === 0 || j === 0 || i === w - 1 || j === h - 1 ? 1 : d[k]!
      if (i > 0) v = Math.min(v, d[k - 1]! + 1)
      if (j > 0) {
        v = Math.min(v, d[k - w]! + 1)
        if (i > 0) v = Math.min(v, d[k - w - 1]! + D)
        if (i < w - 1) v = Math.min(v, d[k - w + 1]! + D)
      }
      d[k] = v
    }
  }
  let best = -1, bv = 0
  for (let j = h - 1; j >= 0; j--) {
    for (let i = w - 1; i >= 0; i--) {
      const k = j * w + i
      if (!d[k]) continue
      let v = d[k]!
      if (i < w - 1) v = Math.min(v, d[k + 1]! + 1)
      if (j < h - 1) {
        v = Math.min(v, d[k + w]! + 1)
        if (i < w - 1) v = Math.min(v, d[k + w + 1]! + D)
        if (i > 0) v = Math.min(v, d[k + w - 1]! + D)
      }
      d[k] = v
      if (v > bv) { bv = v; best = k }
    }
  }
  return best
}
