import { describe, expect, it } from 'vitest'
import { checkDisease, type AdDonor, type DiseaseSummary, type PdSample } from '../data/disease'
import { adSeries, buildAlzheimers, buildParkinsons, dispersionIndex, hasLewy, MIN_NEURONS, pdStats, permutationP, spearman, swarm, teamName } from './build'

const SUPERS = ['Oligodendrocyte', 'Astrocyte', 'Splatter', 'Microglia', 'Immune cells (lymphocytes, monocytes)']
/** A nigra sample: `neurons` in the Splatter supercluster, `da` of them dopamine neurons, the rest glia. */
const sample = (id: string, team: string, dx: string, neurons: number, da: number, glia = 1000, o: { immune?: number; lewy?: string } = {}): PdSample => ({
  id, donor: `D${id}`, region: 'substantia nigra', team, dx, lewy: o.lewy ?? 'Not identified', age: '', sex: '', n: neurons + glia + (o.immune ?? 0), da, daSure: da, sup: [glia * 0.7, glia * 0.2, neurons, glia * 0.1, o.immune ?? 0],
})
const TYPES = [
  { supertype: 'D1 a', subclass: 'STR D1 MSN', neighborhood: 'LGE' },
  { supertype: 'D2 a', subclass: 'STR D2 MSN', neighborhood: 'LGE' },
  { supertype: 'Pvalb', subclass: 'CN ST18 GABA', neighborhood: 'MGE' },
  { supertype: 'Micro', subclass: 'Microglia-PVM', neighborhood: 'Immune' },
  { supertype: 'Astro', subclass: 'Astrocyte', neighborhood: 'Astro-Epen' },
  { supertype: 'Oligo', subclass: 'Oligodendrocyte', neighborhood: 'OPC-Oligo' },
]
/** A donor whose microglia rise with the score while the sort keeps neurons at 70 %. */
const donor = (i: number, cps: number): AdDonor => {
  const micro = Math.round(50 + 200 * cps)
  return { id: `H${i}`, adnc: cps < 0.3 ? 'Not AD' : cps < 0.6 ? 'Low' : cps < 0.85 ? 'Intermediate' : 'High', braak: '', thal: '', cps, cognition: '', age: '', sex: '', n: 1000, counts: [300, 300, 100, micro, 300 - micro, 0] }
}
function summary(samples: PdSample[], donors: AdDonor[] = [donor(1, 0.1), donor(2, 0.5), donor(3, 0.9)]): DiseaseSummary {
  return checkDisease({
    schema: 'brain-atlas-studio/disease-summary', version: 1, built: '2026-11-20',
    parkinsons: { dataset: 'ASAP-PMDBS-10X', files: [], dopamineAliases: [1869], superclusters: SUPERS, samples },
    alzheimers: { dataset: 'SEA-AD-CaH-10X', files: [], types: TYPES, donors },
  })
}
const allText = (b: { texts: { text: string }[] }) => b.texts.map(t => t.text).join(' ')

