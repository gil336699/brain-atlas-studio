// Phase 6, time: V-19 the aging mouse striatum and V-20 the developing mouse
// cortex, built as geometry like the other drawings.
import type { AgingSample, TimeSummary } from '../data/time'
import { emptyBuilt as empty, median, niceStep, wrap } from '../draw/chart'
import { ACCENT, INK, SUB } from '../draw/tokens'
import type { Built3D } from '../views3d/build'
import { stripChart, type Strip } from '../viewsDisease/build'

const pct = (v: number) => (Number.isFinite(v) ? `${(v * 100).toFixed(v < 0.1 ? 1 : 0)} %` : 'n/a')
/** Whole mouse brain taxonomy subclasses whose names end in NN are non-neuronal. */
const isNonNeuron = (subclass: string) => / NN$/.test(subclass)
const AGES = [{ key: 'adult', label: 'About 2 months' }, { key: 'aged', label: 'About 18 months' }] as const
const REGIONS = [{ key: 'STR - STRv', label: 'ventral' }, { key: 'STR - STRd', label: 'dorsal' }] as const

export interface AgingSeries {
  key: string
  label: string
  within: 'neurons' | 'other'
  /** Shares by age and region: young and old, each ventral then dorsal. */
  values: Record<'adult' | 'aged', Record<'ventral' | 'dorsal', number[]>>
}
const within = (A: TimeSummary['aging'], s: AgingSample, names: string[], neurons: boolean) => {
  let part = 0, whole = 0
  s.counts.forEach((c, i) => { const sc = A.subclasses[i]!; if (isNonNeuron(sc) !== neurons) { whole += c; if (names.includes(sc)) part += c } })
  return whole ? part / whole : NaN
}
/**
 * V-19's series. Neuron types are shares of the neurons in libraries sorted for
 * neurons, the other types shares of the non-neuronal cells in unsorted
 * libraries: unsorted samples hold few neurons, most of all in the dorsal
 * striatum. Ventral and dorsal samples stay apart, because the dorsal ones
 * take in the deep cortex above the striatum.
 */
export function agingSeries(t: TimeSummary): AgingSeries[] {
  const A = t.aging
  const defs: { key: string; label: string; within: 'neurons' | 'other'; names: string[] }[] = [
    { key: 'd1', label: 'D1 spiny neurons', within: 'neurons', names: ['061 STR D1 Gaba'] },
    { key: 'd2', label: 'D2 spiny neurons', within: 'neurons', names: ['062 STR D2 Gaba'] },
    { key: 'imn', label: 'Immature neurons', within: 'neurons', names: ['045 OB-STR-CTX Inh IMN'] },
    { key: 'astro', label: 'Astrocytes', within: 'other', names: ['319 Astro-TE NN', '318 Astro-NT NN'] },
    { key: 'oligo', label: 'Oligodendrocytes', within: 'other', names: ['327 Oligo NN'] },
    { key: 'micro', label: 'Microglia', within: 'other', names: ['334 Microglia NN'] },
  ]
  return defs.map(def => {
    const pick = (age: string, region: string) => A.samples
      .filter(s => s.ageGroup === age && s.region === region && s.sampling === (def.within === 'neurons' ? 'neurons' : 'all'))
      .map(s => within(A, s, def.names, def.within === 'neurons')).filter(Number.isFinite)
    const values = Object.fromEntries(AGES.map(a => [a.key, Object.fromEntries(REGIONS.map(r => [r.label, pick(a.key, r.key)]))])) as AgingSeries['values']
    return { key: def.key, label: def.label, within: def.within, values }
  })
}
/** The share of neurons among all cells in unsorted samples, lowest and highest, by region (both ages). */
export function neuronShareRange(t: TimeSummary, region: string): [number, number] {
  const v = t.aging.samples.filter(s => s.sampling === 'all' && s.region === region).map(s => s.counts.reduce((a, c, i) => a + (isNonNeuron(t.aging.subclasses[i]!) ? 0 : c), 0) / s.n)
  return v.length ? [Math.min(...v), Math.max(...v)] : [NaN, NaN]
}

