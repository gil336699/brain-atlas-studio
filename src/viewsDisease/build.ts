// Phase 5, the disease lens, built as geometry like the other drawings:
// V-12 the basal ganglia loop in Parkinson's beside the measured loss of
// dopamine neurons in the substantia nigra (ASAP), and V-18 the caudate's cell
// mix across the course of Alzheimer's disease (SEA-AD).
import { PD_GROUPS, pdGroupOf, type DiseaseSummary, type PdGroup } from '../data/disease'
import { emptyBuilt as empty, median, niceStep, placeBuilt, wrap } from '../draw/chart'
import { ACCENT, INK, SUB } from '../draw/tokens'
import type { Built3D } from '../views3d/build'
import { buildCircuit } from '../viewsDiagram/build'

const DOT = '#6E6E73', RULE = '#D2D2D7'

/**
 * Horizontal offsets for dots on one vertical strip, so none overlap: each dot,
 * taken in order of value, moves to the nearest free place left or right.
 */
export function swarm(ys: number[], r: number, maxDx: number): number[] {
  const order = ys.map((y, i) => [y, i] as const).sort((a, b) => a[0] - b[0])
  const placed: { x: number; y: number }[] = [], out = new Array<number>(ys.length).fill(0)
  const d2 = (2 * r + 0.6) ** 2
  for (const [y, i] of order) {
    let best = 0
    for (let k = 0; k < 400; k++) {
      const x = (k % 2 ? 1 : -1) * Math.ceil(k / 2) * (r * 0.5)
      if (Math.abs(x) > maxDx) { best = Math.max(-maxDx, Math.min(maxDx, x)); break }
      if (placed.every(p => (p.x - x) ** 2 + (p.y - y) ** 2 >= d2)) { best = x; break }
    }
    placed.push({ x: best, y }); out[i] = best
  }
  return out
}

export interface Strip { label: string; sub: string; values: number[]; ring?: boolean[] }
/**
 * A dot strip chart: one column per group, one dot per sample, a short bar at
 * each group's median. Values are shares (0 to 1), drawn as percentages.
 */
export function stripChart(b: Built3D, x: number, y: number, w: number, h: number, strips: Strip[], layer: string, opts: { yMax?: number; r?: number } = {}): void {
  const all = strips.flatMap(s => s.values)
  const top = opts.yMax ?? Math.max(0.01, ...all) * 1.08
  const step = niceStep(top, 4), yMax = Math.ceil(top / step - 1e-9) * step
  const ax = x + 44, aw = w - 52, ah = h - 46, ay = y + 6
  const Y = (v: number) => ay + ah - (v / yMax) * ah
  // Axis, ticks and light rules.
  b.strokes.push({ pts: [[ax, ay, ax, ay + ah, ax + aw, ay + ah]], pen: 1, color: INK, layer: `${layer}-axis` })
  // Decimals from the step, so 2.5 % steps read 2.5, 5.0, 7.5 rather than rounding to 3 and 8.
  const decimals = Number.isInteger(Math.round(step * 1e6) / 1e4) ? 0 : 1
  for (let v = 0; v <= yMax + 1e-9; v += step) {
    const ty = Y(v)
    if (v > 0) b.strokes.push({ pts: [[ax + 1, ty, ax + aw, ty]], pen: 0, color: RULE, layer: `${layer}-rules` })
    b.strokes.push({ pts: [[ax - 4, ty, ax, ty]], pen: 1, color: INK, layer: `${layer}-axis` })
    b.texts.push({ text: `${(v * 100).toFixed(decimals)} %`, x: ax - 7, y: ty + 4, size: 11, align: 'right', color: SUB })
  }
  const cw = aw / strips.length, r = opts.r ?? Math.max(2.4, Math.min(3.6, cw / 26))
  strips.forEach((s, k) => {
    const cx = ax + cw * (k + 0.5)
    const ys = s.values.map(Y), dx = swarm(ys, r, cw * 0.36)
    s.values.forEach((_, i) => b.dots!.push({ x: cx + dx[i]!, y: ys[i]!, r, color: DOT, ring: s.ring?.[i], layer: `${layer}-samples` }))
    if (s.values.length) {
      const my = Y(median(s.values))
      b.strokes.push({ pts: [[cx - cw * 0.3, my, cx + cw * 0.3, my]], pen: 3, color: ACCENT, layer: `${layer}-medians` })
    }
    b.texts.push({ text: s.label, x: cx, y: ay + ah + 18, size: 12, weight: 600, align: 'center' })
    b.texts.push({ text: s.sub, x: cx, y: ay + ah + 34, size: 11, align: 'center', color: SUB })
  })
}

