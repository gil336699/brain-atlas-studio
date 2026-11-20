import { describe, expect, it } from 'vitest'
import type { SectionData } from '../data/types'
import { bothShare, buildGeneLens, geneStats } from './build'

/** 100 cells, all striatal: DRD1 well above the cut in the first 50, DRD2 in cells 40 to 89 (10 carry both), and DRD2 at one stray transcript in cells 90 to 99. */
function plane(): SectionData {
  const n = 100, x = new Float32Array(n), y = new Float32Array(n)
  const d1 = new Float32Array(n), d2 = new Float32Array(n)
  for (let i = 0; i < n; i++) { x[i] = i % 10; y[i] = Math.floor(i / 10); if (i < 50) d1[i] = 3 + i; if (i >= 40 && i < 90) d2[i] = 3; if (i >= 90) d2[i] = 0.5 }
  return {
    species: 'macaque', label: 'm', title: 'Plane 1', n, x, y, group: new Uint8Array(n), conf: new Uint8Array(n).fill(90), subclassIndex: new Uint16Array(n), subclasses: ['x'],
    bbox: [0, 0, 9, 9], lines: [], tags: [], midline: null, composition: [], striatal: new Uint8Array(n).fill(1), datasets: [], bytes: 0, fromCache: false, ms: 0,
    genes: { names: ['DRD1', 'DRD2', 'SLC17A6'], values: [d1, d2, new Float32Array(n)] },
  }
}

describe('gene lens', () => {
  it('counts cells where each gene was detected, and cells with both', () => {
    const [a, b] = geneStats(plane(), ['DRD1', 'DRD2'])
    expect(a!.detected).toBe(50)
    expect(b!.striatalDetected).toBe(50)
    expect(bothShare(plane(), 'DRD1', 'DRD2')).toBeCloseTo(0.1, 9)
  })
  it('draws one pane per gene at one scale, with a dot for each detecting cell', () => {
    const b = buildGeneLens(plane(), ['DRD1', 'DRD2', 'NOPE'], 'Macaque', 1200, 600)
    expect(b.dots!.filter(d => d.layer === 'DRD1-detected')).toHaveLength(50)
    expect(b.dots!.filter(d => d.layer === 'DRD2-detected')).toHaveLength(50)
    // A gene the plane does not have is left out, not drawn empty.
    expect(b.texts.some(t => t.text === 'NOPE')).toBe(false)
    expect(b.facts[0]).toBe('In this plane’s striatum, with about five or more transcripts: DRD1 in 50 %, DRD2 in 50 % of cells, both in 10 %.')
    // Single stray transcripts do not count, but the note says what counting them would give.
    expect(b.texts.map(t => t.text).join(' ')).toMatch(/Counting single transcripts would give DRD1 50 %, DRD2 60 %/)
    expect(b.scales).toHaveLength(1)
  })
  it('draws higher levels as larger dots', () => {
    const b = buildGeneLens(plane(), ['DRD1'], 'Macaque', 1200, 600)
    const dots = b.dots!.filter(d => d.layer === 'DRD1-detected')
    // DRD1 rises with the cell index: the first cells are in the lowest third, the last in the highest.
    expect(dots[0]!.r).toBeLessThan(dots[dots.length - 1]!.r)
  })
})
