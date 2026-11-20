import { describe, expect, it } from 'vitest'
import { GROUP_INDEX } from '../data/groups'
import type { Neuron } from '../data/neurons'
import type { SectionData } from '../data/types'
import { buildDetail, buildLadder, buildNeurons, stepLabel } from '../viewsDetail/build'
import { buildCellMix, buildCircuit, scheduleRows, unitAlloc } from './build'

/** A section of n cells on a 2 x 2 mm square; the left half is striatum, with D1, D2 and other cells. */
function section(species: 'human' | 'mouse', n = 4000): SectionData {
  const x = new Float32Array(n), y = new Float32Array(n), group = new Uint8Array(n), conf = new Uint8Array(n).fill(90), sub = new Uint16Array(n), striatal = new Uint8Array(n)
  const composition = new Array<number>(8).fill(0)
  for (let i = 0; i < n; i++) {
    x[i] = (i % 63) / 31.5; y[i] = Math.floor(i / 63) / 31.5
    const g = i % 10 < 4 ? GROUP_INDEX.d1 : i % 10 < 7 ? GROUP_INDEX.d2 : i % 10 < 9 ? GROUP_INDEX.astro : GROUP_INDEX.neu
    group[i] = g; sub[i] = g
    if (x[i]! < 1) { striatal[i] = 1; composition[g]!++ }
  }
  return {
    species, label: species, title: 'Test section', n, x, y, group, conf, subclassIndex: sub, subclasses: ['D1 type', 'D2 type', 'Other neuron', 'Astro', 'Oligo', 'Vasc', 'Dopa', 'Other'],
    bbox: [0, 0, 2, 2], lines: [{ cls: 'outline', pts: Float32Array.from([0, 0, 2, 0, 2, 2, 0, 2]), closed: true }],
    tags: [{ text: species === 'human' ? 'Striatum' : 'Caudoputamen', x: 0.5, y: 1 }], midline: null, composition, striatal,
    datasets: [], bytes: 0, fromCache: false, ms: 0,
  }
}
const neuron = (species: 'human' | 'mouse', h: number): Neuron => ({
  specimenId: 1, name: species, species, area: 'Test cortex', somaR: 8, source: '',
  chains: [{ type: 4, r: 1, pts: [0, 0, 0, h * 0.8] }, { type: 3, r: 0.5, pts: [0, 0, -30, -h * 0.2] }, { type: 2, r: 0.3, pts: [0, 0, 5, -400] }],
  bbox: [-30, -h * 0.2, 0, h * 0.8], heightUm: h, widthUm: 30,
})

describe('diagrams', () => {
  it('rounds the cell mix to 100 squares, largest remainder first', () => {
    const { units, total } = unitAlloc([333, 333, 334])
    expect(units.reduce((a, v) => a + v, 0)).toBe(100)
    expect(units).toEqual([33, 33, 34])
    expect(total).toBe(1000)
    expect(unitAlloc([0, 0]).units).toEqual([0, 0])
  })
  it('draws 100 squares per species in the cell mix', () => {
    const b = buildCellMix({ human: section('human'), mouse: section('mouse') }, 1200, 700)
    for (const sp of ['human', 'mouse']) {
      // Each square is one fill (or one framed square for the outlined kinds).
      const squares = b.shapes!.filter(s => s.layer.startsWith(`${sp}-`) && s.pts.length === 8 && (s.fill !== '#FFFFFF' || s.stroke))
      expect(squares.length, sp).toBe(100)
    }
  })
  it('changes the loop as the classic model predicts in Parkinson’s', () => {
    const healthy = buildCircuit('healthy', 900, 640), pd = buildCircuit('parkinsons', 900, 640)
    const pen = (b: ReturnType<typeof buildCircuit>, layer: string) => b.strokes.filter(s => s.layer === layer).map(s => s.pen)
    expect(Math.max(...pen(pd, 'direct-path'))).toBeLessThan(Math.max(...pen(healthy, 'direct-path')))
    expect(pd.shapes!.find(s => s.layer === 'box-snc')!.dash).toBeDefined()
    expect(healthy.shapes!.find(s => s.layer === 'box-snc')!.dash).toBeUndefined()
    expect(pd.texts.some(t => /Dopamine cells lost/.test(t.text))).toBe(true)
    for (const b of [healthy, pd]) expect(b.texts.some(t => /Albin, Young and Penney 1989; DeLong 1990/.test(t.text))).toBe(true)
    expect(healthy.strokes.some(s => s.layer === 'hyperdirect')).toBe(true)
  })
  it('lists only striatal cells in the schedule, largest first', () => {
    const d = section('mouse')
    const { rows, total } = scheduleRows(d)
    expect(total).toBe([...d.striatal!].filter(Boolean).length)
    expect(rows[0]!.subclass).toBe('D1 type')
    expect(rows.map(r => r.count)).toEqual([...rows.map(r => r.count)].sort((a, c) => c - a))
    expect(rows.reduce((a, r) => a + r.share, 0)).toBeCloseTo(1, 6)
  })
})

