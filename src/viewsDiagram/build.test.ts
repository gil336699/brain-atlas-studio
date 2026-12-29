import { describe, expect, it } from 'vitest'
import { GROUP_INDEX } from '../data/groups'
import type { Neuron } from '../data/neurons'
import type { SectionData } from '../data/types'
import { collisions } from '../draw/collisions.testkit'
import { builtSVG } from '../views3d/paint'
import { buildDetail, buildLadder, buildNeurons, stepLabel } from '../viewsDetail/build'
import { buildCellMix, buildCircuit, buildScheduleSheet, CONNECTIONS, scheduleRows, unitAlloc } from './build'

const SUBCLASSES = ['D1 type', 'D2 type', 'Other neuron', 'Astro', 'Oligo', 'Vasc', 'Dopa', 'Other', 'STR Eccentric SPN']
/**
 * A section of n cells on a 2 x 2 mm square; the left half is striatum. By
 * i % 10: four D1, three D2, two astrocytes, one other neuron. Every 20th cell
 * of the human section scores under 0.50.
 */
function section(species: 'human' | 'mouse', n = 4000, o: { striatum?: boolean } = {}): SectionData {
  const x = new Float32Array(n), y = new Float32Array(n), group = new Uint8Array(n), conf = new Uint8Array(n).fill(90), sub = new Uint16Array(n), striatal = new Uint8Array(n)
  const composition = new Array<number>(8).fill(0)
  const inStr = o.striatum ?? true
  for (let i = 0; i < n; i++) {
    x[i] = (i % 63) / 31.5; y[i] = Math.floor(i / 63) / 31.5
    const g = i % 10 < 4 ? GROUP_INDEX.d1 : i % 10 < 7 ? GROUP_INDEX.d2 : i % 10 < 9 ? GROUP_INDEX.astro : GROUP_INDEX.neu
    group[i] = g; sub[i] = g
    if (species === 'human' && i % 20 === 19) conf[i] = 30
    if (inStr && x[i]! < 1) { striatal[i] = 1; composition[g]!++ }
  }
  return {
    species, label: species, title: 'Test section', n, x, y, group, conf, subclassIndex: sub, subclasses: SUBCLASSES,
    bbox: [0, 0, 2, 2], lines: [{ cls: 'outline', pts: Float32Array.from([0, 0, 2, 0, 2, 2, 0, 2]), closed: true }],
    tags: inStr ? [{ text: species === 'human' ? 'Striatum' : 'Caudoputamen', x: 0.5, y: 1 }] : [], midline: null, composition, striatal,
    datasets: [], bytes: 0, fromCache: false, ms: 0,
  }
}
const neuron = (species: 'human' | 'mouse', h: number): Neuron => ({
  specimenId: 1, name: species, species, area: 'Test cortex', somaR: 8, source: '',
  chains: [{ type: 4, r: 1, pts: [0, 0, 0, h * 0.8] }, { type: 3, r: 0.5, pts: [0, 0, -30, -h * 0.2] }, { type: 2, r: 0.3, pts: [0, 0, 5, -400] }],
  bbox: [-30, -h * 0.2, 0, h * 0.8], heightUm: h, widthUm: 30,
})
const allText = (b: { texts: { text: string }[] }) => b.texts.map(t => t.text).join(' ')

