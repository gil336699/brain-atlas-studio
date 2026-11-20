// Trace boundaries between labels on a grid into smooth polylines, the way
// region lines on an atlas plate are drawn: find every grid edge between two
// different labels, chain edges into lines, simplify (Ramer-Douglas-Peucker),
// then round the corners (Chaikin). Loops stay closed.

export type Classify = (a: number, b: number) => string | null
export interface TracedLine { cls: string; pts: number[]; closed: boolean }

type P = [number, number]

export function rdp(pts: P[], eps: number): P[] {
  if (pts.length < 3) return pts
  const keep = new Uint8Array(pts.length)
  keep[0] = keep[pts.length - 1] = 1
  const stack: [number, number][] = [[0, pts.length - 1]]
  while (stack.length) {
    const [a, b] = stack.pop()!
    const [ax, ay] = pts[a]!, [bx, by] = pts[b]!
    const dx = bx - ax, dy = by - ay, norm = Math.hypot(dx, dy) || 1e-9
    let best = -1, bi = -1
    for (let i = a + 1; i < b; i++) {
      const [px, py] = pts[i]!
      const d = Math.abs(dy * px - dx * py + bx * ay - by * ax) / norm
      if (d > best) { best = d; bi = i }
    }
    if (best > eps) { keep[bi] = 1; stack.push([a, bi], [bi, b]) }
  }
  return pts.filter((_, i) => keep[i])
}

/** RDP needs two distinct ends, so a loop is split at its farthest point. */
export function rdpClosed(loop: P[], eps: number): P[] {
  const [x0, y0] = loop[0]!
  let far = 0, fd = -1
  loop.forEach(([x, y], i) => { const d = (x - x0) ** 2 + (y - y0) ** 2; if (d > fd) { fd = d; far = i } })
  return rdp(loop.slice(0, far + 1), eps).slice(0, -1).concat(rdp(loop.slice(far), eps))
}

export function chaikin(pts: P[], closed: boolean, rounds = 2): P[] {
  let cur = pts
  for (let r = 0; r < rounds; r++) {
    if (cur.length < 3) return cur
    const out: P[] = closed ? [] : [cur[0]!]
    const n = cur.length, last = closed ? n : n - 1
    for (let i = 0; i < last; i++) {
      const p = cur[i]!, q = cur[(i + 1) % n]!
      out.push([0.75 * p[0] + 0.25 * q[0], 0.75 * p[1] + 0.25 * q[1]], [0.25 * p[0] + 0.75 * q[0], 0.25 * p[1] + 0.75 * q[1]])
    }
    if (!closed) out.push(cur[n - 1]!)
    cur = out
  }
  return cur
}

function chain(segs: [number, number][], key: (p: number) => P): number[][] {
  const adj = new Map<number, number[]>()
  segs.forEach(([a, b], i) => {
    if (!adj.has(a)) adj.set(a, [])
    if (!adj.has(b)) adj.set(b, [])
    adj.get(a)!.push(i)
    adj.get(b)!.push(i)
  })
  const used = new Uint8Array(segs.length)
  const out: number[][] = []
  const walk = (start: number | null, cur: number, path: number[]) => {
    while (adj.get(cur)!.length === 2) {
      const next = adj.get(cur)!.find(k => !used[k])
      if (next === undefined) break
      used[next] = 1
      const [p, q] = segs[next]!
      cur = p === cur ? q : p
      path.push(cur)
      if (cur === start) break
    }
    return path
  }
  for (let i = 0; i < segs.length; i++) {
    if (used[i]) continue
    used[i] = 1
    const [a, b] = segs[i]!
    let fwd = walk(a, b, [a, b])
    if (fwd[fwd.length - 1] !== fwd[0]) fwd = walk(null, a, []).reverse().concat(fwd)
    out.push(fwd)
  }
  void key
  return out
}

/**
 * Trace a label grid (w x h, row-major). Corner (i, j) maps to
 * (x0 + i * cell, y0 + j * cell). Lines shorter than `minLen` corners are dropped.
 */
export function traceLabels(labels: ArrayLike<number>, w: number, h: number, classify: Classify,
  cell: number, x0 = 0, y0 = 0, opts: { minLen?: number; eps?: number; rounds?: number } = {}): TracedLine[] {
  const minLen = opts.minLen ?? 4, eps = opts.eps ?? 0.8, rounds = opts.rounds ?? 2
  const W = w + 1
  const byCls = new Map<string, [number, number][]>()
  const add = (c: string, a: number, b: number) => { let s = byCls.get(c); if (!s) { s = []; byCls.set(c, s) } s.push([a, b]) }
  for (let j = 0; j < h; j++) {
    for (let i = 0; i < w; i++) {
      const a = labels[j * w + i]!
      if (i + 1 < w) { const b = labels[j * w + i + 1]!; if (a !== b) { const c = classify(a, b); if (c) add(c, j * W + i + 1, (j + 1) * W + i + 1) } }
      if (j + 1 < h) { const b = labels[(j + 1) * w + i]!; if (a !== b) { const c = classify(a, b); if (c) add(c, (j + 1) * W + i, (j + 1) * W + i + 1) } }
    }
  }
  const corner = (k: number): P => [k % W, Math.floor(k / W)]
  const out: TracedLine[] = []
  for (const [cls, segs] of byCls) {
    for (const ids of chain(segs, corner)) {
      if (ids.length < minLen) continue
      const closed = ids[0] === ids[ids.length - 1]
      const raw = ids.map(corner)
      let pts = closed ? rdpClosed(raw, eps) : rdp(raw, eps)
      if (closed && pts.length > 1 && pts[0]![0] === pts[pts.length - 1]![0] && pts[0]![1] === pts[pts.length - 1]![1]) pts = pts.slice(0, -1)
      pts = chaikin(pts, closed, rounds)
      const flat: number[] = []
      for (const [x, y] of pts) flat.push(x0 + x * cell, y0 + y * cell)
      out.push({ cls, pts: flat, closed })
    }
  }
  return out
}