describe('Parkinson’s lens', () => {
  const good = 'team_lee_sn_rnaseq', sparse = 'team_jakobsson_sn_rnaseq'
  const samples = [
    sample('1', good, 'Healthy Control', 500, 10), sample('2', good, 'No PD nor other neurological disorder', 400, 8),
    sample('3', good, 'Idiopathic Parkinson\'s disease', 500, 2), sample('4', good, 'Parkinson\'s disease', 600, 3),
    sample('5', good, 'Healthy Control', 50, 5),
    sample('6', sparse, 'Healthy Control', 10, 0), sample('7', sparse, 'Idiopathic Parkinson\'s disease', 12, 0),
    sample('8', good, 'Other neurological disorder', 500, 9),
  ]
  it('shares dopamine neurons among each sample’s neurons, by diagnosis', () => {
    const st = pdStats(summary(samples))
    const c = st.groups.find(g => g.key === 'control')!, p = st.groups.find(g => g.key === 'pd')!
    expect(c.shares.sort()).toEqual([0.02, 0.02])
    expect(p.shares.sort()).toEqual([0.004, 0.005])
    // No prodromal samples here, so no empty prodromal column; other diagnoses are left out.
    expect(st.groups.map(g => g.key)).toEqual(['control', 'pd'])
    expect(st.samples).toBe(4)
  })
  it('leaves out a team whose samples hold almost no neurons, and samples with too few neurons, and says so', () => {
    const st = pdStats(summary(samples))
    expect(st.leftOut).toEqual([{ team: sparse, samples: 2, neuronShare: expect.closeTo(0.0109, 3) as unknown as number }])
    expect(st.fewNeurons).toBe(1)
    const b = buildParkinsons(summary(samples), 1280, 660)
    expect(allText(b)).toMatch(/Left out: 2 samples from the Jakobsson team/)
    expect(allText(b)).toMatch(new RegExp(`1 with fewer than ${MIN_NEURONS} neurons`))
    expect(allText(b)).toMatch(/1 from donors with another neurological disorder/)
    expect(allText(b)).toMatch(/All drawn samples are from the Lee team/)
    expect(teamName(good)).toBe('Lee')
  })
  it('claims a loss only when a permutation test supports it', () => {
    // Two against two, every Parkinson's sample lower: 1 split in 6 does as well, p = 0.17, so no claim.
    expect(pdStats(summary(samples)).lowerInPd).toBe(1)
    expect(pdStats(summary(samples)).p).toBeCloseTo(1 / 6, 9)
    expect(allText(buildParkinsons(summary(samples), 1280, 660))).toMatch(/The groups overlap/)
    // Five against five, every Parkinson's sample lower: p = 1/252, and the drawing says so.
    const many = [...Array(5)].flatMap((_, i) => [sample(`c${i}`, good, 'Healthy Control', 500, 10 + i), sample(`p${i}`, good, 'Parkinson\'s disease', 500, 2 + i)])
    const st = pdStats(summary(many))
    expect(st.p).toBeCloseTo(1 / 252, 9)
    expect(allText(buildParkinsons(summary(many), 1280, 660))).toMatch(/lower shares more often than chance/)
    expect(permutationP([1, 2], [3, 4])).toBeCloseTo(1 / 6, 9)
  })
  it('does not count immune cells as neurons', () => {
    // 400 neurons and 100 immune cells: the share is of the 400.
    const st = pdStats(summary([sample('1', good, 'Healthy Control', 400, 8, 1000, { immune: 100 }), sample('2', good, 'Parkinson\'s disease', 400, 4)]))
    expect(st.groups.find(g => g.key === 'control')!.shares).toEqual([0.02])
  })
  it('notes the donors without a diagnosis who carry Lewy pathology', () => {
    const withLewy = [sample('1', good, 'Healthy Control', 500, 10, 1000, { lewy: 'Limbic (Transitional)' }), sample('2', good, 'Healthy Control', 500, 9), sample('3', good, 'Parkinson\'s disease', 500, 3)]
    expect(pdStats(summary(withLewy)).lewyControls).toBe(1)
    expect(allText(buildParkinsons(summary(withLewy), 1280, 660))).toMatch(/1 of the 2 donors without a Parkinson’s diagnosis have Lewy pathology/)
    expect(hasLewy('Not identified')).toBe(false)
    expect(hasLewy('Unknown')).toBe(false)
    expect(hasLewy('Absent')).toBe(false)
    expect(hasLewy('Olfactory bulb only')).toBe(true)
    expect(hasLewy('Brainstem predominant')).toBe(true)
  })
  it('draws one dot per kept sample, with the circuit beside it', () => {
    const b = buildParkinsons(summary(samples), 1280, 660)
    expect(b.dots!.filter(d => d.layer === 'dopamine-share-samples')).toHaveLength(4)
    expect(b.shapes!.some(s => s.layer === 'box-snc' && s.dash)).toBe(true)
    expect(b.alt!.join(' ')).toMatch(/4 substantia nigra samples/)
  })
  it('places dots side by side when their values are close, so none hide another', () => {
    const dx = swarm([10, 10, 10, 30], 3, 50)
    const placed = [10, 10, 10, 30].map((y, i) => ({ x: dx[i]!, y }))
    for (let i = 0; i < placed.length; i++) for (let j = i + 1; j < placed.length; j++) expect(Math.hypot(placed[i]!.x - placed[j]!.x, placed[i]!.y - placed[j]!.y)).toBeGreaterThanOrEqual(6)
  })
})

