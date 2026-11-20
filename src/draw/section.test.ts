import { describe, expect, it } from 'vitest'
import { GROUP_INDEX } from '../data/groups'
import type { SectionData } from '../data/types'
import { cellPlan, keepCell, niceLength, wrapLabel } from './section'

describe('drawing helpers', () => {
  it('thins cells repeatably, keeping about the asked share', () => {
    let kept = 0
    for (let i = 0; i < 100000; i++) if (keepCell(i, 0.1)) kept++
    expect(kept / 100000).toBeGreaterThan(0.095)
    expect(kept / 100000).toBeLessThan(0.105)
    expect(keepCell(12345, 0.1)).toBe(keepCell(12345, 0.1))
    expect(keepCell(7, 1)).toBe(true)
  })
  it('thins a rare selected group by the same share as every other group', () => {
    // 10,000 cells in 10 x 10 mm at 10 px/mm: far more cells than pixels.
    const n = 10000
    const group = new Uint8Array(n).fill(GROUP_INDEX.neu)
    for (let i = 0; i < 100; i++) group[i] = GROUP_INDEX.d1 // 1 % of cells
    const d = { n, group, bbox: [0, 0, 10, 10] } as unknown as SectionData
    const plan = cellPlan(d, { s: 10, ox: 0, oy: 0 }, { focus: ['d1', 'd2'], minConf: 0, dpr: 1 })
    expect(plan.share).toBeLessThan(0.2)
    const keptShare = (g: number) => { let k = 0, all = 0; for (let i = 0; i < n; i++) if (group[i] === g) { all++; if (plan.keep(i)) k++ } return k / all }
    // The rare selected group keeps about the same share as the common one, not all its cells.
    expect(keptShare(GROUP_INDEX.d1)).toBeLessThan(0.2)
    expect(Math.abs(keptShare(GROUP_INDEX.d1) - keptShare(GROUP_INDEX.neu))).toBeLessThan(0.06)
  })
  it('wraps a long label into two balanced lines, or more when two will not fit', () => {
    const m = (s: string) => s.length * 6
    expect(wrapLabel('Caudoputamen', 200, m)).toEqual(['Caudoputamen'])
    expect(wrapLabel('Primary somatosensory area', 110, m)).toEqual(['Primary', 'somatosensory area'])
    expect(wrapLabel('Substantia nigra, reticular part', 120, m)).toEqual(['Substantia nigra,', 'reticular part'])
    const long = wrapLabel('Primary somatosensory area, upper limb', 100, m)
    expect(long).toEqual(['Primary', 'somatosensory', 'area, upper limb'])
    for (const line of long) expect(m(line)).toBeLessThanOrEqual(100)
  })
  it('picks a round scale-bar length', () => {
    expect(niceLength(0.7)).toBe(0.5)
    expect(niceLength(1.9)).toBe(1)
    expect(niceLength(3)).toBe(2)
  })
})
