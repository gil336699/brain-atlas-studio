import { describe, expect, it } from 'vitest'
import { GROUP_INDEX } from '../data/groups'
import type { SectionData } from '../data/types'
import { collisions } from '../draw/collisions.testkit'
import { builtBottom } from '../draw/chart'
import { sheetFromBuild, sheet3DSVG } from '../export/sheet3d'
import { buildMemory, EMPTY, memoryFrame, METHOD_MEMORY, type Memory } from './build'
import { canClose, compare, inStep, inWords, lineLength, loopArea, measure, partOf, striatumRegion, trimEnds } from './line'

/** A 6 x 6 mm block, a cell every 0.03 mm, with a 2 x 2 mm striatum from (2, 2) to (4, 4) and the midline at 5.5. */
function block(o: { striatum?: boolean } = {}): SectionData {
  const k = 200, n = k * k, x = new Float32Array(n), y = new Float32Array(n), group = new Uint8Array(n), striatal = new Uint8Array(n), tagOf = new Uint8Array(n)
  for (let i = 0; i < n; i++) {
    x[i] = (i % k) * 0.03 + 0.007; y[i] = Math.floor(i / k) * 0.03 + 0.007
    const s = o.striatum !== false && x[i]! > 2 && x[i]! < 4 && y[i]! > 2 && y[i]! < 4
    striatal[i] = s ? 1 : 0
    // Caudoputamen above, accumbens under it, the tubercle below them and the callosum on top.
    if (x[i]! > 2 && x[i]! < 4) tagOf[i] = s ? (y[i]! < 3.2 ? 1 : 2) : y[i]! > 4.5 ? 3 : y[i]! < 1.5 ? 4 : 0
    group[i] = s ? (i % 2 ? GROUP_INDEX.d1 : GROUP_INDEX.d2) : GROUP_INDEX.neu
  }
  return {
    species: 'mouse', label: 'b', title: 'Section 1 of 1', n, x, y, group, conf: new Uint8Array(n).fill(90), subclassIndex: new Uint16Array(n), subclasses: ['a'], bbox: [0, 0, 6, 6],
    lines: [{ cls: 'outline', pts: Float32Array.from([0, 0, 6, 0, 6, 6, 0, 6]), closed: true }, { cls: 'division', pts: Float32Array.from([2, 2, 4, 2, 4, 4]), closed: false }],
    tags: [{ text: 'Caudoputamen', x: 3, y: 2.5 }, { text: 'Nucleus accumbens', x: 3, y: 3.8 }, { text: 'Olfactory tubercle', x: 3, y: 5 }, { text: 'Corpus callosum', x: 3, y: 1 }], midline: 5.5, composition: [], striatal, tagOf, datasets: [], bytes: 0, fromCache: false, ms: 0,
  }
}
const box = (x0: number, y0: number, x1: number, y1: number) => [x0, y0, x1, y0, x1, y1, x0, y1]
const d = block(), r = striatumRegion(d)!

describe('X-02, the atlas’s line', () => {
  it('runs round the striatal cells, to within one grid step', () => {
    expect(r.loops).toHaveLength(1)
    expect(r.area).toBeGreaterThan(3.85); expect(r.area).toBeLessThan(4.2)
    expect(r.cx).toBeCloseTo(3, 1); expect(r.cy).toBeCloseTo(3, 1)
  })
  it('is null where a section has no striatum, or only a stray cell of it', () => {
    expect(striatumRegion(block({ striatum: false }))).toBeNull()
    const stray = block({ striatum: false }); stray.striatal![20100] = 1
    expect(striatumRegion(stray)).toBeNull()
  })
  it('starts beside your start and goes your way round', () => {
    const cw = inStep(r.loops[0]!, box(1.9, 1.9, 4.1, 4.1)), ccw = inStep(r.loops[0]!, [1.9, 1.9, 1.9, 4.1, 4.1, 4.1, 4.1, 1.9])
    for (const l of [cw, ccw]) { expect(Math.hypot(l[0]! - 2, l[1]! - 2)).toBeLessThan(0.15); expect(l.slice(0, 2)).toEqual(l.slice(-2)) }
    expect(Math.sign(loopArea(cw))).toBe(1)
    expect(Math.sign(loopArea(ccw))).toBe(-1)
  })
  it('is drawn by length', () => {
    const l = [0, 0, 1, 0, 1, 3]
    expect(partOf(l, 0.5)).toEqual([0, 0, 1, 0, 1, 1])
    expect(partOf(l, 0)).toEqual([0, 0, 0, 0])
    expect(lineLength(partOf(l, 1))).toBe(4)
  })
})