/** Superclusters of the whole human brain taxonomy that are not neurons. */
// The build script counts the Miscellaneous supercluster's immune clusters apart, as immune cells.
const NON_NEURON = new Set(['Astrocyte', 'Oligodendrocyte', 'Oligodendrocyte precursor', 'Committed oligodendrocyte precursor', 'Microglia', 'Vascular', 'Fibroblast', 'Ependymal', 'Choroid plexus', 'Bergmann glia', 'Immune cells (lymphocytes, monocytes)'])
/** A team whose nigra samples hold fewer neurons than this (median share of nuclei) cannot show dopamine neurons. */
export const MIN_NEURON_SHARE = 0.05
/** A sample with fewer neurons than this gives too rough a share to draw. */
export const MIN_NEURONS = 100

export interface PdStats {
  groups: { key: PdGroup; label: string; shares: number[]; donors: number; median: number; da: number; neurons: number }[]
  samples: number
  donors: number
  /** Teams left out because their samples hold almost no neurons. */
  leftOut: { team: string; samples: number; neuronShare: number }[]
  /** Samples left out for having fewer than MIN_NEURONS neurons. */
  fewNeurons: number
  /** Dopamine neurons per kept sample, lowest and highest. */
  daRange: [number, number]
  /**
   * The chance that a Parkinson's sample has a lower share than a control
   * sample (ties count half): 0.5 means the groups overlap completely.
   */
  lowerInPd: number
  /** One-sided permutation p-value for that chance being as high as it is. */
  p: number
  /** Samples left out for another diagnosis (another neurological disorder, Alzheimer's). */
  otherDx: number
  /** Kept control donors with Lewy pathology but no Parkinson's diagnosis (incidental Lewy body disease). */
  lewyControls: number
  /** The teams whose samples are drawn. */
  teams: string[]
  /**
   * How much more the shares vary between samples than counting so few cells
   * would make them: the larger of the groups' dispersion indices, since the
   * group that varies most is what makes the groups overlap (1 means counting
   * noise alone).
   */
  dispersion: number
}

/** Pearson dispersion index of counts `k` out of `n` around their pooled share: 1 for binomial noise alone. */
export function dispersionIndex(k: number[], n: number[]): number {
  const K = k.reduce((a, v) => a + v, 0), N = n.reduce((a, v) => a + v, 0)
  if (k.length < 2 || !N) return NaN
  const p = K / N
  if (p <= 0 || p >= 1) return NaN
  let chi = 0
  for (let i = 0; i < k.length; i++) chi += (k[i]! - n[i]! * p) ** 2 / (n[i]! * p * (1 - p))
  return chi / (k.length - 1)
}

/** Lewy pathology recorded, as opposed to none or unknown. */
export const hasLewy = (v: string) => !!v && !/^(absent|none|no |not |unknown|n\/a)/i.test(v.trim())

/**
 * One-sided permutation p-value for the chance that a value of `lo` is below a
 * value of `hi` (ties half): every split of the pooled values when there are
 * few enough, otherwise 20,000 splits from a fixed seed, so the drawing is the
 * same every time.
 */
