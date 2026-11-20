// Phase 3 drawings built as geometry, like the 3D drawings, so the screen and
// the export sheet read the same strokes, dots and texts:
// V-08 neurons at one scale, V-09 detail callouts, V-10 the scale ladder.
import type { Neuron } from '../data/neurons'
import type { SectionData } from '../data/types'
import { GROUP_INDEX } from '../data/groups'
import type { Mesh } from '../geom/surface'
import { fit, X, Y, type Transform } from '../draw/section'
import { ACCENT, CONTEXT, INK, LW, SUB } from '../draw/tokens'
import { buildKeyPlan, type Built3D, type Dot, type Stroke } from '../views3d/build'

const empty = (W: number, H: number): Built3D => ({ W, H, fill: null, strokes: [], labels: [], keynotes: [], texts: [], marks: [], scales: [], facts: [], dots: [] })
/** The nearest pen on the ISO ladder to a width in px. */
const penFor = (px: number) => { let best = 0; LW.forEach((w, i) => { if (Math.abs(w - px) < Math.abs(LW[best]! - px)) best = i }); return best }

/** One neuron's strokes, mapped by (x µm, y µm up) → px. Dendrite width follows the traced radius. */
function neuronStrokes(n: Neuron, Xp: (x: number) => number, Yp: (y: number) => number, s: number, prefix: string, axon: boolean): { strokes: Stroke[]; dots: Dot[] } {
  const byPen = new Map<string, Stroke>()
  for (const c of n.chains) {
    if (c.type === 2 && !axon) continue
    const pen = c.type === 2 ? 0 : penFor(Math.max(0.6, Math.min(2.4, c.r * 2 * s * 1.6)))
    const color = c.type === 4 ? ACCENT : c.type === 2 ? '#A1A1A6' : INK
    const layer = `${prefix}-${c.type === 4 ? 'apical-dendrite' : c.type === 2 ? 'axon' : 'basal-dendrite'}`
    const key = `${layer}|${pen}`
    let st = byPen.get(key)
    if (!st) { st = { pts: [], pen, color, layer, dash: c.type === 2 ? [2, 2] : undefined }; byPen.set(key, st) }
    const pl: number[] = []
    for (let k = 0; k < c.pts.length; k += 2) pl.push(Xp(c.pts[k]!), Yp(c.pts[k + 1]!))
    st.pts.push(pl)
  }
  return { strokes: [...byPen.values()], dots: [{ x: Xp(0), y: Yp(0), r: Math.max(2.2, n.somaR * s), color: INK, layer: `${prefix}-soma` }] }
}

/** A vertical dimension line with ticks and its label to the left. */
function dimension(b: Built3D, x: number, y0: number, y1: number, label: string, layer: string): void {
  b.strokes.push({ pts: [[x, y0, x, y1], [x - 5, y0 + 5, x + 5, y0 - 5], [x - 5, y1 + 5, x + 5, y1 - 5], [x - 7, y0, x + 7, y0], [x - 7, y1, x + 7, y1]], pen: 1, color: INK, layer })
  b.texts.push({ text: label, x: x - 10, y: (y0 + y1) / 2, size: 12, align: 'right' })
}

/** V-08: a human and a mouse upper-layer pyramidal neuron on one ground line, at one scale. */
export function buildNeurons(pair: { human: Neuron | null; mouse: Neuron | null }, W: number, H: number, o: { scale?: number; axon?: boolean } = {}): Built3D {
  const b = empty(W, H)
  const ns = [pair.human, pair.mouse].filter((n): n is Neuron => !!n)
  if (!ns.length) return b
  const dimSpace = 96, gap = 60, top = 16, labelH = 54
  const tw = ns.reduce((a, n) => a + n.widthUm, 0), mh = Math.max(...ns.map(n => n.heightUm))
  const s = o.scale ?? Math.min((W - 24 - ns.length * dimSpace - gap * (ns.length - 1)) / tw, (H - top - labelH) / mh)
  const ground = top + mh * s
  let x = 12
  for (const n of ns) {
    x += dimSpace
    const ox = x - n.bbox[0] * s
    const Xp = (u: number) => ox + u * s, Yp = (v: number) => ground - (v - n.bbox[1]) * s
    const r = neuronStrokes(n, Xp, Yp, s, n.species, !!o.axon)
    b.strokes.push(...r.strokes); b.dots!.push(...r.dots)
    dimension(b, x - 16, Yp(n.bbox[1]), Yp(n.bbox[3]), `${Math.round(n.heightUm).toLocaleString('en-US')} µm`, `${n.species}-dimension`)
    b.texts.push({ text: n.species === 'human' ? 'Human' : 'Mouse', x, y: ground + 24, size: 12.5, weight: 600 })
    b.texts.push({ text: n.area ? `${n.area}${n.species === 'human' ? ', layer 3' : ''}` : '', x, y: ground + 40, size: 11.5, color: SUB })
    x += n.widthUm * s + gap
  }
  b.strokes.push({ pts: [[12, ground + 6, W - 12, ground + 6]], pen: 2, color: INK, layer: 'ground-line' })
  b.scales.push({ x: W - 150, y: ground + 34, pxPerUm: s })
  if (ns.length === 2) b.facts.push(`The human cell's dendrites are ${(ns[0]!.heightUm / ns[1]!.heightUm).toFixed(1)} times as tall as the mouse cell's.`)
  return b
}