describe('diagrams', () => {
  it('rounds the cell mix to 100 squares by largest remainder', () => {
    // 12.6, 43.3 and 44.1 %: floors give 99; the extra square goes to the largest
    // remainder (12.6 → 13), not to the largest share (44.1 → 45).
    expect(unitAlloc([126, 433, 441]).units).toEqual([13, 43, 44])
    const { units, total } = unitAlloc([333, 333, 334])
    expect(units.reduce((a, v) => a + v, 0)).toBe(100)
    expect(total).toBe(1000)
    expect(unitAlloc([0, 0]).units).toEqual([0, 0])
  })
  it('draws 100 squares per species and counts every kind of neuron', () => {
    const b = buildCellMix({ human: section('human'), mouse: section('mouse') }, 1200, 700)
    for (const sp of ['human', 'mouse']) {
      // Each square is one fill (or one framed square for the outlined kinds).
      const squares = b.shapes!.filter(s => s.layer.startsWith(`${sp}-`) && s.pts.length === 8 && (s.fill !== '#FFFFFF' || s.stroke))
      expect(squares.length, sp).toBe(100)
    }
    // D1 40 %, D2 30 % and other neurons 10 %: neurons are 80 %.
    expect(b.texts.filter(t => t.text.startsWith('Neurons 80 %'))).toHaveLength(2)
    expect(allText(b)).toMatch(/Eccentric spiny neurons/)
  })
  it('says so when a section has no striatum, instead of 0 % neurons', () => {
    const b = buildCellMix({ human: null, mouse: section('mouse', 4000, { striatum: false }) }, 1200, 700)
    expect(allText(b)).toMatch(/No striatum in this section/)
    expect(allText(b)).not.toMatch(/Neurons 0 %/)
  })
  it('draws each connection with the sign the classic model gives it', () => {
    // From Albin, Young and Penney 1989 and DeLong 1990, written out here on their own.
    const expected: Record<string, 'exc' | 'inh'> = {
      'cortex-d1': 'exc', 'cortex-d2': 'exc', hyperdirect: 'exc', 'direct-path': 'inh', 'indirect-d2-gpe': 'inh',
      'indirect-gpe-stn': 'inh', 'indirect-stn-gpi': 'exc', output: 'inh', return: 'exc', 'dopamine-d1': 'exc', 'dopamine-d2': 'inh',
    }
    expect(CONNECTIONS).toEqual(expected)
    for (const mode of ['healthy', 'parkinsons'] as const) {
      const b = buildCircuit(mode, 900, 640)
      for (const [c, kind] of Object.entries(expected)) {
        // An excitatory end is a filled arrowhead (a shape); an inhibitory end is a bar (a stroke).
        expect(b.shapes!.some(s => s.layer === `${c}-heads`), `${mode} ${c}`).toBe(kind === 'exc')
        expect(b.strokes.some(s => s.layer === `${c}-heads`), `${mode} ${c}`).toBe(kind === 'inh')
      }
    }
  })
  it('changes the loop as the classic model predicts in Parkinson’s', () => {
    const healthy = buildCircuit('healthy', 900, 640), pd = buildCircuit('parkinsons', 900, 640)
    const pen = (b: ReturnType<typeof buildCircuit>, layer: string) => Math.max(...b.strokes.filter(s => s.layer === layer).map(s => s.pen))
    for (const weaker of ['direct-path', 'indirect-gpe-stn', 'return']) expect(pen(pd, weaker), weaker).toBeLessThan(pen(healthy, weaker))
    for (const stronger of ['indirect-d2-gpe', 'indirect-stn-gpi', 'output']) expect(pen(pd, stronger), stronger).toBeGreaterThan(pen(healthy, stronger))
    expect(pen(pd, 'hyperdirect')).toBe(pen(healthy, 'hyperdirect'))
    expect(pd.shapes!.find(s => s.layer === 'box-snc')!.dash).toBeDefined()
    expect(healthy.shapes!.find(s => s.layer === 'box-snc')!.dash).toBeUndefined()
    expect(allText(pd)).toMatch(/Dopamine cells lost/)
    expect(allText(pd)).toMatch(/no prediction/)
    for (const b of [healthy, pd]) expect(allText(b)).toMatch(/Albin, Young and Penney \(1989\) and DeLong \(1990\); hyperdirect path after Nambu, Tokuno and Takada \(2002\)/)
  })
  it('gives every group in an SVG export its own id', () => {
    for (const b of [buildCircuit('healthy', 900, 640), buildCellMix({ human: section('human'), mouse: section('mouse') }, 1200, 700)]) {
      const ids = [...builtSVG(b, 0.25, 0, 0, 1, null).matchAll(/<g id="([^"]+)"/g)].map(m => m[1])
      expect(ids.length).toBeGreaterThan(10)
      expect(new Set(ids).size).toBe(ids.length)
    }
  })
  it('keeps the circuit text readable on a phone', () => {
    const b = buildCircuit('healthy', 294, 500)
    expect(Math.min(...b.texts.map(t => t.size))).toBeGreaterThanOrEqual(9.5)
  })
  it('lists only striatal cells in the schedule, largest first', () => {
    const d = section('mouse')
    const { rows, total } = scheduleRows(d)
    expect(total).toBe([...d.striatal!].filter(Boolean).length)
    expect(rows[0]!.subclass).toBe('D1 type')
    expect(rows.map(r => r.count)).toEqual([...rows.map(r => r.count)].sort((a, c) => c - a))
    expect(rows.reduce((a, r) => a + r.share, 0)).toBeCloseTo(1, 6)
  })
  it('leaves out human cells scoring under 0.50, and the shares with the rest row add to 1', () => {
    const d = section('human')
    const scored = [...d.striatal!].filter((v, i) => v && d.conf[i]! >= 50).length
    const { rows, rest, total } = scheduleRows(d, 0.2)
    expect(total).toBe(scored)
    expect(total).toBeLessThan([...d.striatal!].filter(Boolean).length)
    expect(rest.types).toBeGreaterThan(0)
    expect(rows.reduce((a, r) => a + r.share, 0) + rest.share).toBeCloseTo(1, 6)
  })
  it('names eccentric spiny neurons in the schedule’s group column', () => {
    // The "other neuron" tenth of the cells, renamed as eccentric spiny neurons.
    const d = section('mouse')
    for (let i = 0; i < d.n; i++) if (i % 10 === 9) d.subclassIndex[i] = 8
    const row = scheduleRows(d).rows.find(r => r.subclass === 'STR Eccentric SPN')!
    expect(row.group).toBe('Other neurons (eccentric spiny)')
    expect(row.mark).toBe('neu')
  })
})