export function permutationP(lo: number[], hi: number[]): number {
  const all = [...lo, ...hi], n = all.length, k = lo.length
  if (!k || !hi.length) return NaN
  const auc = (a: number[], b: number[]) => { let s = 0; for (const x of a) for (const y of b) s += x < y ? 1 : x === y ? 0.5 : 0; return s / (a.length * b.length) }
  const obs = auc(lo, hi)
  let total = 0, atLeast = 0
  const choose = (a: number, b: number) => { let r = 1; for (let i = 1; i <= b; i++) r = (r * (a - b + i)) / i; return r }
  if (choose(n, k) <= 200000) {
    const idx = Array.from({ length: k }, (_, i) => i)
    for (;;) {
      const set = new Set(idx), a = idx.map(i => all[i]!), b = all.filter((_, i) => !set.has(i))
      total++; if (auc(a, b) >= obs - 1e-12) atLeast++
      let i = k - 1
      while (i >= 0 && idx[i] === n - k + i) i--
      if (i < 0) break
      idx[i]!++
      for (let j = i + 1; j < k; j++) idx[j] = idx[j - 1]! + 1
    }
  } else {
    // mulberry32: 32-bit integer steps (Math.imul), so the sequence never loses precision.
    let seed = 12345
    const rand = () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
    for (let t = 0; t < 20000; t++) {
      const sh = [...all]
      for (let i = n - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [sh[i], sh[j]] = [sh[j]!, sh[i]!] }
      total++; if (auc(sh.slice(0, k), sh.slice(k)) >= obs - 1e-12) atLeast++
    }
    // A sampled p-value counts the observed split too, so it is never 0.
    return (atLeast + 1) / (total + 1)
  }
  return atLeast / total
}
/**
 * The substantia nigra samples by diagnosis, with each one's dopamine neurons
 * as a share of its neurons: that share does not depend on how much white
 * matter the dissection took in, and the nigra's other neurons are largely
 * spared in Parkinson's.
 */
export function pdStats(s: DiseaseSummary): PdStats {
  const P = s.parkinsons
  const neuronIdx = P.superclusters.map(n => !NON_NEURON.has(n))
  const neurons = (x: (typeof P.samples)[number]) => x.sup.reduce((a, v, i) => a + (neuronIdx[i] ? v : 0), 0)
  const nigra = P.samples.filter(x => x.region === 'substantia nigra' && x.n > 0)
  const sn = nigra.filter(x => pdGroupOf(x.dx))
  const teams = [...new Set(sn.map(x => x.team))]
  const share = new Map(teams.map(t => [t, median(sn.filter(x => x.team === t).map(x => neurons(x) / x.n))]))
  const leftOut = teams.filter(t => share.get(t)! < MIN_NEURON_SHARE).map(t => ({ team: t, samples: sn.filter(x => x.team === t).length, neuronShare: share.get(t)! }))
  const goodTeam = sn.filter(x => share.get(x.team)! >= MIN_NEURON_SHARE)
  const kept = goodTeam.filter(x => neurons(x) >= MIN_NEURONS)
  const groups = PD_GROUPS.map(g => {
    const xs = kept.filter(x => pdGroupOf(x.dx) === g.key)
    const shares = xs.map(x => x.da / neurons(x))
    return { key: g.key, label: g.label, shares, donors: new Set(xs.map(x => x.donor)).size, median: median(shares), da: xs.reduce((a, x) => a + x.da, 0), neurons: xs.reduce((a, x) => a + neurons(x), 0) }
  }).filter(g => g.shares.length)
  const c = groups.find(g => g.key === 'control')?.shares ?? [], p = groups.find(g => g.key === 'pd')?.shares ?? []
  let lower = 0
  for (const a of p) for (const b of c) lower += a < b ? 1 : a === b ? 0.5 : 0
  const das = kept.map(x => x.da)
  const goodTeams = new Set(goodTeam.map(x => x.team))
  return {
    groups, samples: kept.length, donors: new Set(kept.map(x => x.donor)).size, leftOut,
    fewNeurons: goodTeam.length - kept.length,
    daRange: das.length ? [Math.min(...das), Math.max(...das)] : [0, 0],
    lowerInPd: c.length && p.length ? lower / (c.length * p.length) : NaN,
    p: permutationP(p, c),
    otherDx: nigra.filter(x => !pdGroupOf(x.dx) && goodTeams.has(x.team)).length,
    lewyControls: new Set(kept.filter(x => pdGroupOf(x.dx) === 'control' && hasLewy(x.lewy ?? '')).map(x => x.donor)).size,
    teams: [...new Set(kept.map(x => x.team))],
    dispersion: Math.max(...PD_GROUPS.map(g => { const xs = kept.filter(x => pdGroupOf(x.dx) === g.key); return dispersionIndex(xs.map(x => x.da), xs.map(x => neurons(x))) }).filter(Number.isFinite)),
  }
}
/** "team_lee_sn_rnaseq" → "Lee". */
export const teamName = (t: string) => { const m = /^team_([a-z]+)/i.exec(t); return m ? m[1]![0]!.toUpperCase() + m[1]!.slice(1) : t }

