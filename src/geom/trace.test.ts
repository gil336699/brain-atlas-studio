import { describe, expect, it } from 'vitest'
import { rdp, rdpClosed, traceLabels } from './trace'

describe('traceLabels', () => {
  it('traces a filled square as one closed loop around it', () => {
    const w = 12, h = 12, grid = new Uint8Array(w * h)
    for (let j = 3; j < 9; j++) for (let i = 2; i < 10; i++) grid[j * w + i] = 1
    const lines = traceLabels(grid, w, h, () => 'outline', 1, 0, 0, { rounds: 0, eps: 0.1 })
    expect(lines).toHaveLength(1)
    const L = lines[0]!
    expect(L.closed).toBe(true)
    const xs = L.pts.filter((_, i) => i % 2 === 0), ys = L.pts.filter((_, i) => i % 2 === 1)
    expect(Math.min(...xs)).toBe(2)
    expect(Math.max(...xs)).toBe(10)
    expect(Math.min(...ys)).toBe(3)
    expect(Math.max(...ys)).toBe(9)
    // Simplified to the four corners, not collapsed to a point.
    expect(L.pts.length / 2).toBe(4)
  })
  it('keeps a loop from collapsing in RDP', () => {
    const loop: [number, number][] = [[0, 0], [4, 0], [4, 4], [0, 4], [0, 0]]
    expect(rdp(loop, 0.5).length).toBe(2)
    expect(rdpClosed(loop, 0.5).length).toBeGreaterThanOrEqual(4)
  })
  it('scales and offsets corners into world units', () => {
    const grid = new Uint8Array([0, 0, 0, 0, 1, 0, 0, 0, 0])
    const [L] = traceLabels(grid, 3, 3, () => 'o', 0.5, 10, 20, { rounds: 0, minLen: 2, eps: 0 })
    const xs = L!.pts.filter((_, i) => i % 2 === 0)
    expect(Math.min(...xs)).toBe(10.5)
    expect(Math.max(...xs)).toBe(11)
  })
})