describe('Alzheimer’s lens', () => {
  it('measures each type within its own group, so the neuron sort does not set the share', () => {
    const se = adSeries(summary([sample('1', 'team_lee_sn_rnaseq', 'Healthy Control', 500, 10)]))
    const d1 = se.find(x => x.key === 'd1')!, micro = se.find(x => x.key === 'micro')!
    // D1 is 300 of 700 neurons at every score; microglia are 50 + 200 × score of the 300 other cells.
    for (const p of d1.points) expect(p.share).toBeCloseTo(300 / 700, 9)
    expect(micro.points.map(p => p.share)).toEqual([70 / 300, 150 / 300, 230 / 300])
    expect(micro.rho).toBeCloseTo(1, 9)
    expect(Number.isNaN(d1.rho)).toBe(true)
  })
  it('names the type that moves with the score, and says when none does', () => {
    const rising = buildAlzheimers(summary([sample('1', 'team_lee_sn_rnaseq', 'Healthy Control', 500, 10)], [donor(1, 0.1), donor(2, 0.5), donor(3, 0.9), donor(4, 0.95)]), 1280, 700)
    expect(rising.facts[0]).toMatch(/microglia and immune cells \(\+1\.00\)/)
    expect(allText(rising)).toMatch(/microglia and immune cells change most with the score/)
    // Microglia 101, 103, 100, 102 of 300 against rising scores: a rank correlation of 0.
    const flat = [0.1, 0.4, 0.7, 0.9].map((c, i) => { const m = [101, 103, 100, 102][i]!; return { ...donor(i, c), counts: [300, 300, 100, m, 300 - m, 0] } })
    expect(allText(buildAlzheimers(summary([sample('1', 'team_lee_sn_rnaseq', 'Healthy Control', 500, 10)], flat), 1280, 700))).toMatch(/none of these six groups moves clearly/)
  })
  it('ranks ties fairly in the rank correlation', () => {
    expect(spearman([1, 2, 3, 4], [10, 20, 30, 40])).toBeCloseTo(1, 9)
    expect(spearman([1, 2, 3, 4], [40, 30, 20, 10])).toBeCloseTo(-1, 9)
    expect(spearman([1, 2, 3, 4], [1, 1, 2, 2])).toBeCloseTo(0.894, 3)
  })
})

describe('how much the shares vary', () => {
  it('is about 1 for counting noise alone and large when samples truly differ', () => {
    // Every sample at the pooled share exactly: no spread at all.
    expect(dispersionIndex([10, 10, 10], [500, 500, 500])).toBeCloseTo(0, 9)
    // Shares of 0.4 % and 4 % in samples of 500 neurons: far beyond counting noise.
    expect(dispersionIndex([2, 20, 2, 20], [500, 500, 500, 500])).toBeGreaterThan(5)
  })
})

describe('the statistics behind the verdicts', () => {
  it('samples splits soundly when there are too many to list, and never gives p = 0', () => {
    // 13 against 13: over ten million splits, so 20,000 are sampled.
    const a = Array.from({ length: 13 }, (_, i) => i), b = Array.from({ length: 13 }, (_, i) => i + 0.5)
    const same = permutationP(a, b)
    expect(same).toBeGreaterThan(0.3); expect(same).toBeLessThan(0.7)
    const apart = permutationP(a, b.map(v => v + 100))
    expect(apart).toBeGreaterThan(0); expect(apart).toBeLessThan(0.001)
  })
  it('gives tied values their mean rank', () => {
    // Ranks of y with ties averaged are 2, 2, 2, 4, 5: rho = 8 / sqrt(80).
    expect(spearman([1, 2, 3, 4, 5], [1, 1, 1, 2, 3])).toBeCloseTo(8 / Math.sqrt(80), 4)
  })
  it('divides the dispersion by the degrees of freedom', () => {
    // Pooled share 0.022: each sample contributes 81 / (500 × 0.022 × 0.978); four samples, three degrees of freedom.
    expect(dispersionIndex([2, 20, 2, 20], [500, 500, 500, 500])).toBeCloseTo((4 * 81) / (500 * 0.022 * 0.978) / 3, 6)
  })
  it('keys the verdict on the group that varies most', () => {
    // Controls vary as counting predicts; the Parkinson's samples vary far more.
    const good = 'team_lee_sn_rnaseq'
    const xs = [
      ...[10, 11, 10, 9, 10].map((d, i) => sample(`c${i}`, good, 'Healthy Control', 500, d)),
      ...[1, 40, 2, 35, 3].map((d, i) => sample(`p${i}`, good, 'Parkinson\'s disease', 500, d)),
    ]
    expect(allText(buildParkinsons(summary(xs), 1280, 660))).toMatch(/far more than counting/)
  })
  it('counts only kept teams’ samples with another diagnosis', () => {
    const xs = [
      sample('1', 'team_lee_sn_rnaseq', 'Healthy Control', 500, 10), sample('2', 'team_lee_sn_rnaseq', 'Parkinson\'s disease', 500, 3),
      sample('3', 'team_jakobsson_sn_rnaseq', 'Other neurological disorder', 10, 0), sample('4', 'team_jakobsson_sn_rnaseq', 'Healthy Control', 10, 0),
    ]
    expect(pdStats(summary(xs)).otherDx).toBe(0)
  })
  it('leaves out Alzheimer’s donors without a score', () => {
    const donors = [donor(1, 0.1), donor(2, 0.5), { ...donor(3, 0.9), cps: null }]
    for (const se of adSeries(summary([sample('1', 'team_lee_sn_rnaseq', 'Healthy Control', 500, 10)], donors))) expect(se.points).toHaveLength(2)
  })
})