const WINDOW_MM = 0.3, SOMA_UM = 10

/** Cells of a section inside a square window (mm), as dots of a fixed size (µm), coloured like the sections. */
function windowDots(d: SectionData, cx: number, cy: number, Xp: (x: number) => number, Yp: (y: number) => number, rPx: number, layer: string): { dots: Dot[]; count: number; spn: number } {
  const dots: Dot[] = []
  let count = 0, spn = 0
  const h = WINDOW_MM / 2
  for (let i = 0; i < d.n; i++) {
    const x = d.x[i]!, y = d.y[i]!
    if (Math.abs(x - cx) > h || Math.abs(y - cy) > h) continue
    if (d.species === 'human' && d.conf[i]! < 50) continue
    count++
    const g = d.group[i]!
    if (g === GROUP_INDEX.d1) { dots.push({ x: Xp(x), y: Yp(y), r: rPx, color: ACCENT, layer: `${layer}-canonical-d1` }); spn++ }
    else if (g === GROUP_INDEX.d2) { dots.push({ x: Xp(x), y: Yp(y), r: rPx, color: ACCENT, ring: true, layer: `${layer}-canonical-d2` }); spn++ }
    else dots.push({ x: Xp(x), y: Yp(y), r: rPx, color: CONTEXT.neu, layer: `${layer}-other-cells` })
  }
  return { dots, count, spn }
}

/** The striatum anchor of a section: the tag placed deepest inside it. */
const striatumAt = (d: SectionData) => d.tags.find(t => /^Striatum|^Caudoputamen/.test(t.text)) ?? null

/**
 * V-09: the same 0.3 x 0.3 mm window called out of the human and the mouse
 * striatum, at one scale, cells drawn as 10 µm discs.
 */