describe('details', () => {
  it('stands two neurons on one ground line at one scale, with their heights', () => {
    const b = buildNeurons({ human: neuron('human', 1000), mouse: neuron('mouse', 400) }, 1000, 600)
    expect(b.texts.some(t => t.text === '1,000 µm')).toBe(true)
    expect(b.texts.some(t => t.text === '400 µm')).toBe(true)
    expect(b.facts[0]).toMatch(/2\.5 times as tall/)
    // Both dimension lines start on the ground line, and their lengths keep the cells' height ratio: one scale.
    const ground = b.strokes.find(s => s.layer === 'ground-line')!.pts[0]![1]! - 6
    const dim = (sp: string) => b.strokes.find(s => s.layer === `${sp}-dimension`)!.pts[0]!
    for (const sp of ['human', 'mouse']) expect(dim(sp)[1]).toBeCloseTo(ground, 6)
    const len = (sp: string) => dim(sp)[1]! - dim(sp)[3]!
    expect(len('human') / len('mouse')).toBeCloseTo(2.5, 6)
    expect(b.scales[0]!.pxPerUm).toBeCloseTo(len('mouse') / 400, 6)
    // The axon is left out unless asked for.
    expect(b.strokes.some(s => s.layer.endsWith('axon'))).toBe(false)
    expect(buildNeurons({ human: neuron('human', 1000), mouse: null }, 1000, 600, { axon: true }).strokes.some(s => s.layer.endsWith('axon'))).toBe(true)
  })
  it('keeps both neurons a usable size on a phone', () => {
    const b = buildNeurons({ human: neuron('human', 1000), mouse: neuron('mouse', 400) }, 294, 600)
    const dim = b.strokes.find(s => s.layer === 'human-dimension')!.pts[0]!
    expect(dim[1]! - dim[3]!).toBeGreaterThan(100)
  })
  it('calls out the same window in both species, keeping the cells inside its frame', () => {
    const b = buildDetail({ human: section('human'), mouse: section('mouse') }, 1200, 600)
    for (const sp of ['human', 'mouse']) {
      const frame = b.strokes.find(s => s.layer === `${sp}-detail-frame`)!.pts[0]!
      const [x0, y0, x1, y1] = [frame[0]!, frame[1]!, frame[4]!, frame[5]!]
      const dots = b.dots!.filter(d => d.layer.startsWith(`${sp}-detail`))
      expect(dots.length, sp).toBeGreaterThan(10)
      for (const d of dots) { expect(d.x).toBeGreaterThanOrEqual(x0 - d.r - 1); expect(d.x).toBeLessThanOrEqual(x1 + d.r + 1); expect(d.y).toBeGreaterThanOrEqual(y0 - d.r - 1); expect(d.y).toBeLessThanOrEqual(y1 + d.r + 1) }
      // The count line counts the cells drawn.
      expect(allText(b)).toContain(`${dots.length} typed cells`)
    }
    expect(allText(b)).toMatch(/not per volume/)
  })
  it('sizes the detail frame to the window at the scale it is given', () => {
    // At 0.5 px per µm the 300 µm window is 150 px.
    const b = buildDetail({ human: null, mouse: section('mouse') }, 1200, 900, { scale: 0.5 })
    const frame = b.strokes.find(s => s.layer === 'mouse-detail-frame')!.pts[0]!
    expect(frame[4]! - frame[0]!).toBeCloseTo(150, 6)
    expect(b.scales[0]!.pxPerUm).toBe(0.5)
  })
  it('climbs the scale ladder in steps that match the drawn scales', () => {
    const b = buildLadder(null, section('mouse'), neuron('mouse', 400), null, 1400, 500, s => s.length * 6)
    const steps = b.texts.filter(t => t.text.startsWith('× ')).map(t => t.text)
    const s = b.scales.map(x => x.pxPerUm)
    // Without the brain frame, the steps are section to neighbourhood and neighbourhood to neuron.
    expect(steps).toEqual([stepLabel(s[1]! / s[0]!), stepLabel(s[2]! / s[1]!)])
    expect(stepLabel(14.2)).toBe('× 14')
    expect(stepLabel(0.8)).toBe('× 0.8')
    expect(allText(b)).toMatch(/for scale/)
    expect(allText(b)).toMatch(/Not a striatal cell/)
  })
  it('labels no step into or out of an empty frame', () => {
    // No striatum: frame 3 is empty, so neither arrow next to it may carry a step.
    const b = buildLadder(null, section('mouse', 4000, { striatum: false }), neuron('mouse', 400), null, 1400, 500, s => s.length * 6)
    expect(b.texts.filter(t => t.text.startsWith('× '))).toHaveLength(0)
    expect(allText(b)).toMatch(/No striatum in this section/)
  })
})