/** V-19: six cell types of the mouse striatum at about 2 months and about 18 months, ventral and dorsal apart. */
export function buildAging(t: TimeSummary, W: number, H: number): Built3D {
  const b = empty(W, H)
  const series = agingSeries(t)
  const mice = (g: string) => new Set(t.aging.samples.filter(s => s.ageGroup === g).map(s => s.donor)).size
  const cols = W >= 900 ? 3 : W >= 540 ? 2 : 1, rows = Math.ceil(series.length / cols)
  const chars = Math.max(34, Math.floor((W - 24) / 6.4))
  const [d0, d1] = neuronShareRange(t, 'STR - STRd'), [v0, v1] = neuronShareRange(t, 'STR - STRv')
  const range = (a: number, c: number) => (Number.isFinite(a) && Number.isFinite(c) ? `${Math.round(a * 100)}–${Math.round(c * 100)} %` : 'no samples')
  const notes = [
    'Each dot is one sample of one mouse: the ventral striatum (filled) or the dorsal striatum (ring). The bar is the median.',
    `Neuron types are shares of the neurons in libraries sorted for neurons; the other types are shares of the non-neuronal cells in unsorted libraries. Unsorted samples hold few neurons, most of all in the dorsal striatum (${range(d0, d1)} of cells at both ages, against ${range(v0, v1)} in the ventral striatum), so the share of neurons itself is not drawn. Dorsal samples take in the deep cortex above the striatum, so their spiny-neuron shares are too low: compare young with old within each region.`,
  ].map(x => wrap(x, chars))
  const noteH = notes.reduce((a, l) => a + l.length * 15 + 6, 0)
  b.texts.push({ text: 'The mouse striatum in youth and old age', x: 12, y: 16, size: 13, weight: 700 })
  const sub = wrap(`${mice('adult')} young adult mice (about 2 months) and ${mice('aged')} old mice (about 18 months)`, chars)
  sub.forEach((l, i) => b.texts.push({ text: l, x: 12, y: 34 + i * 15, size: 11.5, color: SUB }))
  const top = 52 + (sub.length - 1) * 15, gx = 22, gy = 18
  const pw = (W - 24 - gx * (cols - 1)) / cols, ph = Math.max(170, (H - top - noteH - 30 - gy * (rows - 1)) / rows)
  series.forEach((se, k) => {
    const c = k % cols, r = Math.floor(k / cols), x = 12 + c * (pw + gx), y = top + r * (ph + gy)
    b.texts.push({ text: se.label, x, y: y + 4, size: 12, weight: 600 })
    b.texts.push({ text: se.within === 'neurons' ? 'share of neurons' : 'share of non-neuronal cells', x, y: y + 20, size: 10.5, color: SUB })
    const strips: Strip[] = AGES.flatMap(a => REGIONS.map(rg => {
      const v = se.values[a.key][rg.label]
      return { label: a.key === 'adult' ? '2 mo' : '18 mo', sub: `${rg.label} (${v.length})`, values: v, ring: v.map(() => rg.label === 'dorsal') }
    }))
    stripChart(b, x - 8, y + 26, pw + 8, ph - 30, strips, `aging-${se.key}`)
  })
  let ny = top + rows * ph + (rows - 1) * gy + 14
  for (const lines of notes) { for (const l of lines) { b.texts.push({ text: l, x: 12, y: ny, size: 11, color: SUB }); ny += 15 } ny += 6 }
  const imn = series.find(s => s.key === 'imn')!
  const young = median(imn.values.adult.dorsal), old = median(imn.values.aged.dorsal)
  b.facts.push(`Immature neurons in the dorsal striatum, median share of neurons: ${pct(young)} at about 2 months, ${pct(old)} at about 18 months.`)
  b.alt = [`Six small dot charts of the mouse striatum, young adult against old, ventral and dorsal samples apart: ${series.map(s => `${s.label.toLowerCase()}, ventral ${pct(median(s.values.adult.ventral))} young and ${pct(median(s.values.aged.ventral))} old`).join('; ')}.`]
  return b
}

/** V-20's bands: classes of the developing visual cortex taxonomy, grouped, with a tone that reads in grey. */
export const DEV_BANDS = [
  { key: 'prog', label: 'Progenitors', classes: ['NEC', 'RG', 'IP', 'Glioblast'], fill: '#D9D9DE' },
  { key: 'imn', label: 'Immature neurons', classes: ['IMN'], fill: '#F4C9C4' },
  { key: 'glut', label: 'Excitatory neurons', classes: ['IT Glut', 'nonIT Glut', 'CR Glut'], fill: ACCENT },
  { key: 'gaba', label: 'Inhibitory neurons', classes: ['CTX-MGE GABA', 'CTX-CGE GABA', 'CNU-MGE GABA'], fill: '#E3877D' },
  { key: 'astro', label: 'Astrocytes and ependymal cells', classes: ['Astro-Epen'], fill: '#AEAEB2' },
  { key: 'oligo', label: 'Oligodendrocyte lineage', classes: ['OPC-Oligo'], fill: '#6E6E73' },
  { key: 'other', label: 'Meninges, vessel and immune cells', classes: ['Immune', 'Vascular'], fill: '#3A3A3C' },
] as const