export function buildDetail(sec: { human: SectionData | null; mouse: SectionData | null }, W: number, H: number, o: { scale?: number } = {}): Built3D {
  const b = empty(W, H)
  const rows = [sec.human, sec.mouse].filter((d): d is SectionData => !!d)
  if (!rows.length) return b
  const wide = W >= 760
  const n = rows.length
  // Each species: a section thumbnail and its detail window, side by side (wide) or stacked.
  const cellW = wide ? (W - 24) / n : W - 24, cellH = wide ? H - 20 : (H - 20) / n
  const side = Math.min(wide ? cellW * 0.52 : cellW * 0.5, cellH - 70)
  const s = o.scale ?? side / (WINDOW_MM * 1000)
  rows.forEach((d, k) => {
    const x0 = 12 + (wide ? k * cellW : 0), y0 = 10 + (wide ? 0 : k * cellH)
    const tag = striatumAt(d)
    const thumb = { x: x0, y: y0 + 30, w: (wide ? cellW : cellW) - side - 34, h: cellH - 70 }
    const T: Transform = fit(d.bbox, thumb, 4)
    // Thumbnail: the section's region lines and a light stipple.
    for (const L of d.lines) {
      const pl: number[] = []
      for (let q = 0; q < L.pts.length; q += 2) pl.push(X(T, L.pts[q]!), Y(T, L.pts[q + 1]!))
      if (L.closed) pl.push(pl[0]!, pl[1]!)
      b.strokes.push({ pts: [pl], pen: L.cls === 'outline' ? 2 : 0, color: L.cls === 'outline' ? INK : '#8E8E93', layer: `${d.species}-section-lines` })
    }
    const label = d.species === 'human' ? 'Human striatum' : 'Mouse caudoputamen'
    b.texts.push({ text: label, x: x0, y: y0 + 8, size: 12.5, weight: 600 })
    if (!tag) { b.texts.push({ text: 'No striatum in this section.', x: x0, y: y0 + 26, size: 12, color: SUB }); return }
    const wx = X(T, tag.x), wy = Y(T, tag.y), wr = Math.max(6, (WINDOW_MM * T.s) * 0.75)
    const box = { x: x0 + (wide ? cellW : cellW) - side - 14, y: y0 + 30, w: side, h: side }
    // The callout: a circle on the section, a leader, and the detail frame.
    const circle: number[] = []
    for (let a = 0; a <= 48; a++) circle.push(wx + Math.cos((a / 48) * 2 * Math.PI) * wr, wy + Math.sin((a / 48) * 2 * Math.PI) * wr)
    b.strokes.push({ pts: [circle, [wx + wr, wy, box.x - 4, box.y + box.h / 2]], pen: 2, color: ACCENT, layer: `${d.species}-callout` })
    b.strokes.push({ pts: [[box.x, box.y, box.x + box.w, box.y, box.x + box.w, box.y + box.h, box.x, box.y + box.h, box.x, box.y]], pen: 3, color: INK, layer: `${d.species}-detail-frame` })
    const Xp = (x: number) => box.x + (x - (tag.x - WINDOW_MM / 2)) * s * 1000, Yp = (y: number) => box.y + (y - (tag.y - WINDOW_MM / 2)) * s * 1000
    const w = windowDots(d, tag.x, tag.y, Xp, Yp, (SOMA_UM / 2) * s, `${d.species}-detail`)
    b.dots!.push(...w.dots)
    b.texts.push({ text: `${w.count} cells in 0.3 × 0.3 mm; ${w.spn} canonical D1 or D2 spiny neurons`, x: box.x, y: box.y + box.h + 16, size: 11.5, color: SUB })
    b.scales.push({ x: box.x, y: box.y + box.h + 36, pxPerUm: s })
  })
  b.texts.push({ text: `Cells drawn as ${SOMA_UM} µm discs, about the size of a cell body. Counts are cells in this one section, not per volume.`, x: 12, y: H - 8, size: 11.5, color: SUB })
  return b
}

/** A step in magnification: × n, or 'same scale' when the frames are within 1.5 times of each other. */
export const stepLabel = (ratio: number) => (ratio < 1.5 && ratio > 1 / 1.5 ? 'about the same scale' : ratio >= 1.5 ? `× ${Math.round(ratio)}` : `× ${ratio.toFixed(2)}`)

/**
 * V-10: a scale ladder from the whole brain to one neuron. Frame 4 shows a
 * cortical pyramidal neuron for scale: the atlas has no reconstructed
 * striatal neurons.
 */
