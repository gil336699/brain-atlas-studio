// Phase 6, the gene lens: V-22, where a gene is switched on, drawn as stipple
// density over one plane, one pane per gene at one scale.
import type { SectionData } from '../data/types'
import { emptyBuilt as empty, wrap } from '../draw/chart'
import { ACCENT, CONTEXT, INK, SUB } from '../draw/tokens'
import type { Built3D } from '../views3d/build'
import { MIN_FILL } from '../viewsSpecies/build'

/** Cells drawn per pane at most, each set thinned by an even stride so density reads true. */
export const MAX_GENE_DOTS = 14000, MAX_CONTEXT_DOTS = 5000
/**
 * The example-gene table holds ln(1 + transcripts × a per-cell factor), so a
 * value above 0 means a single transcript, often one assigned from a
 * neighbouring cell. A cell counts as expressing a gene above 2, about five or
 * more transcripts.
 */
export const DETECT = 2

export interface GeneStats { gene: string; cells: number; detected: number; striatal: number; striatalDetected: number; cut: [number, number] }
/** How many cells express each gene (above `min`), in the plane and in its striatum, and the level steps for the dots. */
export function geneStats(d: SectionData, names: string[], min = DETECT): GeneStats[] {
  return names.map(gene => {
    const j = d.genes?.names.indexOf(gene) ?? -1
    const v = j >= 0 ? d.genes!.values[j]! : new Float32Array(0)
    let detected = 0, striatal = 0, striatalDetected = 0
    const pos: number[] = []
    for (let i = 0; i < v.length; i++) {
      const on = v[i]! > min
      if (on) { detected++; pos.push(v[i]!) }
      if (d.striatal?.[i]) { striatal++; if (on) striatalDetected++ }
    }
    pos.sort((a, b) => a - b)
    const q = (f: number) => (pos.length ? pos[Math.min(pos.length - 1, Math.floor(f * pos.length))]! : 0)
    return { gene, cells: v.length, detected, striatal, striatalDetected, cut: [q(1 / 3), q(2 / 3)] }
  })
}
/** Cells expressing both genes (above `min`), as a share of the striatum's cells. */
export function bothShare(d: SectionData, a: string, b: string, min = DETECT): number {
  const ia = d.genes?.names.indexOf(a) ?? -1, ib = d.genes?.names.indexOf(b) ?? -1
  if (ia < 0 || ib < 0) return NaN
  const va = d.genes!.values[ia]!, vb = d.genes!.values[ib]!
  let n = 0, both = 0
  for (let i = 0; i < va.length; i++) if (d.striatal?.[i]) { n++; if (va[i]! > min && vb[i]! > min) both++ }
  return n ? both / n : NaN
}

const pct = (v: number) => `${(v * 100).toFixed(v < 0.1 ? 1 : 0)} %`

