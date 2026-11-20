import { describe, expect, it } from 'vitest'
import type { LabelVolume } from '../data/volume'
import { finishMesh, structureMesh } from '../geom/surface'
import { camera } from './engine'
import { chainLinks, chopVisible, computeLineArt, lengthFlat, sliceMesh, smoothFlat, trimHooks, type CoverIndex } from './lineart'

const adjOf = (links: [number, number][]) => {
  const adj = new Map<number, number[]>()
  for (const [a, b] of links) { (adj.get(a) ?? adj.set(a, []).get(a)!).push(b); (adj.get(b) ?? adj.set(b, []).get(b)!).push(a) }
  return adj
}

describe('line art', () => {
  it('chains every link once, through branch points', () => {
    // A figure 8: two loops sharing vertex 0.
    const links: [number, number][] = [[0, 1], [1, 2], [2, 0], [0, 3], [3, 4], [4, 0]]
    const lines = chainLinks(adjOf(links))
    const used = lines.reduce((a, l) => a + l.length - 1, 0)
    expect(used).toBe(links.length)
    // A Y: three arms from one vertex.
    const y = chainLinks(adjOf([[0, 1], [1, 2], [0, 3], [3, 4], [0, 5]]))
    expect(y.reduce((a, l) => a + l.length - 1, 0)).toBe(5)
  })
  it('cuts through a vertex that lies exactly on the plane', () => {
    // An octahedron: its equator vertices sit on the plane z = 0.
    const P = Float32Array.from([1, 0, 0, -1, 0, 0, 0, 1, 0, 0, -1, 0, 0, 0, 1, 0, 0, -1])
    const F = Uint32Array.from([0, 2, 4, 2, 1, 4, 1, 3, 4, 3, 0, 4, 2, 0, 5, 1, 2, 5, 3, 1, 5, 0, 3, 5])
    const m = finishMesh('oct', P, F)
    // Planes across x through vertex 2 and 3 (x = 0) and a little off it both give a loop.
    expect(sliceMesh(m, 0, 10, 0).length).toBeGreaterThan(0)
    expect(sliceMesh(m, 0, 10, 0.25).length).toBeGreaterThan(0)
  })
  it('keeps the whole outline of a part cut flat, like the hemisphere', () => {
    // A half ball, cut flat like the brain at the midline, seen from the front:
    // its outline is a half circle and a straight edge, about (π + 2) r long.
    const n = 44, r = 15, data = new Uint16Array(n * n * n)
    for (let z = 0; z < n; z++) for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (Math.hypot(x - 22, y - 22, z - 22) <= r && z <= 22) data[(z * n + y) * n + x] = 1
    const vol: LabelVolume = { w: n, h: n, d: n, step: 40, data }
    const half = structureMesh(vol, 'half', v => v === 1, { shell: true })!
    const A = computeLineArt(half, [], [], camera(0, 0))
    const outline = A.layers.find(L => L.id === 'brain-outline')!
    const length = outline.lines.reduce((acc, pl) => { let t = 0; for (let k = 2; k < pl.length; k += 2) t += Math.hypot(pl[k]! - pl[k - 2]!, pl[k + 1]! - pl[k - 1]!); return acc + t }, 0)
    // Smoothed normals put the rim just behind itself and lost about a fifth of it.
    expect(length).toBeGreaterThan(0.9 * (Math.PI + 2) * r * 40)
  })
  it('trims a hook that doubles back at a line end, and leaves a plain line alone', () => {
    // A straight run of 20 units with a 2-unit hook bent back at its start.
    const run = [1, 1.5, 0, 0]
    for (let x = 1; x <= 20; x++) run.push(x, 0)
    const t = trimHooks(run, 4, 0.2)
    expect(t[0]).toBe(0); expect(t[1]).toBe(0)
    expect(lengthFlat(t)).toBeCloseTo(20, 6)
    const plain = [0, 0, 5, 0, 10, 0, 15, 0, 20, 0]
    expect(trimHooks(plain, 4, 0.2)).toEqual(plain)
  })
  it('smooths a zigzag without moving its ends', () => {
    const zig: number[] = []
    for (let x = 0; x <= 20; x++) zig.push(x, x % 2 ? 1 : -1)
    const sm = smoothFlat(zig, 3)
    expect([sm[0], sm[1], sm[sm.length - 2], sm[sm.length - 1]]).toEqual([zig[0], zig[1], zig[zig.length - 2], zig[zig.length - 1]])
    const mid = sm.slice(8, 34).filter((_, i) => i % 2 === 1)
    expect(Math.max(...mid.map(Math.abs))).toBeLessThan(0.3)
  })
  it('trims a hook at the far end too', () => {
    const run: number[] = []
    for (let x = 0; x <= 20; x++) run.push(x, 0)
    run.push(19, 1.5)
    const t = trimHooks(run, 4, 0.2)
    expect(t[t.length - 2]).toBe(20); expect(t[t.length - 1]).toBe(0)
  })
  it('bridges one hidden sample, breaks at a wider cover, and drops runs shorter than the minimum', () => {
    // A cover in front of the line (z = 10) over x from a to b, as two triangles in one cell.
    const cover = (spans: [number, number][]): CoverIndex => {
      const T: number[] = []
      for (const [a, b] of spans) T.push(a, -5, 10, b, -5, 10, b, 5, 10, a, -5, 10, b, 5, 10, a, 5, 10)
      return { T: Float32Array.from(T), G: 1, x0: -10, y0: -10, cw: 200, ch: 200, cells: [Array.from({ length: T.length / 9 }, (_, i) => i)] }
    }
    const line: [number, number, number][] = [[0, 0, 0], [100, 0, 0]]
    const runs = (ix: CoverIndex, minLen = 0) => { const out: number[][] = []; chopVisible(line, ix, 1, 0.5, 0.01, out, { tests: 0 }, minLen); return out }
    // One sample (x = 50) hidden: the line stays whole.
    expect(runs(cover([[49.5, 50.5]]))).toHaveLength(1)
    // Twenty samples hidden: two runs.
    expect(runs(cover([[40, 60]]))).toHaveLength(2)
    // Covers at 20–30 and 34–60 leave a visible stub of about 3 units between them: dropped at a minimum of 5.
    expect(runs(cover([[20, 30], [34, 60]]))).toHaveLength(3)
    expect(runs(cover([[20, 30], [34, 60]]), 5)).toHaveLength(2)
  })
})