export function buildLadder(m: Record<string, Mesh> | null, d: SectionData | null, neuron: Neuron | null, sectionAp: number | null, W: number, H: number, measure: (s: string) => number): Built3D {
  const n = 4, gap = 30, wide = W >= 760
  const fw = wide ? (W - gap * (n + 1)) / n : W - 24
  const fh = wide ? H - 100 : (H - 60 - gap * (n - 1)) / n - 40
  const frames = Array.from({ length: n }, (_, k) => wide ? { x: gap + k * (fw + gap), y: 36, w: fw, h: fh } : { x: 12, y: 30 + k * (fh + gap + 40), w: fw, h: fh })
  // Frame 1 uses the key plan's elevation, drawn into its frame.
  const b: Built3D = m ? buildKeyPlan(m, W, H, { style: 'shaded', yaw: -90, pitch: 0, measure, sectionAp }, { x: frames[0]!.x, y: frames[0]!.y - 40, w: frames[0]!.w, h: frames[0]!.h + 110 }) : empty(W, H)
  b.marks = []
  b.texts = b.texts.filter(t => t.text !== 'Nose')
  b.dots = b.dots ?? []
  b.scales = b.scales.slice(0, 1).map(sc => ({ ...sc, x: frames[0]!.x, y: frames[0]!.y + fh + 22 }))
  const titles = ['1  Whole brain', '2  Section', '3  Neighbourhood, 0.3 mm', '4  One neuron, for scale']
  frames.forEach((f, k) => {
    b.strokes.push({ pts: [[f.x, f.y, f.x + f.w, f.y, f.x + f.w, f.y + f.h, f.x, f.y + f.h, f.x, f.y]], pen: 2, color: INK, layer: `frame-${k + 1}` })
    b.texts.push({ text: titles[k]!, x: f.x, y: f.y - 14, size: 12.5, weight: 600 })
  })
  const pxPerUm: number[] = [b.scales[0]?.pxPerUm ?? 0]
  if (d) {
    // Frame 2: the section, with the neighbourhood window marked.
    const f = frames[1]!, T = fit(d.bbox, f, 8)
    for (const L of d.lines) {
      const pl: number[] = []
      for (let q = 0; q < L.pts.length; q += 2) pl.push(X(T, L.pts[q]!), Y(T, L.pts[q + 1]!))
      if (L.closed) pl.push(pl[0]!, pl[1]!)
      b.strokes.push({ pts: [pl], pen: L.cls === 'outline' ? 2 : 0, color: L.cls === 'outline' ? INK : '#8E8E93', layer: 'section-lines' })
    }
    const tag = striatumAt(d)
    pxPerUm.push(T.s / 1000)
    b.scales.push({ x: f.x, y: f.y + fh + 22, pxPerUm: T.s / 1000 })
    if (tag) {
      const h = (WINDOW_MM / 2) * T.s, cx = X(T, tag.x), cy = Y(T, tag.y)
      b.strokes.push({ pts: [[cx - h, cy - h, cx + h, cy - h, cx + h, cy + h, cx - h, cy + h, cx - h, cy - h]], pen: 2, color: ACCENT, layer: 'neighbourhood-window' })
      // Frame 3: the window's cells as 10 µm discs.
      const g = frames[2]!, side = Math.min(g.w, g.h) - 16, s3 = side / (WINDOW_MM * 1000)
      const ox = g.x + (g.w - side) / 2, oy = g.y + (g.h - side) / 2
      const w = windowDots(d, tag.x, tag.y, x => ox + (x - (tag.x - WINDOW_MM / 2)) * s3 * 1000, y => oy + (y - (tag.y - WINDOW_MM / 2)) * s3 * 1000, (SOMA_UM / 2) * s3, 'neighbourhood')
      b.dots.push(...w.dots)
      pxPerUm.push(s3)
      b.scales.push({ x: g.x, y: g.y + fh + 22, pxPerUm: s3 })
    }
  }
  if (neuron) {
    const f = frames[3]!, s4 = Math.min((f.w - 16) / neuron.widthUm, (f.h - 16) / neuron.heightUm)
    const ox = f.x + (f.w - neuron.widthUm * s4) / 2 - neuron.bbox[0] * s4, oy = f.y + (f.h + neuron.heightUm * s4) / 2
    const r = neuronStrokes(neuron, x => ox + x * s4, y => oy - (y - neuron.bbox[1]) * s4, s4, 'neuron', false)
    b.strokes.push(...r.strokes); b.dots.push(...r.dots)
    pxPerUm.push(s4)
    b.scales.push({ x: f.x, y: f.y + fh + 22, pxPerUm: s4 })
    b.texts.push({ text: `Mouse cortical pyramidal cell (${neuron.area.toLowerCase()}).`, x: f.x, y: f.y + fh + 44, size: 11, color: SUB })
    b.texts.push({ text: 'Its dendrites span about as far as the window in 3.', x: f.x, y: f.y + fh + 58, size: 11, color: SUB })
  }
  // Arrows between frames, each with the step in magnification.
  for (let k = 0; k < n - 1; k++) {
    const a = frames[k]!, c = frames[k + 1]!
    const ratio = pxPerUm[k] && pxPerUm[k + 1] ? pxPerUm[k + 1]! / pxPerUm[k]! : 0
    if (wide) {
      const x = a.x + a.w + 4, y = a.y + a.h / 2
      b.strokes.push({ pts: [[x, y, x + gap - 8, y], [x + gap - 14, y - 4, x + gap - 8, y, x + gap - 14, y + 4]], pen: 1, color: INK, layer: 'steps' })
      if (ratio) b.texts.push({ text: stepLabel(ratio), x: x + (gap - 8) / 2, y: y - 12, size: 11, align: 'center', color: SUB })
    } else {
      const x = a.x + a.w / 2, y = a.y + a.h + 30
      b.strokes.push({ pts: [[x, y, x, c.y - 26]], pen: 1, color: INK, layer: 'steps' })
      if (ratio) b.texts.push({ text: stepLabel(ratio), x: x + 10, y: (y + c.y - 26) / 2, size: 11, color: SUB })
    }
  }
  return b
}
