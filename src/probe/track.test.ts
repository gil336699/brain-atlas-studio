import { describe, expect, it } from 'vitest'
import { GROUP_INDEX } from '../data/groups'
import type { SectionData } from '../data/types'
import { collisions } from '../draw/collisions.testkit'
import { sheetFromBuild, sheet3DSVG } from '../export/sheet3d'
import { ALL_DRAWINGS, DRAWINGS, EXPERIMENTS, drawingById, stepDrawing } from '../views/drawings'
import { buildTrack, METHOD_PROBE } from './build'
import { judge, pathAt, tissueAt, voiceOf } from './track'

/** A 6 x 6 mm block of tissue, a cell every 0.03 mm; from 2 to 4 mm down, in its left half, it is striatum. */
function block(o: { tubercle?: boolean } = {}): SectionData {
  const n = 200 * 200, x = new Float32Array(n), y = new Float32Array(n), group = new Uint8Array(n), striatal = new Uint8Array(n)
  for (let i = 0; i < n; i++) {
    x[i] = (i % 200) * 0.03; y[i] = 1 + Math.floor(i / 200) * 0.03
    const depth = y[i]! - 1, inside = x[i]! < 3 && depth >= 2 && depth < 4, tub = !!o.tubercle && x[i]! < 3 && depth >= 4.5
    striatal[i] = inside ? 1 : 0
    group[i] = inside || tub ? (i % 2 ? GROUP_INDEX.d1 : GROUP_INDEX.d2) : i % 3 ? GROUP_INDEX.neu : GROUP_INDEX.oligo
  }
  return {
    species: 'mouse', label: 'b', title: 'Section', n, x, y, group, conf: new Uint8Array(n).fill(90), subclassIndex: new Uint16Array(n), subclasses: ['a'], bbox: [0, 1, 6, 7],
    lines: [{ cls: 'outline', pts: Float32Array.from([0, 1, 6, 1, 6, 7, 0, 7]), closed: true }], tags: o.tubercle ? [{ text: 'Olfactory tubercle', x: 1, y: 6 }] : [], midline: null, composition: [], striatal, datasets: [], bytes: 0, fromCache: false, ms: 0,
  }
}

describe('X-01, the needle’s path', () => {
  const d = block()
  it('starts and ends at the outline, and is null beside the tissue', () => {
    expect(tissueAt(d, 1.5)).toEqual([1, 7])
    expect(tissueAt(d, 6.5)).toBeNull()
    expect(pathAt(d, -1)).toBeNull()
  })
  it('passes the cells within its reach, from the surface down', () => {
    const p = pathAt(d, 1.5)!
    expect(p.cells.length).toBeGreaterThan(150)
    expect(p.cells.every(c => Math.abs(c.dx) <= 0.02)).toBe(true)
    expect(p.cells.every((c, i) => !i || c.depth >= p.cells[i - 1]!.depth)).toBe(true)
  })
  it('finds where the path enters and leaves the striatum, within one step', () => {
    const [s, ...more] = pathAt(d, 1.5)!.spans
    expect(more).toEqual([])
    expect(Math.abs(s!.from - 2)).toBeLessThanOrEqual(0.101)
    expect(Math.abs(s!.to - 4)).toBeLessThanOrEqual(0.101)
    expect(pathAt(d, 4.5)!.spans).toEqual([])
  })
  it('judges a stop: early, in, past, or a path that misses', () => {
    const p = pathAt(d, 1.5)!
    expect([1, 3, 5].map(z => judge(d, p, z).outcome)).toEqual(['early', 'in', 'deep'])
    expect(judge(d, pathAt(d, 4.5)!, 3).outcome).toBe('miss')
    expect(judge(d, p, 5).text).not.toMatch(/tubercle/)
  })
  it('explains the same two notes in the olfactory tubercle', () => {
    const t = block({ tubercle: true })
    expect(judge(t, pathAt(t, 1.5)!, 5).text).toMatch(/olfactory tubercle/)
  })
  it('gives every kind of cell its own sound, with dopamine neurons among the neurons', () => {
    expect((['d1', 'd2', 'neu', 'dopa', 'astro', 'oligo', 'vasc', 'other'] as const).map(k => voiceOf(GROUP_INDEX[k]))).toEqual(['d1', 'd2', 'neuron', 'neuron', 'other', 'other', 'other', 'other'])
  })
})

describe('X-01, the drawing', () => {
  const d = block(), p = pathAt(d, 1.5)
  it('gives nothing away before the needle stops', () => {
    const b = buildTrack(d, p, { depth: 2.6, stopped: false, marks: false }, 1200, 560)
    expect(b.dots!.map(x => x.layer)).toEqual(['needle-tip'])
    expect(b.texts.some(t => /^Striatum/.test(t.text))).toBe(false)
    expect(b.shapes!.some(s => s.layer === 'log-striatum')).toBe(false)
  })
  it('keeps the section the same size when it stops', () => {
    for (const [W, H] of [[1200, 560], [364, 400]] as const) {
      const go = (stopped: boolean) => buildTrack(d, p, { depth: 2.6, stopped, marks: false }, W, H).scales[0]!.pxPerUm
      expect(go(true)).toBe(go(false))
    }
  })
  it('keeps its texts apart at every size and depth, and says the sounds are not recordings', () => {
    for (const [W, H] of [[1400, 560], [980, 380], [740, 560], [364, 400], [294, 400]] as const) for (const depth of [0.4, 2.1, 3, 3.9, 5.8]) {
      const b = buildTrack(d, p, { depth, stopped: true, marks: false }, W, H)
      expect(collisions(b), `${W} x ${H} at ${depth}`).toEqual([])
      expect(b.texts.map(t => t.text).join(' ')).toMatch(/not recordings/)
      for (const t of b.texts) expect(t.x + (t.align === 'right' ? 0 : t.text.length * t.size * 0.5), t.text).toBeLessThanOrEqual(W)
    }
  })
  it('exports on a sheet at a standard magnification, with its layers named', () => {
    const svg = sheet3DSVG(sheetFromBuild('X-01', (W, H, sc) => buildTrack(d, p, { depth: 3, stopped: true, marks: true }, W, H, { scale: sc }), 'mag', METHOD_PROBE), null)
    for (const id of ['needle', 'log-striatum', 'log-canonical-d2', 'tissue-outline', 'title-block']) expect(svg).toContain(`id="${id}`)
    expect(svg).toContain('X-01 Find the striatum by ear')
  })
})

describe('experiments stay apart from the set', () => {
  it('opens by its address, and leaves the set’s order alone', () => {
    expect(drawingById('X-01')?.group).toBe('Experiments')
    expect(DRAWINGS.some(x => EXPERIMENTS.includes(x))).toBe(false)
    expect(ALL_DRAWINGS).toHaveLength(DRAWINGS.length + 1)
    expect(stepDrawing('V-17', 1)).toBe('V-01')
    expect(stepDrawing('X-01', 1)).toBe('V-01')
    expect(stepDrawing('X-01', -1)).toBe('V-17')
  })
})