describe('X-02, your line', () => {
  it('loses the loose tails where the end crosses the start', () => {
    const t = trimEnds([2, 1, 2, 4, 5, 4, 5, 2, 4.5, 2, 1, 2])
    expect(t).toEqual([2, 2, 2, 4, 5, 4, 5, 2, 4.5, 2])
    expect(trimEnds(box(1, 1, 3, 3))).toEqual(box(1, 1, 3, 3))
  })
  it('can close only once it holds some tissue', () => {
    expect(canClose([1, 1, 2, 2])).toBe(false)
    expect(canClose([1, 1, 2, 2, 3, 3])).toBe(false)
    expect(canClose(box(1, 1, 3, 3))).toBe(true)
    // An even figure of eight has no signed area, but holds tissue.
    expect(canClose([2, 2, 4, 4, 4, 2, 2, 4])).toBe(true)
  })
  it('counts the cells it holds, and says so in words', () => {
    const a = compare(d, r, box(2, 2, 4, 4)), half = compare(d, r, box(2, 2, 3, 4))
    expect(a.caught).toBe(a.striatal)
    expect(a.head).toBe('Your line takes in 100 % of the striatum’s cells.')
    expect(a.text.join(' ')).toMatch(/100 % belong to the striatum\. Its middle is about where the atlas’s is\. It is about as large/)
    expect(half.caught / half.striatal).toBeCloseTo(0.5, 1)
    expect(half.text.join(' ')).toMatch(/0\.5 mm too far from the midline\./)
    expect(half.text.join(' ')).toMatch(/0\.5 times as large/)
  })
  it('names where it lies from the midline’s side, whichever side that is', () => {
    expect(compare(d, r, box(3, 2, 5, 4)).text.join(' ')).toMatch(/1\.0 mm too far toward the midline/)
    const other = { ...d, midline: 0.5 }
    expect(compare(other, r, box(3, 2, 5, 4)).text.join(' ')).toMatch(/too far from the midline/)
    expect(compare({ ...d, midline: null }, r, box(3, 1, 5, 3)).text.join(' ')).toMatch(/1\.0 mm too far right and 1\.0 mm too high/)
  })
  it('names the regions it leaves out and takes in, by the share of their cells', () => {
    const t = compare(d, r, box(2, 0.5, 4, 3.3)).text.join(' ')
    expect(t).toMatch(/leaves out most of the nucleus accumbens, a part of the striatum/)
    expect(t).toMatch(/also takes in most of the corpus callosum\./)
    expect(t).not.toMatch(/tubercle/)
    expect(compare(d, r, box(2, 1, 4, 4)).text.join(' ')).toMatch(/also takes in part of the corpus callosum\./)
    expect(compare(d, r, box(2, 1.3, 4, 4)).text.join(' ')).not.toMatch(/callosum/)
    expect(compare(d, r, box(2, 2, 4, 5)).text.join(' ')).toMatch(/takes in part of the olfactory tubercle, which has D1 and D2 spiny neurons too/)
    expect(compare(d, r, box(2, 3.4, 2.4, 4)).text.join(' ')).toMatch(/leaves out the caudoputamen and most of the nucleus accumbens, parts of the striatum/)
    expect(compare(d, r, box(2, 0, 4, 6)).pins).toEqual([0, 1, 2, 3])
  })
  it('says region names as words', () => {
    expect(['Corpus callosum', 'Field CA1', 'Anterior cingulate area, dorsal part', 'Primary somatosensory area, upper limb'].map(inWords))
      .toEqual(['the corpus callosum', 'field CA1', 'the anterior cingulate area (dorsal part)', 'the primary somatosensory area (upper limb)'])
  })
  it('measures a line that runs far outside the section', () => {
    expect(measure([box(-5, -5, 11, 11)]).area).toBeCloseTo(256, -1)
    expect(compare(d, r, box(-4, 2, -2, 4)).text.join(' ')).toMatch(/6\.0 mm too far from the midline\./)
  })
  it('says what a loop inside the atlas’s line is', () => {
    const hole = block()
    for (let i = 0; i < hole.n; i++) if (Math.hypot(hole.x[i]! - 3, hole.y[i]! - 3) < 0.35) hole.striatal![i] = 0
    const h = striatumRegion(hole)!
    expect(h.loops).toHaveLength(2)
    expect(h.area).toBeLessThan(r.area - 0.3)
    expect(compare(hole, h, box(2, 2, 4, 4)).text.join(' ')).toMatch(/small red loop inside the atlas’s line is not striatum/)
    expect(compare(d, r, box(2, 2, 4, 4)).text.join(' ')).not.toMatch(/loop/)
  })
  it('stays true when it misses, holds no cells, or crosses itself', () => {
    const miss = compare(d, r, box(0.2, 0.2, 1, 1)), none = compare(d, r, box(-0.9, 1, -0.3, 2)), eight = compare(d, r, [2, 2, 4, 4, 4, 2, 2, 4])
    expect(miss.head).toBe('Your line takes in 0 % of the striatum’s cells.')
    expect(miss.text.join(' ')).not.toMatch(/leaves out/)
    expect(none.text[0]).toBe('No cells lie inside it.')
    expect(eight.area).toBeGreaterThan(1.8); expect(eight.area).toBeLessThan(2.2)
    // Nearly all is not all.
    const most = compare(d, r, [2, 2, 4, 2, 4, 3.95, 3.95, 4, 2, 4])
    expect(most.caught).toBeLessThan(most.striatal)
    expect(most.head).toMatch(/over 99 %/)
  })
})