describe('details', () => {
  it('stands two neurons on one ground line at one scale, with their heights', () => {
    const b = buildNeurons({ human: neuron('human', 1000), mouse: neuron('mouse', 400) }, 1000, 600)
    expect(b.texts.some(t => t.text === '1,000 µm')).toBe(true)
    expect(b.texts.some(t => t.text === '400 µm')).toBe(true)
    expect(b.facts[0]).toMatch(/2\.5 times/)
    // The axon is left out unless asked for.
    expect(b.strokes.some(s => s.layer.endsWith('axon'))).toBe(false)
    expect(buildNeurons({ human: neuron('human', 1000), mouse: null }, 1000, 600, { axon: true }).strokes.some(s => s.layer.endsWith('axon'))).toBe(true)
  })
  it('calls out the same window in both species, keeping the cells inside its frame', () => {
    const b = buildDetail({ human: section('human'), mouse: section('mouse') }, 1200, 600)
    for (const sp of ['human', 'mouse']) {
      const frame = b.strokes.find(s => s.layer === `${sp}-detail-frame`)!.pts[0]!
      const [x0, y0, x1, y1] = [frame[0]!, frame[1]!, frame[4]!, frame[5]!]
      const dots = b.dots!.filter(d => d.layer.startsWith(`${sp}-detail`))
      expect(dots.length, sp).toBeGreaterThan(10)
      for (const d of dots) { expect(d.x).toBeGreaterThanOrEqual(x0 - d.r - 1); expect(d.x).toBeLessThanOrEqual(x1 + d.r + 1); expect(d.y).toBeGreaterThanOrEqual(y0 - d.r - 1); expect(d.y).toBeLessThanOrEqual(y1 + d.r + 1) }
    }
    expect(b.texts.some(t => /not per volume/.test(t.text))).toBe(true)
  })
  it('climbs the scale ladder in steps that match the drawn scales', () => {
    const b = buildLadder(null, section('mouse'), neuron('mouse', 400), null, 1400, 500, s => s.length * 6)
    const steps = b.texts.filter(t => t.text.startsWith('× ') || t.text === 'about the same scale').map(t => t.text)
    const s = b.scales.map(x => x.pxPerUm)
    // Without the brain frame, the steps are section to neighbourhood and neighbourhood to neuron,
    // each labelled with its true ratio, or as the same scale when the frames barely differ.
    expect(steps).toEqual([stepLabel(s[1]! / s[0]!), stepLabel(s[2]! / s[1]!)])
    expect(stepLabel(14.2)).toBe('× 14')
    expect(stepLabel(0.8)).toBe('about the same scale')
    expect(b.texts.some(t => /for scale/.test(t.text))).toBe(true)
  })
})
