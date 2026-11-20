import { describe, expect, it } from 'vitest'
import type { LabelVolume } from '../data/volume'
import { structureMesh } from './surface'

/** A 40 µm grid with a ball of label 7 (radius r voxels) and, inside it, an optional hollow of label 0. */
function ball(n: number, r: number, hollow = 0): LabelVolume {
  const data = new Uint16Array(n * n * n), c = (n - 1) / 2
  for (let z = 0; z < n; z++) for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const d = Math.hypot(x - c, y - c, z - c)
    if (d <= r && d > hollow) data[(z * n + y) * n + x] = 7
  }
  return { w: n, h: n, d: n, step: 40, data }
}

describe('surfaces from the label grid', () => {
  it('gives a closed, outward surface that keeps the true volume', () => {
    const r = 12, vol = ball(32, r)
    const m = structureMesh(vol, 'ball', v => v === 7, { maxCells: 64 })!
    expect(m).not.toBeNull()
    // Closed: every edge has exactly one neighbour face.
    expect([...m.nb].filter(k => k < 0).length).toBe(0)
    const truth = (4 / 3) * Math.PI * (r * 0.04) ** 3
    expect(Math.abs(m.mm3 - truth) / truth).toBeLessThan(0.08)
    // Centred where the ball is (µm), and wound outward: a face normal points away from the centre.
    const c = (31 / 2) * 40 + 5
    for (const k of [0, 1, 2] as const) expect(Math.abs(m.c[k] - c)).toBeLessThan(20)
    const a = m.F[0]! * 3, b = m.F[1]! * 3, d = m.F[2]! * 3
    const u = [m.P[b]! - m.P[a]!, m.P[b + 1]! - m.P[a + 1]!, m.P[b + 2]! - m.P[a + 2]!], v = [m.P[d]! - m.P[a]!, m.P[d + 1]! - m.P[a + 1]!, m.P[d + 2]! - m.P[a + 2]!]
    const nrm = [u[1]! * v[2]! - u[2]! * v[1]!, u[2]! * v[0]! - u[0]! * v[2]!, u[0]! * v[1]! - u[1]! * v[0]!]
    const out = [m.P[a]! - c, m.P[a + 1]! - c, m.P[a + 2]! - c]
    expect(nrm[0]! * out[0]! + nrm[1]! * out[1]! + nrm[2]! * out[2]!).toBeGreaterThan(0)
  })
  it('uses bigger blocks for big structures, keeping triangle counts small', () => {
    const fine = structureMesh(ball(40, 16), 'b', v => v === 7, { maxCells: 64 })!
    const coarse = structureMesh(ball(40, 16), 'b', v => v === 7, { maxCells: 12 })!
    expect(coarse.nf).toBeLessThan(fine.nf / 3)
    expect(Math.abs(coarse.mm3 - fine.mm3) / fine.mm3).toBeLessThan(0.2)
  })
  it('fills inner pockets for the outer shell', () => {
    const hollowBall = ball(32, 12, 5)
    const withHole = structureMesh(hollowBall, 'h', v => v === 7)!
    const shell = structureMesh(hollowBall, 'h', v => v === 7, { shell: true })!
    expect(shell.mm3).toBeGreaterThan(withHole.mm3 * 1.04)
    expect(shell.nf).toBeLessThan(withHole.nf)
  })
  it('returns null when the structure is absent', () => {
    expect(structureMesh(ball(16, 5), 'x', v => v === 99)).toBeNull()
  })
})
