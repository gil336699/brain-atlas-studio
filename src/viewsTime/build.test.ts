import { describe, expect, it } from 'vitest'
import { checkTime, type AgingSample, type TimeSummary } from '../data/time'
import { agingSeries, buildAging, buildDevelopment, DEV_BANDS, devBand, devShares, dissectionOf, neuronShareRange } from './build'

const SUBS = ['061 STR D1 Gaba', '062 STR D2 Gaba', '045 OB-STR-CTX Inh IMN', '319 Astro-TE NN', '327 Oligo NN', '334 Microglia NN']
const smp = (ageGroup: string, region: 'STR - STRv' | 'STR - STRd', sampling: 'all' | 'neurons', counts: number[]): AgingSample => ({ donor: `${ageGroup}-${region}-${sampling}`, region, sampling, age: ageGroup === 'adult' ? 'P58' : 'P545', ageGroup, sex: 'F', n: counts.reduce((a, v) => a + v, 0), counts })
function summary(): TimeSummary {
  return checkTime({
    schema: 'brain-atlas-studio/time-summary', version: 1, built: '2026-11-20',
    aging: {
      dataset: 'Zeng-Aging-Mouse-10Xv3', files: [], subclasses: SUBS, samples: [
        // Unsorted: neurons 40 % of cells ventrally, 4 % dorsally, at both ages.
        smp('adult', 'STR - STRv', 'all', [200, 180, 20, 300, 180, 120]), smp('aged', 'STR - STRv', 'all', [200, 190, 10, 300, 180, 120]),
        smp('adult', 'STR - STRd', 'all', [20, 18, 2, 520, 260, 180]), smp('aged', 'STR - STRd', 'all', [21, 18, 1, 520, 260, 180]),
        // Sorted for neurons: immature neurons 3 % of dorsal neurons young, 1 % old.
        smp('adult', 'STR - STRd', 'neurons', [300, 282, 18, 0, 0, 0]), smp('aged', 'STR - STRd', 'neurons', [300, 294, 6, 0, 0, 0]),
        smp('adult', 'STR - STRv', 'neurons', [500, 450, 0, 0, 0, 0]), smp('aged', 'STR - STRv', 'neurons', [520, 480, 0, 0, 0, 0]),
      ],
    },
    development: {
      dataset: 'Developing-Mouse-Vis-Cortex-10X', files: [],
      subclasses: [{ class: 'NEC', subclass: 'NEC' }, { class: 'CTX-MGE GABA', subclass: 'MGE GABA RG' }, { class: 'CR Glut', subclass: 'IMN CR' }, { class: 'IT Glut', subclass: 'L2/3 IT CTX Glut' }, { class: 'Vascular', subclass: 'VLMC NN' }, { class: 'Something new', subclass: 'X' }],
      donors: [
        { donor: 'c', age: 'P7', ageBin: '7', days: 26, dissection: 'Visual areas', n: 100, counts: [0, 0, 0, 90, 5, 5] },
        { donor: 'a', age: 'E11.5', ageBin: 'E11', days: 11.5, dissection: 'brain', n: 100, counts: [30, 10, 10, 0, 50, 0] },
        { donor: 'b', age: 'E13.5', ageBin: 'E13', days: 13.5, dissection: 'Cerebrum - Brain stem', n: 100, counts: [40, 10, 10, 20, 20, 0] },
      ],
    },
  })
}
const allText = (b: { texts: { text: string }[] }) => b.texts.map(t => t.text).join(' ')

describe('the striatum in old age', () => {
  it('keeps ventral and dorsal samples apart, with neuron types from neuron-sorted libraries', () => {
    const se = agingSeries(summary())
    const imn = se.find(s => s.key === 'imn')!, astro = se.find(s => s.key === 'astro')!
    expect(imn.values.adult.dorsal).toEqual([0.03])
    expect(imn.values.aged.dorsal).toEqual([0.01])
    expect(imn.values.adult.ventral).toEqual([0])
    // Astrocytes are 300 of 600 non-neuronal cells ventrally, whatever the share of neurons.
    expect(astro.values.adult.ventral[0]).toBeCloseTo(0.5, 9)
    expect(astro.values.aged.dorsal[0]).toBeCloseTo(520 / 960, 9)
  })
  it('says that unsorted samples hold few neurons, most of all dorsally, at both ages', () => {
    expect(neuronShareRange(summary(), 'STR - STRd')).toEqual([40 / 1000, 40 / 1000])
    const b = buildAging(summary(), 1280, 700)
    expect(allText(b)).toMatch(/most of all in the dorsal striatum \(4–4 % of cells at both ages, against 40–40 % in the ventral striatum\)/)
    expect(allText(b)).toMatch(/Dorsal samples take in the deep cortex/)
    expect(b.facts[0]).toBe('Immature neurons in the dorsal striatum, median share of neurons: 3.0 % at about 2 months, 1.0 % at about 18 months.')
    // Four columns per panel: young and old, each ventral then dorsal; dorsal dots are rings.
    expect(b.dots!.filter(d => d.layer === 'aging-d1-samples' && d.ring)).toHaveLength(2)
  })
})

describe('the cortex from embryo to adult', () => {
  it('files progenitors and immature cells by subclass, and unknown classes with the last band', () => {
    const key = (k: number) => DEV_BANDS[k]!.key
    expect(key(devBand('CTX-MGE GABA', 'MGE GABA RG'))).toBe('prog')
    expect(key(devBand('CR Glut', 'IMN CR'))).toBe('imn')
    expect(key(devBand('IT Glut', 'L2/3 IT CTX Glut'))).toBe('glut')
    expect(key(devBand('Something new', 'X'))).toBe('other')
  })
  it('names each dissection in three steps', () => {
    expect(dissectionOf('brain')).toBe('Whole brain')
    expect(dissectionOf('Cerebrum - Brain stem')).toBe('Cerebrum and brainstem')
    expect(dissectionOf('Primary visual area')).toBe('Visual cortex')
    expect(dissectionOf('Visual areas - Posterior parietal association areas')).toBe('Visual cortex')
  })
  it('orders the bars by age, marks birth, and says what each run of mice was dissected from', () => {
    for (const d of devShares(summary())) expect(d.shares.reduce((a, v) => a + v, 0)).toBeCloseTo(1, 9)
    const b = buildDevelopment(summary(), 1200, 600)
    const ages = b.texts.filter(t => ['E11.5', 'E13.5', 'P7'].includes(t.text))
    expect(ages.map(t => t.text)).toEqual(['E11.5', 'E13.5', 'P7'])
    const birth = b.strokes.find(s => s.layer === 'dev-birth')!.pts[0]![0]!
    expect(birth).toBeGreaterThan(ages[1]!.x)
    expect(birth).toBeLessThan(ages[2]!.x)
    expect(b.strokes.filter(s => s.layer === 'dev-dissections')).toHaveLength(3)
    expect(allText(b)).toMatch(/whole brain at E11\.5, cerebrum and brainstem at E13\.5, visual cortex at P7/)
    expect(allText(b)).toMatch(/The first 1 mice are whole brains/)
    expect(b.facts[0]).toBe('Progenitors are 40 % of the cells at E11.5 and 0.0 % at P7.')
  })
})