/** V-22: one plane, one pane per gene, side by side at one scale; dots are cells where the gene was detected. */
export function buildGeneLens(d: SectionData, genes: string[], speciesName: string, W: number, H: number, o: { scale?: number } = {}): Built3D {
  const b = empty(W, H)
  const names = genes.filter(g => d.genes?.names.includes(g))
  if (!names.length) return b
  const st = geneStats(d, names), loose = geneStats(d, names, 0)
  const share = (g: GeneStats) => (g.striatal ? g.striatalDetected / g.striatal : 0)
  const both = names.length >= 2 ? bothShare(d, names[0]!, names[1]!) : NaN, bothLoose = names.length >= 2 ? bothShare(d, names[0]!, names[1]!, 0) : NaN
  const wide = W >= 640, n = names.length
  const head = wide ? 44 : 58, gap = 26
  const notes = [
    `A cell counts as expressing a gene with about five or more transcripts of it (a value above ${DETECT} in the dataset’s table); larger dots mark the top thirds of the levels, and grey stipple is every cell. Counting single transcripts would give ${loose.map(g => `${g.gene} ${pct(share(g))}`).join(', ')}${Number.isFinite(bothLoose) ? ` and both ${pct(bothLoose)}` : ''}, mostly transcripts assigned from neighbouring cells.`,
    'The direct-path spiny neurons carry the D1 receptor (DRD1) and the indirect-path ones the D2 receptor (DRD2); the two kinds lie intermixed through the striatum.',
  ].flatMap(t => wrap(t, Math.max(34, Math.floor((W - 24) / 6.4))))
  const foot = 64 + notes.length * 15
  const bw = d.bbox[2] - d.bbox[0], bh = d.bbox[3] - d.bbox[1]
  const s = o.scale ? o.scale * 1000 : wide ? Math.min((W - 24 - gap * (n - 1)) / (n * bw), (H - head - foot) / bh) : Math.max(MIN_FILL * (W - 24) / bw, Math.min((W - 24) / bw, (H - foot - n * (head + 10)) / (n * bh)))
  const ctxStride = Math.max(1, Math.ceil(d.n / MAX_CONTEXT_DOTS))
  names.forEach((gene, k) => {
    const ox = wide ? 12 + k * (bw * s + gap) : 12, oy = wide ? head : head + k * (bh * s + head + 10)
    const X = (v: number) => ox + (v - d.bbox[0]) * s, Y = (v: number) => oy + (v - d.bbox[1]) * s
    for (const L of d.lines) {
      const pl: number[] = []
      for (let i = 0; i < L.pts.length; i += 2) pl.push(X(L.pts[i]!), Y(L.pts[i + 1]!))
      if (L.closed) pl.push(pl[0]!, pl[1]!)
      b.strokes.push({ pts: [pl], pen: L.cls === 'outline' ? 2 : 0, color: L.cls === 'outline' ? INK : '#8E8E93', layer: `${gene}-section-lines` })
    }
    for (let i = 0; i < d.n; i += ctxStride) if (Number.isFinite(d.x[i]) && Number.isFinite(d.y[i])) b.dots!.push({ x: X(d.x[i]!), y: Y(d.y[i]!), r: 0.55, color: CONTEXT.other, layer: `${gene}-all-cells` })
    const v = d.genes!.values[d.genes!.names.indexOf(gene)]!, g = st[k]!
    const stride = Math.max(1, Math.ceil(g.detected / MAX_GENE_DOTS))
    let seen = 0
    for (let i = 0; i < v.length; i++) {
      if (!(v[i]! > DETECT)) continue
      if (seen++ % stride) continue
      const r = v[i]! > g.cut[1] ? 1.5 : v[i]! > g.cut[0] ? 1.1 : 0.75
      b.dots!.push({ x: X(d.x[i]!), y: Y(d.y[i]!), r, color: ACCENT, layer: `${gene}-detected` })
    }
    const ty = oy - 24
    b.texts.push({ text: gene, x: ox, y: ty, size: 13, weight: 700 })
    const paneW = wide ? bw * s : W - 24
    wrap(`${speciesName}, ${d.title}: in ${pct(share(g))} of striatal cells`, Math.max(24, Math.floor(paneW / 5.9))).slice(0, 2).forEach((l, i) => b.texts.push({ text: l, x: ox, y: ty + 15 + i * 13, size: 10.5, color: SUB }))
  })
  const bottom = wide ? head + bh * s : head + n * (bh * s + head + 10) - head - 10
  b.scales.push({ x: 12, y: bottom + 22, pxPerUm: s / 1000 })
  notes.forEach((l, i) => b.texts.push({ text: l, x: 12, y: bottom + 52 + i * 15, size: 11, color: SUB }))
  b.facts.push(`In this plane’s striatum, with about five or more transcripts: ${st.map(x => `${x.gene} in ${pct(share(x))}`).join(', ')} of cells${Number.isFinite(both) ? `, both in ${pct(both)}` : ''}.`)
  b.alt = [`The same ${speciesName.toLowerCase()} plane drawn ${n === 2 ? 'twice' : `${n} times`} at one scale, once per gene (${names.join(', ')}): red dots are cells expressing the gene, over grey stipple of every cell. ${b.facts[0]}`]
  return b
}