const pct = (v: number) => `${(v * 100).toFixed(v < 0.1 ? 1 : 0)} %`

/** Spearman's rank correlation, with tied values sharing their mean rank. */
export function spearman(x: number[], y: number[]): number {
  const rank = (v: number[]) => {
    const o = v.map((a, i) => [a, i] as const).sort((a, c) => a[0] - c[0]), r = new Array<number>(v.length)
    for (let i = 0; i < o.length;) { let j = i; while (j + 1 < o.length && o[j + 1]![0] === o[i]![0]) j++; for (let k = i; k <= j; k++) r[o[k]![1]] = (i + j) / 2; i = j + 1 }
    return r
  }
  const a = rank(x), c = rank(y), n = x.length
  if (n < 3) return NaN
  const ma = a.reduce((p, q) => p + q, 0) / n, mc = c.reduce((p, q) => p + q, 0) / n
  let s = 0, va = 0, vc = 0
  for (let i = 0; i < n; i++) { s += (a[i]! - ma) * (c[i]! - mc); va += (a[i]! - ma) ** 2; vc += (c[i]! - mc) ** 2 }
  return va && vc ? s / Math.sqrt(va * vc) : NaN
}

export interface AdSeries { key: string; label: string; within: 'neurons' | 'other'; points: { cps: number; share: number }[]; rho: number }
const NEURON_HOODS = new Set(['LGE', 'MGE', 'CGE', 'LSX'])
/**
 * V-18's series: for each donor, a cell type's share within its own group
 * (neurons, or the other cells), since the nuclei were sorted to a fixed mix
 * of neurons and other cells. Donors without a score are left out.
 */
export function adSeries(s: DiseaseSummary): AdSeries[] {
  const T = s.alzheimers.types
  const isNeuron = T.map(t => NEURON_HOODS.has((t.neighborhood ?? '').trim()))
  const defs: { key: string; label: string; within: 'neurons' | 'other'; pick: (i: number) => boolean }[] = [
    { key: 'd1', label: 'D1 spiny neurons', within: 'neurons', pick: i => T[i]!.subclass === 'STR D1 MSN' },
    { key: 'd2', label: 'D2 spiny neurons', within: 'neurons', pick: i => T[i]!.subclass === 'STR D2 MSN' },
    { key: 'inter', label: 'Interneurons', within: 'neurons', pick: i => T[i]!.neighborhood === 'MGE' || T[i]!.neighborhood === 'CGE' },
    { key: 'micro', label: 'Microglia and immune cells', within: 'other', pick: i => T[i]!.neighborhood === 'Immune' },
    { key: 'astro', label: 'Astrocytes', within: 'other', pick: i => T[i]!.subclass === 'Astrocyte' },
    { key: 'oligo', label: 'Oligodendrocytes', within: 'other', pick: i => T[i]!.subclass === 'Oligodendrocyte' },
  ]
  const donors = s.alzheimers.donors.filter(d => d.cps !== null && Number.isFinite(d.cps))
  return defs.map(def => {
    const points = donors.map(d => {
      let part = 0, whole = 0
      d.counts.forEach((c, i) => { if (isNeuron[i] === (def.within === 'neurons')) { whole += c; if (def.pick(i)) part += c } })
      return { cps: d.cps!, share: whole ? part / whole : NaN }
    }).filter(p => Number.isFinite(p.share))
    return { key: def.key, label: def.label, within: def.within, points, rho: spearman(points.map(p => p.cps), points.map(p => p.share)) }
  })
}

/** The caudate's somatostatin interneurons (Sst Chodl and STR SST-RSPO2) within neurons, against the score: the cortex's early loser. */
export function sstRho(s: DiseaseSummary): number {
  const T = s.alzheimers.types
  const isNeuron = T.map(t => NEURON_HOODS.has((t.neighborhood ?? '').trim()))
  const pick = T.map(t => /^Sst Chodl/.test(t.supertype) || t.supertype === 'STR SST-RSPO2 GABA')
  const pts = s.alzheimers.donors.filter(d => d.cps !== null && Number.isFinite(d.cps)).map(d => {
    let part = 0, whole = 0
    d.counts.forEach((c, i) => { if (isNeuron[i]) { whole += c; if (pick[i]) part += c } })
    return { cps: d.cps!, share: whole ? part / whole : NaN }
  }).filter(p => Number.isFinite(p.share))
  return spearman(pts.map(p => p.cps), pts.map(p => p.share))
}
const signed = (r: number) => `${r >= 0 ? '+' : '\u2212'}${Math.abs(r).toFixed(2)}`