describe('clear text at every size (QA of 2026-12-29)', () => {
  const long = (d: SectionData): SectionData => ({ ...d, title: 'Section 54 of 147, CCF AP 4.6 mm (about bregma +0.8 mm)' })
  const human = section('human'), mouse = long(section('mouse')), none = long(section('mouse', 4000, { striatum: false }))
  const frames: [number, number][] = [[1414, 540], [998, 380], [818, 370], [742, 560], [364, 800], [294, 640]]
  it('keeps the cell mix’s key clear of its charts', () => {
    for (const [W, H] of frames) expect(collisions(buildCellMix({ human, mouse }, W, H)), `${W} x ${H}`).toEqual([])
  })
  it('keeps the detail callout’s note clear of its scale bars', () => {
    for (const [W, H] of frames) expect(collisions(buildDetail({ human, mouse }, W, H)), `${W} x ${H}`).toEqual([])
  })
  it('keeps the ladder’s captions clear of the scale bars, and inside what the frame can grow to', () => {
    for (const [W, H] of frames) {
      const b = buildLadder(null, mouse, neuron('mouse', 450), 4600, W, H, s => s.length * 6.4)
      expect(collisions(b), `${W} x ${H}`).toEqual([])
      if (W >= 760) expect(Math.max(...b.texts.map(t => t.y)), `${W} x ${H}`).toBeLessThanOrEqual(H)
    }
  })
  it('never gives a share for a section without striatum', () => {
    const b = buildCellMix({ human, mouse: none }, 1200, 700)
    expect(allText(b)).toMatch(/\(human [\d.]+ % of striatal cells\)/)
    expect(allText(b)).not.toMatch(/mouse 0\.0/)
    expect(allText(buildScheduleSheet({ human, mouse: none }, 1200, 700))).toMatch(/No striatum in this section/)
  })
  it('centres the circuit’s names in their boxes', () => {
    const b = buildCircuit('healthy', 1200, 700)
    const t = b.texts.find(x => x.text === 'Cortex')!, box = b.shapes!.find(x => x.layer === 'box-ctx')!
    expect(t.y).toBeCloseTo((box.pts[1]! + box.pts[5]!) / 2)
  })
  it('keeps Hyperdirect off the line back to the cortex', () => {
    for (const W of [560, 700, 1200]) for (const mode of ['healthy', 'parkinsons'] as const) {
      const b = buildCircuit(mode, W, 520), t = b.texts.find(x => x.text === 'Hyperdirect')!
      const back = Math.max(...b.strokes.find(s => s.layer === 'return')!.pts[0]!.filter((_, i) => i % 2 === 0))
      expect(t.align === 'right' ? t.x : t.x + t.text.length * t.size * 0.5).toBeLessThan(back)
      expect(collisions(b)).toEqual([])
    }
  })
})