/**
 * The band of a type. The taxonomy files a few progenitors and immature cells
 * under neuron classes (such as MGE GABA RG, radial glia of the medial
 * ganglionic eminence, and IMN CR, immature Cajal-Retzius cells), so the
 * subclass name decides those; otherwise the class does, and a class not
 * listed counts with the last band.
 */
export function devBand(cls: string, subclass: string): number {
  const by = (key: string) => DEV_BANDS.findIndex(b => b.key === key)
  if (/(^| )RG$/.test(subclass)) return by('prog')
  if (/^IMN( |$)/.test(subclass)) return by('imn')
  const k = DEV_BANDS.findIndex(b => (b.classes as readonly string[]).includes(cls))
  return k < 0 ? DEV_BANDS.length - 1 : k
}

/** What a mouse's libraries were dissected from, in three steps: whole brain, cerebrum and brainstem, visual cortex. */
export function dissectionOf(names: string): string {
  if (/visual/i.test(names)) return 'Visual cortex'
  if (/cerebrum/i.test(names)) return 'Cerebrum and brainstem'
  if (/brain/i.test(names)) return 'Whole brain'
  return names || 'Not recorded'
}

/** Each donor's shares by band, in DEV_BANDS order. */
export function devShares(t: TimeSummary): { donor: string; age: string; days: number; n: number; dissection: string; shares: number[] }[] {
  const band = t.development.subclasses.map(s => devBand(s.class, s.subclass))
  return t.development.donors.map(d => {
    const sums = new Array<number>(DEV_BANDS.length).fill(0)
    d.counts.forEach((c, i) => { sums[band[i]!]! += c })
    const n = sums.reduce((a, v) => a + v, 0)
    return { donor: d.donor, age: d.age, days: d.days, n, dissection: dissectionOf(d.dissection ?? ''), shares: sums.map(v => (n ? v / n : 0)) }
  })
}