/** One small panel: share (y) against the disease score (x, 0 to 1), one dot per donor. */
function scorePanel(b: Built3D, x: number, y: number, w: number, h: number, se: AdSeries, layer: string): void {
  b.texts.push({ text: se.label, x, y: y + 4, size: 12, weight: 600 })
  b.texts.push({ text: Number.isFinite(se.rho) ? `Rank correlation with the score ${se.rho >= 0 ? '+' : '−'}${Math.abs(se.rho).toFixed(2)}` : se.points.length < 3 ? 'Too few donors to compare' : 'The same share in every donor', x, y: y + 20, size: 10.5, color: SUB })
  const ax = x + 36, ay = y + 32, aw = w - 44, ah = h - 56
  const top = Math.max(0.01, ...se.points.map(p => p.share)) * 1.08
  const step = niceStep(top, 3), yMax = Math.ceil(top / step - 1e-9) * step
  const X = (v: number) => ax + v * aw, Y = (v: number) => ay + ah - (v / yMax) * ah
  b.strokes.push({ pts: [[ax, ay, ax, ay + ah, ax + aw, ay + ah]], pen: 1, color: INK, layer: `${layer}-axis` })
  for (let v = 0; v <= yMax + 1e-9; v += step) {
    const ty = Y(v)
    if (v > 0) b.strokes.push({ pts: [[ax + 1, ty, ax + aw, ty]], pen: 0, color: RULE, layer: `${layer}-rules` })
    b.texts.push({ text: `${(v * 100).toFixed(Number.isInteger(Math.round(step * 1e6) / 1e4) ? 0 : 1)} %`, x: ax - 5, y: ty + 4, size: 10, align: 'right', color: SUB })
  }
  for (const v of [0, 0.5, 1]) {
    b.strokes.push({ pts: [[X(v), ay + ah, X(v), ay + ah + 4]], pen: 1, color: INK, layer: `${layer}-axis` })
    b.texts.push({ text: v === 0.5 ? '0.5' : String(v), x: X(v), y: ay + ah + 16, size: 10, align: 'center', color: SUB })
  }
  const med = median(se.points.map(p => p.share))
  if (Number.isFinite(med)) b.strokes.push({ pts: [[ax + 1, Y(med), ax + aw, Y(med)]], pen: 1, color: ACCENT, dash: [4, 3], layer: `${layer}-median` })
  for (const p of se.points) b.dots!.push({ x: X(p.cps), y: Y(p.share), r: 2.6, color: DOT, layer: `${layer}-donors` })
}

