import { describe, expect, it } from 'vitest'
import { parseCrossSpecies, type CrossSpecies } from '../data/crossSpecies'
import type { AnySpecies, SectionData } from '../data/types'
import { collisions } from '../draw/collisions.testkit'
import { buildGeneLens } from '../viewsGene/build'
import { buildFourSpecies, buildMatching, dotRadius, striatumWidth } from './build'

// The three taxonomy files, cut down: two human clusters and one macaque cluster
// in the D1 matrix group, one marmoset astrocyte cluster.
const CLUSTER = 'label,cluster_alias,number_of_cells\nC1,Human-1,300\nC2,Human-2,100\nC3,Macaque-1,50\nC4,Marmoset-9,20\nC5,Human-7,600\n'
const TERMS = 'label,name,cluster_annotation_term_set_label,cluster_annotation_term_set_name,color_hex_triplet,term_order,term_set_order,parent_term_label,parent_term_name,parent_term_set_label\nG1,STRd D1 Matrix SPN,L3,Group,#000,30,3,S1,STR D1 SPN,L2\nG2,Astrocyte,L3,Group,#000,1,3,S2,Astrocyte,L2\n'
const MEM = [
  ',cluster_annotation_term_label,cluster_annotation_term_set_name,cluster_annotation_term_name,cluster_alias,cluster_annotation_term_set_label',
  ...[['Human-1', 'G1'], ['Human-2', 'G1'], ['Macaque-1', 'G1'], ['Marmoset-9', 'G2'], ['Human-7', 'G2']].flatMap(([a, g], i) => g === 'G1'
    ? [`${i}a,x,Group,STRd D1 Matrix SPN,${a},L3`, `${i}b,x,Subclass,STR D1 SPN,${a},L2`, `${i}c,x,Class,CN LGE GABA,${a},L1`, `${i}d,x,Neighborhood,Subpallium GABA,${a},L0`]
    : [`${i}a,x,Group,Astrocyte,${a},L3`, `${i}b,x,Subclass,Astrocyte,${a},L2`, `${i}c,x,Class,Astro-Epen,${a},L1`, `${i}d,x,Neighborhood,Nonneuron,${a},L0`]),
].join('\n')

describe('matching cell types across species', () => {
  it('adds each species’ clusters into the shared groups, in the taxonomy’s order', () => {
    const x = parseCrossSpecies(CLUSTER, TERMS, MEM)
    expect(x.groups.map(g => g.group)).toEqual(['Astrocyte', 'STRd D1 Matrix SPN'])
    expect(x.groups[1]!.counts).toEqual({ Human: 400, Macaque: 50, Marmoset: 0 })
    expect(x.totals).toEqual({ Human: 1000, Macaque: 50, Marmoset: 20 })
    expect(x.groups[1]!.subclass).toBe('STR D1 SPN')
  })
  it('sizes dots by area and marks a group a species lacks', () => {
    expect(dotRadius(0.25, 1, 10)).toBeCloseTo(5, 9)
    expect(dotRadius(0, 1, 10)).toBe(0)
    const b = buildMatching(parseCrossSpecies(CLUSTER, TERMS, MEM), 1200, 600)
    // Human 40 % and macaque 100 % in the D1 group; marmoset has none, drawn as a dash.
    expect(b.strokes.some(s => s.layer === 'marmoset-absent')).toBe(true)
    const red = b.dots!.filter(d => d.color === '#B3241B' && d.layer.endsWith('-shares'))
    expect(red).toHaveLength(2)
    expect(b.facts[0]).toBe('0 of the 2 groups have cells from all three primates in these samples.')
  })
})

