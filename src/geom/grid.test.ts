import { describe, expect, it } from 'vitest'
import { closeMask, deepestCell, fillGaps, polygonMask, splat } from './grid'

describe('label anchors', () => {
  it('finds the middle of a plain block', () => {
    const w = 11, h = 7, m = new Uint8Array(w * h)
    for (let j = 1; j < 6; j++) for (let i = 1; i < 10; i++) m[j * w + i] = 1
    const k = deepestCell(m, w, h)
    expect(Math.floor(k / w)).toBe(3)
    expect(k % w).toBeGreaterThanOrEqual(3)
    expect(k % w).toBeLessThanOrEqual(7)
  })
  it('stays inside a curved band whose centroid falls outside it', () => {
    // A ring, like the tail of the caudoputamen curving round: its centroid is in the hole.
    const w = 41, h = 41, m = new Uint8Array(w * h)
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const r = Math.hypot(i - 20, j - 20); if (r >= 12 && r <= 17) m[j * w + i] = 1 }
    let sx = 0, sy = 0, n = 0
    for (let k = 0; k < w * h; k++) if (m[k]) { sx += k % w; sy += Math.floor(k / w); n++ }
    expect(m[Math.round(sy / n) * w + Math.round(sx / n)]).toBe(0)
    const k = deepestCell(m, w, h)
    expect(m[k]).toBe(1)
    expect(Math.hypot((k % w) - 20, Math.floor(k / w) - 20)).toBeGreaterThan(13)
    expect(Math.hypot((k % w) - 20, Math.floor(k / w) - 20)).toBeLessThan(16)
  })
  it('gives -1 for an empty mask', () => {
    expect(deepestCell(new Uint8Array(9), 3, 3)).toBe(-1)
  })
})

describe('grid helpers', () => {
  it('splats cells and fills the gaps between them', () => {
    const xs: number[] = [], ys: number[] = [], ids: number[] = []
    for (let i = 0; i < 10; i += 2) for (let j = 0; j < 10; j += 2) { xs.push(i + 0.5); ys.push(j + 0.5); ids.push(i < 5 ? 1 : 2) }
    const L = splat(new Float32Array(xs), new Float32Array(ys), ids, [0, 0, 10, 10], 1, 0)
    const before = L.grid.filter(v => v).length
    fillGaps(L, 2, 3)
    expect(L.grid.filter(v => v).length).toBeGreaterThan(before)
    // Labels stay on their own side.
    expect(L.grid[2 * L.w + 1]).toBe(1)
    expect(L.grid[2 * L.w + 8]).toBe(2)
  })
  it('closes small holes in a mask', () => {
    const w = 7, h = 7, m = new Uint8Array(w * h).fill(0)
    for (let j = 1; j < 6; j++) for (let i = 1; i < 6; i++) m[j * w + i] = 1
    m[3 * w + 3] = 0
    expect(closeMask(m, w, h, 1)[3 * w + 3]).toBe(1)
  })
  it('tests points inside a polygon', () => {
    const inside = polygonMask([0, 0, 4, 0, 4, 4, 0, 4], 0.1)
    expect(inside(2, 2)).toBe(true)
    expect(inside(5, 2)).toBe(false)
    expect(inside(-1, -1)).toBe(false)
  })
})