/** V-18: six cell types in the head of the caudate, donor by donor, along the course of Alzheimer's disease. */
export function buildAlzheimers(s: DiseaseSummary, W: number, H: number): Built3D {
  const b = empty(W, H)
  const series = adSeries(s)
  const donors = s.alzheimers.donors, nuclei = donors.reduce((a, d) => a + d.n, 0)
  const cols = W >= 900 ? 3 : W >= 540 ? 2 : 1, rows = Math.ceil(series.length / cols)
  const chars = Math.max(34, Math.floor((W - 24) / 6.4))
  const strongest = [...series].filter(x => Number.isFinite(x.rho)).sort((a, c) => Math.abs(c.rho) - Math.abs(a.rho))[0]
  const flat = !strongest || Math.abs(strongest.rho) < 0.4
  const sst = sstRho(s), early = donors.filter(d => d.cps !== null && d.cps < 0.5).length
  const notes = [
    'Each dot is one donor. The score (CPS, after Gabitto et al. 2024) orders the donors by how far Alzheimer’s pathology has progressed in this region, from the least (0) to the most (1) among these donors. The dashed line is the median.',
    `Most libraries were sorted to 70 % NeuN-positive (neuronal) nuclei, some to 45–62 %, so each share is within its own group, not of the whole caudate. In the cortex the same project found an early loss of somatostatin interneurons; ${flat ? `here none of these six groups moves clearly with the score (all within ±0.4${Number.isFinite(sst) ? `; somatostatin interneurons alone ${signed(sst)}` : ''}), though only ${early} donors are early in the course (score under 0.5).` : `here ${strongest.label.toLowerCase()} change most with the score.`}`,
  ].map(t => wrap(t, chars))
  const noteH = notes.reduce((a, l) => a + l.length * 15 + 6, 0)
  wrap('The head of the caudate across the course of Alzheimer’s disease', Math.max(24, Math.floor((W - 24) / 7.4))).forEach((l, i) => b.texts.push({ text: l, x: 12, y: 16 + i * 17, size: 13, weight: 700 }))
  const titleExtra = wrap('The head of the caudate across the course of Alzheimer’s disease', Math.max(24, Math.floor((W - 24) / 7.4))).length * 17 - 17
  const stage = (k: string) => donors.filter(d => d.adnc === k).length
  const subLines = wrap(`${donors.length} donors (ADNC: not AD ${stage('Not AD')}, low ${stage('Low')}, intermediate ${stage('Intermediate')}, high ${stage('High')}); ${nuclei.toLocaleString('en-US')} nuclei`, chars)
  subLines.forEach((l, i) => b.texts.push({ text: l, x: 12, y: 34 + titleExtra + i * 15, size: 11.5, color: SUB }))
  const groupsLine = wrap('Shares of all neurons: D1, D2 and interneurons. Shares of all other cells: microglia, astrocytes and oligodendrocytes.', chars)
  const top = 52 + titleExtra + (subLines.length - 1) * 15, gx = 18, gy = 16
  const pw = (W - 24 - gx * (cols - 1)) / cols, ph = Math.max(130, (H - top - noteH - 18 - groupsLine.length * 15 - gy * (rows - 1)) / rows)
  series.forEach((se, k) => {
    const c = k % cols, r = Math.floor(k / cols)
    scorePanel(b, 12 + c * (pw + gx), top + r * (ph + gy), pw, ph, se, `ad-${se.key}`)
  })
  // Which group each row of panels is a share of.
  let ny = top + rows * ph + (rows - 1) * gy + 12
  for (const l of groupsLine) { b.texts.push({ text: l, x: 12, y: ny, size: 11, color: INK }); ny += 15 }
  ny += 3
  for (const lines of notes) { for (const l of lines) { b.texts.push({ text: l, x: 12, y: ny, size: 11, color: SUB }); ny += 15 } ny += 6 }
  if (strongest) b.facts.push(`${donors.length} donors. The largest rank correlation with the score is ${strongest.label.toLowerCase()} (${strongest.rho >= 0 ? '+' : '−'}${Math.abs(strongest.rho).toFixed(2)}).`)
  b.alt = [`Six small dot charts, one per cell type, each with one dot per donor: the type’s share within its group against the Alzheimer’s pseudo-progression score. ${series.map(x => `${x.label}: ${Number.isFinite(x.rho) ? `rank correlation ${x.rho.toFixed(2)}` : 'too few donors to compare'}`).join('; ')}.`]
  return b
}