describe('four species at one scale', () => {
  const sec = (species: 'human' | 'macaque' | 'marmoset' | 'mouse', size: number) => {
    const n = 100, x = new Float32Array(n), y = new Float32Array(n), striatal = new Uint8Array(n)
    for (let i = 0; i < n; i++) { x[i] = (i % 10) * size / 10; y[i] = Math.floor(i / 10) * size / 10; striatal[i] = i % 10 < 5 ? 1 : 0 }
    return { species, label: species, title: `Plane of ${species}`, n, x, y, group: new Uint8Array(n), conf: new Uint8Array(n).fill(90), subclassIndex: new Uint16Array(n), subclasses: ['x'],
      bbox: [0, 0, size, size] as [number, number, number, number], lines: [{ cls: 'outline' as const, pts: Float32Array.from([0, 0, size, 0, size, size, 0, size]), closed: true }],
      tags: [], midline: null, composition: [], striatal, datasets: [], bytes: 0, fromCache: false, ms: 0 }
  }
  it('draws every section at one scale, in order, and measures each striatum', () => {
    const b = buildFourSpecies({ human: sec('human', 20), macaque: sec('macaque', 10), marmoset: sec('marmoset', 5), mouse: sec('mouse', 2) }, 1400, 600)
    // Each outline is drawn at the same px per mm: widths in px keep the sizes' ratios.
    const width = (sp: string) => { const pl = b.strokes.find(s => s.layer === `${sp}-section-lines`)!.pts[0]!; return pl[2]! - pl[0]! }
    expect(width('human') / width('macaque')).toBeCloseTo(2, 6)
    expect(width('macaque') / width('mouse')).toBeCloseTo(5, 6)
    expect(b.scales).toHaveLength(1)
    expect(b.texts.filter(t => ['Human', 'Macaque', 'Marmoset', 'Mouse'].includes(t.text)).map(t => t.text)).toEqual(['Human', 'Macaque', 'Marmoset', 'Mouse'])
    // Striatal cells span 0 to 0.4 of each section's width.
    expect(striatumWidth(sec('human', 20))).toBeCloseTo(8, 6)
    expect(b.facts[0]).toMatch(/human at least 8\.0 mm, macaque at least 4\.0 mm, marmoset at least 2\.0 mm, mouse 0\.8 mm \(one hemisphere\)/)
  })
  it('keeps small panes as wide as their titles, so labels never collide', () => {
    const b = buildFourSpecies({ human: sec('human', 30), mouse: sec('mouse', 0.5) }, 900, 500)
    const mouse = b.texts.find(t => t.text === 'Mouse')!, human = b.texts.find(t => t.text === 'Plane of human')!
    expect(mouse.x - human.x).toBeGreaterThanOrEqual(human.text.length * 5.9)
  })
  it('stacks the sections one under another on a narrow frame', () => {
    const b = buildFourSpecies({ human: sec('human', 20), mouse: sec('mouse', 2) }, 500, 1200)
    const top = (sp: string) => b.strokes.find(s => s.layer === `${sp}-section-lines`)!.pts[0]!
    expect(top('human')[0]).toBeCloseTo(top('mouse')[0]!, 6)
    expect(top('mouse')[1]!).toBeGreaterThan(Math.max(...top('human').filter((_, i) => i % 2 === 1)))
  })
})

describe('drawings on narrow frames (QA of 2026-12-29)', () => {
  const sec = (species: AnySpecies, w: number, h: number): SectionData => ({
    species: species as SectionData['species'], label: species, title: 'Plane', n: 2, x: Float32Array.from([0, w]), y: Float32Array.from([0, h]), group: new Uint8Array(2), conf: new Uint8Array(2).fill(90),
    subclassIndex: new Uint16Array(2), subclasses: ['a'], bbox: [0, 0, w, h], lines: [], tags: [], midline: null, composition: [], striatal: Uint8Array.from([1, 1]), datasets: [], bytes: 0, fromCache: false, ms: 0,
    genes: { names: ['DRD1', 'DRD2'], values: [Float32Array.from([3, 3]), Float32Array.from([3, 3])] },
  } as unknown as SectionData)
  it('keeps the four species large enough to see, and runs past the frame instead of shrinking', () => {
    const four = { human: sec('human', 24, 30), macaque: sec('macaque', 14, 16), marmoset: sec('marmoset', 6, 8), mouse: sec('mouse', 5, 5) }
    for (const H of [300, 500, 700]) {
      const b = buildFourSpecies(four, 364, H)
      expect(24 * b.scales[0]!.pxPerUm * 1000).toBeGreaterThanOrEqual(0.7 * 340 - 0.01)
      expect(collisions(b)).toEqual([])
    }
  })
  it('keeps the gene lens large enough to see', () => {
    const b = buildGeneLens(sec('macaque', 14, 16), ['DRD1', 'DRD2'], 'Macaque', 294, 380)
    expect(14 * b.scales[0]!.pxPerUm * 1000).toBeGreaterThanOrEqual(0.7 * 270 - 0.01)
  })
  it('puts the schedule’s key under its last row when the schedule is taller than the frame, and centres names on their rows', () => {
    const groups = Array.from({ length: 61 }, (_, i) => ({ group: `Type ${i}`, subclass: 's', cls: 'c', counts: { Human: 5, Macaque: 5, Marmoset: 5 } }))
    const b = buildMatching({ groups, totals: { Human: 305, Macaque: 305, Marmoset: 305 } } as unknown as CrossSpecies, 366, 500)
    const last = b.texts.find(t => t.text === 'Type 60')!, key = b.texts.find(t => t.text.startsWith('Dot area'))!
    expect(key.y).toBeGreaterThan(last.y + 14)
    expect(collisions(b)).toEqual([])
    // TextItem.y is the middle of the text: the same as the middle of the row's dots.
    expect(b.dots!.some(d => d.y === last.y)).toBe(true)
  })
})