/** V-20: the developing mouse cortex, one stacked bar per mouse from embryo to adult. */
export function buildDevelopment(t: TimeSummary, W: number, H: number): Built3D {
  const b = empty(W, H)
  const ds = devShares(t).sort((a, c) => a.days - c.days)
  const chars = Math.max(34, Math.floor((W - 24) / 6.4))
  // Runs of mice with the same dissection, for the brackets under the bars.
  const runs: { label: string; from: number; to: number }[] = []
  ds.forEach((d, i) => { const r = runs[runs.length - 1]; if (r && r.label === d.dissection) r.to = i; else runs.push({ label: d.dissection, from: i, to: i }) })
  const ages = (r: { from: number; to: number }) => (r.from === r.to ? ds[r.from]!.age : `${ds[r.from]!.age}–${ds[r.to]!.age}`)
  const other = DEV_BANDS.findIndex(x => x.key === 'other')
  const whole = runs.find(r => r.label === 'Whole brain')
  const beforeCortex = runs.findIndex(r => r.label === 'Visual cortex')
  const earlyBars = beforeCortex < 0 ? 0 : runs.slice(0, beforeCortex).reduce((a, r) => a + r.to - r.from + 1, 0)
  // The key and notes are laid out first, so the bars fit above them.
  let keyRows = 1, lx = 12
  for (const k of DEV_BANDS) { const w = k.label.length * 6.6 + 34; if (lx + w > W - 12) { keyRows++; lx = 12 } lx += w }
  const notes = [
    `Each bar is one mouse, in age order (evenly spaced, not to a time scale), from libraries that sampled every cell: ${runs.filter((r, i, a) => a.findIndex(x => x.label === r.label) === i).map(r => `${r.label.toLowerCase()} at ${ages({ from: r.from, to: runs.filter(x => x.label === r.label).at(-1)!.to })}`).join(', ')}. The authors kept only cortical neural cells (Gao et al. 2025).`,
    ...(whole ? [`The first ${whole.to - whole.from + 1} mice are whole brains with their non-cortical neural cells removed, so the meninges and vessels of the whole brain are about ${pct(median(ds.slice(whole.from, whole.to + 1).map(d => d.shares[other]!)))} of what remains${earlyBars ? `; the first ${earlyBars} bars also include the ganglionic eminences, where inhibitory neurons are born` : ''}.`] : []),
    'Excitatory neurons are born before birth from the cortex’s own progenitors; inhibitory neurons are born outside the cortex, in the ganglionic eminences, and migrate in; most astrocytes and oligodendrocytes appear after birth.',
  ].flatMap(x => wrap(x, chars))
  const bottom = 64 + keyRows * 20 + notes.length * 15 + 12
  b.texts.push({ text: 'The mouse cortex from embryo to adult', x: 12, y: 16, size: 13, weight: 700 })
  const sub = wrap(`${ds.length} mice; ${ds.reduce((a, d) => a + d.n, 0).toLocaleString('en-US')} cells; share of each mouse’s cells`, chars)
  sub.forEach((l, i) => b.texts.push({ text: l, x: 12, y: 34 + i * 15, size: 11.5, color: SUB }))
  const ax = 52, ay = 56 + (sub.length - 1) * 15, aw = W - ax - 16, ah = Math.max(120, H - ay - bottom)
  const bw = aw / Math.max(1, ds.length), gap = Math.min(2, bw * 0.15)
  b.strokes.push({ pts: [[ax, ay, ax, ay + ah, ax + aw, ay + ah]], pen: 1, color: INK, layer: 'dev-axis' })
  for (let v = 0; v <= 1 + 1e-9; v += niceStep(1, 4)) {
    const y = ay + ah - v * ah
    b.strokes.push({ pts: [[ax - 4, y, ax, y]], pen: 1, color: INK, layer: 'dev-axis' })
    b.texts.push({ text: `${Math.round(v * 100)} %`, x: ax - 7, y: y + 4, size: 11, align: 'right', color: SUB })
  }
  let lastLabel = -Infinity, birthX: number | null = null
  ds.forEach((d, i) => {
    const x0 = ax + i * bw + gap / 2, w = bw - gap
    let y = ay + ah
    d.shares.forEach((s, k) => {
      if (s <= 0) return
      const h = s * ah
      b.shapes!.push({ pts: [x0, y - h, x0 + w, y - h, x0 + w, y, x0, y], fill: DEV_BANDS[k]!.fill, layer: `dev-${DEV_BANDS[k]!.key}` })
      y -= h
    })
    if (birthX === null && d.days >= 19) birthX = ax + i * bw
    const cx = x0 + w / 2
    if (cx - lastLabel >= 34) { b.texts.push({ text: d.age, x: cx, y: ay + ah + 15, size: 10, align: 'center', color: SUB }); lastLabel = cx }
  })
  if (birthX !== null) {
    b.strokes.push({ pts: [[birthX, ay - 6, birthX, ay + ah + 24]], pen: 2, color: INK, dash: [4, 3], layer: 'dev-birth' })
    b.texts.push({ text: 'Birth', x: birthX + 4, y: ay - 8, size: 11, weight: 600 })
  }
  // Brackets under the ages: what each run of mice was dissected from.
  const by = ay + ah + 26
  for (const r of runs) {
    const x0 = ax + r.from * bw + 1, x1 = ax + (r.to + 1) * bw - 1
    b.strokes.push({ pts: [[x0, by - 4, x0, by, x1, by, x1, by - 4]], pen: 1, color: SUB, layer: 'dev-dissections' })
    // Short names under narrow brackets; the note below gives them in full.
    const short: Record<string, string> = { 'Whole brain': 'Brain', 'Cerebrum and brainstem': 'Cerebrum, stem', 'Visual cortex': 'Visual cortex' }
    const label = [r.label, short[r.label] ?? r.label].find(l => x1 - x0 >= l.length * 5.2) ?? ''
    if (label) b.texts.push({ text: label, x: (x0 + x1) / 2, y: by + 13, size: 10, align: 'center', color: SUB })
  }
  let ky = by + 40
  lx = 12
  for (const k of DEV_BANDS) {
    const w = k.label.length * 6.6 + 34
    if (lx + w > W - 12) { lx = 12; ky += 20 }
    b.shapes!.push({ pts: [lx, ky - 9, lx + 12, ky - 9, lx + 12, ky + 3, lx, ky + 3], fill: k.fill, layer: 'key' })
    b.texts.push({ text: k.label, x: lx + 18, y: ky + 1, size: 11.5 })
    lx += w
  }
  notes.forEach((l, i) => b.texts.push({ text: l, x: 12, y: ky + 24 + i * 15, size: 11, color: SUB }))
  const first = ds[0], last = ds[ds.length - 1]
  if (first && last) {
    const prog = DEV_BANDS.findIndex(x => x.key === 'prog')
    b.facts.push(`Progenitors are ${pct(first.shares[prog]!)} of the cells at ${first.age} and ${pct(last.shares[prog]!)} at ${last.age}.`)
  }
  b.alt = [`Stacked bars, one per mouse from ${first?.age ?? ''} to ${last?.age ?? ''}: the share of each mouse’s cells in ${DEV_BANDS.map(x => x.label.toLowerCase()).join(', ')}, with the dissection of each run of mice (${runs.map(r => `${r.label.toLowerCase()} ${ages(r)}`).join('; ')}). A dashed line marks birth.`]
  return b
}