describe('X-02, the drawing', () => {
  const yours = box(1.5, 1.5, 3.5, 3.5), m = (shown: number | null, before = false): Memory => ({ yours, shown, answer: shown === null ? null : compare(d, r, yours), before: before ? { line: box(1, 1, 2, 2), head: 'Your line takes in 3 % of the striatum’s cells.' } : null })
  it('gives nothing away while you draw', () => {
    for (const q of [EMPTY, m(null), m(null, true)]) {
      const b = buildMemory(d, r, q, 1200, 560)
      expect(b.dots).toEqual([])
      expect([...new Set(b.strokes.map(s => s.layer))].filter(l => !['tissue-outline', 'midline', 'your-line'].includes(l))).toEqual([])
      expect(b.texts.map(t => t.text).join(' ')).not.toMatch(/%|Corpus|Caudo/)
    }
  })
  it('keeps the section in place from the first stroke to the answer, at a size you can draw on', () => {
    for (const [W, H] of [[1400, 560], [820, 300], [740, 500], [364, 400], [294, 400]] as const) {
      const at = (q: Memory) => buildMemory(d, r, q, W, H).scales[0]
      expect(at(m(1, true))).toEqual(at(EMPTY))
      expect(memoryFrame(d, W, H).s * 6).toBeGreaterThan(Math.min(270, W - 40))
    }
  })
  it('keeps its texts apart and on the sheet at every size', () => {
    for (const [W, H] of [[1400, 560], [998, 480], [820, 300], [740, 500], [364, 400], [294, 400]] as const) for (const q of [EMPTY, m(1), m(1, true)]) {
      const b = buildMemory(d, r, q, W, H)
      expect(collisions(b), `${W} x ${H}`).toEqual([])
      for (const t of b.texts) expect(t.x + t.text.length * t.size * 0.5 * (t.align === 'center' ? 0.5 : 1), t.text).toBeLessThanOrEqual(W)
    }
  })
  it('exports on a sheet at a standard magnification, both lines over the cells', () => {
    const s = sheetFromBuild('X-02', (W, H, sc) => buildMemory(d, r, m(1, true), W, H, { scale: sc }), 'mag', METHOD_MEMORY, undefined, 'Section 54 of 147, seen from behind'), svg = sheet3DSVG(s, null)
    for (const id of ['your-line', 'your-previous-line', 'atlas-line', 'canonical-d1', 'title-block']) expect(svg).toContain(`id="${id}"`)
    expect(svg.indexOf('id="your-line"')).toBeGreaterThan(svg.indexOf('id="other-cells"'))
    expect(svg).toContain('X-02 Draw it before you see it')
    expect(svg).toContain('Section 54 of 147, seen from behind')
    expect(builtBottom(s.built)).toBeLessThanOrEqual(s.built.H)
  })
})