/** V-12: the loop as the classic model draws it in Parkinson's, beside the measured loss of dopamine neurons. */
export function buildParkinsons(s: DiseaseSummary, W: number, H: number): Built3D {
  const b = empty(W, H)
  const st = pdStats(s)
  const wide = W >= 940
  const cw = wide ? Math.round(W * 0.56) : W
  // Stacked: the circuit gets its full width and room for its list and notes below it.
  const ch = wide ? H : Math.round(W * 0.62 + 250)
  placeBuilt(b, buildCircuit('parkinsons', cw, ch), 0, 0)
  const x = wide ? cw + 20 : 12, y = wide ? 8 : ch + 20, w = wide ? W - cw - 32 : W - 24, h = (wide ? H : H - ch - 20) - 8
  const chars = Math.max(30, Math.floor(w / 6.4))
  b.texts.push({ text: 'Dopamine neurons in the substantia nigra', x, y: y + 6, size: 13, weight: 700 })
  const sub = wrap(`Share of the neurons in each sample; ${st.samples} samples from ${st.donors} donors`, chars).slice(0, 2)
  sub.forEach((l, i) => b.texts.push({ text: l, x, y: y + 24 + i * 14, size: 11.5, color: SUB }))
  const cy = y + 40 + (sub.length - 1) * 14
  const left = [
    ...st.leftOut.map(t => `${t.samples} samples from the ${teamName(t.team)} team, which hold almost no neurons (median ${(t.neuronShare * 100).toFixed(1)} % of nuclei)`),
    ...(st.fewNeurons ? [`${st.fewNeurons} with fewer than ${MIN_NEURONS} neurons`] : []),
    ...(st.otherDx ? [`${st.otherDx} from donors with another neurological disorder`] : []),
  ]
  const out = left.length ? [`Left out: ${left.join(', ').replace(/, ([^,]*)$/, left.length > 1 ? ', and $1' : ', $1')}.${st.teams.length === 1 ? ` All drawn samples are from the ${teamName(st.teams[0]!)} team.` : ''}`] : []
  const c0 = st.groups.find(g => g.key === 'control')
  // The text claims a loss only when the permutation test supports it.
  const shown = Number.isFinite(st.p) && st.p < 0.05 && st.lowerInPd > 0.5
  const chance = Number.isFinite(st.lowerInPd) ? ` The chance a Parkinson’s sample is lower than a sample without a diagnosis is ${st.lowerInPd.toFixed(2)} (0.5 means no difference; p = ${st.p < 0.001 ? '< 0.001' : st.p.toFixed(2)}).` : ''
  const verdict = shown
    ? `Parkinson’s samples have lower shares more often than chance would give, as the loss of these cells predicts.${chance}`
    : `The groups overlap. ${st.dispersion >= 3 ? `Shares vary between samples far more than counting ${st.daRange[0]} to ${st.daRange[1]} cells would cause, so how much of the dopamine-rich compact part each dissection took in outweighs the diagnosis` : `Each sample holds only ${st.daRange[0]} to ${st.daRange[1]} dopamine neurons, so counting alone makes the shares rough`}${c0 ? `, and only ${c0.shares.length} samples have no Parkinson’s diagnosis` : ''}.${chance} Studies that enrich dopamine neurons before sequencing show the loss clearly, most for one type marked by SOX6 and AGTR1, in the ventral tier (Kamath et al. 2022).`
  const notes = [
    'Each dot is one sample: of its nuclei that MapMyCells assigned to neuron types of the whole human brain taxonomy (Siletti et al. 2023), the share assigned to its dopamine neurons. The bar is the median.',
    verdict,
    ...(st.lewyControls && c0 ? [`${st.lewyControls} of the ${c0.donors} donors without a Parkinson’s diagnosis have Lewy pathology without symptoms (incidental Lewy body disease).`] : []),
    ...out,
  ].map(t => wrap(t, chars))
  const noteH = notes.reduce((a, l) => a + l.length * 15 + 6, 0)
  stripChart(b, x - 8, cy, w + 8, Math.max(160, h - 48 - noteH), st.groups.map(g => ({ label: g.label, sub: `${g.shares.length} samples, ${g.donors} donors`, values: g.shares })), 'dopamine-share')
  let ny = cy + Math.max(160, h - 48 - noteH) + 14
  for (const lines of notes) { for (const l of lines) { b.texts.push({ text: l, x, y: ny, size: 11, color: SUB }); ny += 15 } ny += 6 }
  const c = st.groups.find(g => g.key === 'control'), p = st.groups.find(g => g.key === 'pd')
  if (c && p) b.facts.push(`Dopamine neurons, median share of a sample’s neurons: ${pct(c.median)} without a Parkinson’s diagnosis, ${pct(p.median)} with one; ${shown ? 'lower in Parkinson’s more often than chance' : 'the samples overlap widely'}.`)
  b.alt = [
    'Left: the basal ganglia loop as the classic rate model draws it in Parkinson’s. The dopamine cells of the compact part of the substantia nigra are lost, the direct path weakens, the indirect path strengthens, and the output nuclei brake the thalamus more.',
    `Right: a dot chart of ${st.samples} substantia nigra samples from the ASAP collection, grouped as ${st.groups.map(g => `${g.label} (${g.shares.length} samples, median ${pct(g.median)})`).join(', ')}.`,
  ]
  return b
}
