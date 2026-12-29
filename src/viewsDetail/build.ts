// Phase 3 drawings built as geometry, like the 3D drawings, so the screen and
// the export sheet read the same strokes, dots and texts:
// V-08 neurons at one scale, V-09 detail callouts, V-10 the scale ladder.
import type { Neuron } from '../data/neurons'
import type { SectionData } from '../data/types'
import { GROUP_INDEX } from '../data/groups'
import type { Mesh } from '../geom/surface'
import { emptyBuilt as empty, wrap } from '../draw/chart'
import { fit, X, Y, type Transform } from '../draw/section'
import { ACCENT, CONTEXT, INK, LW, SUB } from '../draw/tokens'
import { buildKeyPlan, type Built3D, type Dot, type Stroke } from '../views3d/build'

/** The nearest pen on the ISO ladder to a width in px. */
const penFor = (px: number) => { let best = 0; LW.forEach((w, i) => { if (Math.abs(w - px) < Math.abs(LW[best]! - px)) best = i }); return best }
/** Characters of 11 px text that fit in a width, on the safe side. */
const charsIn = (w: number) => Math.max(8, Math.floor(w / 6.3))
/** Writes wrapped lines of small grey text from y; returns the y below them. */
function caption(b: Built3D, text: string, x: number, y: number, w: number, size = 11, lineH = 14): number {
  for (const l of wrap(text, charsIn(w))) { b.texts.push({ text: l, x, y, size, color: SUB }); y += lineH }
  return y
}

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
function dimension(b: Built3D, x: number, y0: number, y1: number, label: string, layer: string, size = 12): void {
  b.strokes.push({ pts: [[x, y0, x, y1], [x - 5, y0 + 5, x + 5, y0 - 5], [x - 5, y1 + 5, x + 5, y1 - 5], [x - 7, y0, x + 7, y0], [x - 7, y1, x + 7, y1]], pen: 1, color: INK, layer })
  b.texts.push({ text: label, x: x - 10, y: (y0 + y1) / 2, size, align: 'right' })
}

const speciesName = (n: Neuron) => (n.species === 'human' ? 'Human' : 'Mouse')
const areaLine = (n: Neuron) => (n.area ? `${n.area}${n.species === 'human' && !/layer/i.test(n.area) ? ', layer 3' : ''}` : '')

/** V-08: a human and a mouse upper-layer pyramidal neuron on one ground line, at one scale. */
export function buildNeurons(pair: { human: Neuron | null; mouse: Neuron | null }, W: number, H: number, o: { scale?: number; axon?: boolean } = {}): Built3D {
  const b = empty(W, H)
  const ns = [pair.human, pair.mouse].filter((n): n is Neuron => !!n)
  if (!ns.length) return b
  const narrow = W < 560, listed = W < 400
  const dimSpace = narrow ? 68 : 96, gap = narrow ? 26 : 60, top = 16
  // Under the ground line: the species, up to two lines of area, the specimen, then the scale bar
  // (listed: two species of three lines each).
  const labelH = listed ? 24 + ns.length * 52 + 36 : 24 + 4 * 15 + 36
  const tw = ns.reduce((a, n) => a + n.widthUm, 0), mh = Math.max(...ns.map(n => n.heightUm))
  const s = o.scale ?? Math.max(0.01, Math.min((W - 24 - ns.length * dimSpace - gap * (ns.length - 1)) / tw, (H - top - labelH) / mh))
  const ground = top + mh * s
  let x = 12, below = ground + 24
  ns.forEach((n, i) => {
    x += dimSpace
    const ox = x - n.bbox[0] * s
    const Xp = (u: number) => ox + u * s, Yp = (v: number) => ground - (v - n.bbox[1]) * s
    const r = neuronStrokes(n, Xp, Yp, s, n.species, !!o.axon)
    b.strokes.push(...r.strokes); b.dots!.push(...r.dots)
    dimension(b, x - 16, Yp(n.bbox[1]), Yp(n.bbox[3]), `${Math.round(n.heightUm).toLocaleString('en-US')} µm`, `${n.species}-dimension`, narrow ? 11 : 12)
    // Labels run up to the next cell's dimension line, or the frame's edge; on the
    // narrowest frames they are listed full width under the ground line instead.
    if (!listed) {
      const room = i === ns.length - 1 ? W - 12 - x : n.widthUm * s + gap + dimSpace - 30
      b.texts.push({ text: speciesName(n), x, y: ground + 24, size: 12.5, weight: 600 })
      let y = caption(b, areaLine(n), x, ground + 40, room, 11.5, 15)
      y = caption(b, `Specimen ${n.specimenId}, Allen Cell Types Database`, x, y, room, 11, 15)
      below = Math.max(below, y)
    }
    x += n.widthUm * s + gap
  })
  if (listed) {
    let y = ground + 24
    for (const n of ns) {
      b.texts.push({ text: speciesName(n), x: 12, y, size: 12.5, weight: 600 })
      y = caption(b, `${areaLine(n)}; specimen ${n.specimenId}, Allen Cell Types Database`, 12, y + 16, W - 24, 11.5, 15) + 4
    }
    below = y
  }
  b.strokes.push({ pts: [[12, ground + 6, W - 12, ground + 6]], pen: 2, color: INK, layer: 'ground-line' })
  b.scales.push({ x: 12, y: below + 10, pxPerUm: s })
  if (ns.length === 2) {
    // For this pair the extra height is mostly the apical dendrite, which climbs to the
    // pia from a cell body that sits deeper in the thicker human cortex (checked 2026-11-20).
    b.facts.push(`In these two cells the human dendrites are ${(ns[0]!.heightUm / ns[1]!.heightUm).toFixed(1)} times as tall, mainly because its cell body lies deeper in a thicker cortex.`)
  }
  b.alt = [`${ns.length === 2 ? 'Two neurons' : 'A neuron'} drawn upright on one ground line at one scale: ${ns.map(n => `${n.species}, ${areaLine(n) || 'cortex'}, dendrites ${Math.round(n.heightUm).toLocaleString('en-US')} µm tall`).join('; ')}. The apical dendrite is red; axons are left out.`]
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
 * striatum, at one scale, cells drawn as 10 µm discs. With a scale given (the
 * export), the frame is the window at that scale.
 */
export function buildDetail(sec: { human: SectionData | null; mouse: SectionData | null }, W: number, H: number, o: { scale?: number } = {}): Built3D {
  const b = empty(W, H)
  const rows = [sec.human, sec.mouse].filter((d): d is SectionData => !!d)
  if (!rows.length) return b
  const wide = W >= 760
  const n = rows.length
  const footer = wrap(`Cells drawn as ${SOMA_UM} µm discs, about the size of a cell body. Counts are the typed cells in this one section, not per volume. The section insets are fitted to their space, not drawn to scale.`, charsIn(W - 24))
  const footH = footer.length * 15 + 8
  // Each species: a section inset and its detail window, side by side (wide) or stacked.
  const cellW = wide ? (W - 24) / n : W - 24, cellH = wide ? H - 20 - footH : (H - 20 - footH) / n
  // Under each window: its caption (more lines where the window is narrow), then the scale bar and its labels.
  const head = 46, underFor = (side: number) => Math.max(70, 16 + wrap('161 typed cells in the 0.3 × 0.3 mm window; 85 are canonical D1 or D2 spiny neurons', charsIn(Math.max(side, 150))).length * 15 + 8 + 20)
  let under = underFor(Infinity)
  const fitIn = () => Math.max(40, Math.min(wide ? cellW * 0.52 : cellW * 0.5, cellH - head - under))
  let fitted = fitIn()
  // A narrower window wraps its caption to more lines, which needs more room under it.
  if (!o.scale) for (let it = 0; it < 4 && underFor(fitted) > under; it++) { under = underFor(fitted); fitted = fitIn() }
  const s = o.scale ?? fitted / (WINDOW_MM * 1000)
  const side = WINDOW_MM * 1000 * s
  const alt: string[] = []
  let lowest = 0
  rows.forEach((d, k) => {
    const x0 = 12 + (wide ? k * cellW : 0), y0 = 10 + (wide ? 0 : k * cellH)
    const tag = striatumAt(d)
    const thumb = { x: x0, y: y0 + head, w: Math.max(40, cellW - side - 34), h: Math.max(40, cellH - head - under) }
    const T: Transform = fit(d.bbox, thumb, 4)
    // Inset: the section's region lines.
    for (const L of d.lines) {
      const pl: number[] = []
      for (let q = 0; q < L.pts.length; q += 2) pl.push(X(T, L.pts[q]!), Y(T, L.pts[q + 1]!))
      if (L.closed) pl.push(pl[0]!, pl[1]!)
      b.strokes.push({ pts: [pl], pen: L.cls === 'outline' ? 2 : 0, color: L.cls === 'outline' ? INK : '#8E8E93', layer: `${d.species}-section-lines` })
    }
    const label = d.species === 'human' ? 'Human striatum' : 'Mouse caudoputamen'
    b.texts.push({ text: label, x: x0, y: y0 + 8, size: 12.5, weight: 600 })
    // The section title wraps on narrow frames (a mouse title runs to about 55 characters).
    wrap(d.title, charsIn(cellW - 8)).slice(0, 2).forEach((l, i) => b.texts.push({ text: l, x: x0, y: y0 + 25 + i * 13, size: 11, color: SUB }))
    if (!tag) { b.texts.push({ text: 'No striatum in this section.', x: x0, y: y0 + 40, size: 11.5, color: SUB }); alt.push(`${label}: no striatum in this section.`); return }
    const wx = X(T, tag.x), wy = Y(T, tag.y), wr = Math.max(6, (WINDOW_MM * T.s) * 0.75)
    const box = { x: x0 + cellW - side - 14, y: y0 + head, w: side, h: side }
    // The callout: a circle on the section, a leader, and the detail frame.
    const circle: number[] = []
    for (let a = 0; a <= 48; a++) circle.push(wx + Math.cos((a / 48) * 2 * Math.PI) * wr, wy + Math.sin((a / 48) * 2 * Math.PI) * wr)
    b.strokes.push({ pts: [circle, [wx + wr, wy, box.x - 4, box.y + box.h / 2]], pen: 2, color: ACCENT, layer: `${d.species}-callout` })
    b.strokes.push({ pts: [[box.x, box.y, box.x + box.w, box.y, box.x + box.w, box.y + box.h, box.x, box.y + box.h, box.x, box.y]], pen: 3, color: INK, layer: `${d.species}-detail-frame` })
    const Xp = (x: number) => box.x + (x - (tag.x - WINDOW_MM / 2)) * s * 1000, Yp = (y: number) => box.y + (y - (tag.y - WINDOW_MM / 2)) * s * 1000
    const w = windowDots(d, tag.x, tag.y, Xp, Yp, (SOMA_UM / 2) * s, `${d.species}-detail`)
    b.dots!.push(...w.dots)
    const y = caption(b, `${w.count} typed cells in the 0.3 × 0.3 mm window; ${w.spn} are canonical D1 or D2 spiny neurons`, box.x, box.y + box.h + 16, Math.max(side, 150), 11.5, 15)
    b.scales.push({ x: box.x, y: y + 8, pxPerUm: s })
    lowest = Math.max(lowest, y + 28)
    alt.push(`${label}, ${d.title}: ${w.count} typed cells in a 0.3 mm window, ${w.spn} of them canonical spiny neurons.`)
  })
  // At the foot of the frame, or under the last scale bar where the windows run lower.
  const fy = Math.max(H - footH + 12, lowest + 8)
  footer.forEach((l, i) => b.texts.push({ text: l, x: 12, y: fy + i * 15, size: 11.5, color: SUB }))
  b.alt = [`The same 0.3 by 0.3 mm window called out of each striatum at one scale, cells as 10 µm discs; canonical D1 cells are red discs and D2 cells red rings. ${alt.join(' ')}`]
  return b
}

/** A step in magnification between two frames: × n, or with one decimal when the frames are close in scale. */
export const stepLabel = (ratio: number) => (ratio >= 1.5 ? `× ${Math.round(ratio)}` : ratio >= 0.1 ? `× ${ratio.toFixed(1)}` : `× ${ratio.toFixed(2)}`)

/**
 * V-10: a scale ladder from the whole brain to one neuron. Frame 4 shows a
 * cortical pyramidal neuron for scale: the Allen Cell Types Database has no
 * reconstructed striatal neurons.
 */
export function buildLadder(m: Record<string, Mesh> | null, d: SectionData | null, neuron: Neuron | null, sectionAp: number | null, W: number, H: number, measure: (s: string) => number, capLines = 6): Built3D {
  const n = 4, wide = W >= 760, gap = wide ? 52 : 30
  // Under each frame: its scale bar and the bar's labels, then the caption, clear of them.
  const CAP = 50, under = CAP + capLines * 14 + 4
  const fw = wide ? (W - gap * (n + 1)) / n : W - 24
  const fh = Math.max(60, wide ? H - 36 - under : (H - 30) / n - 18 - under - gap)
  const frames = Array.from({ length: n }, (_, k) => wide ? { x: gap + k * (fw + gap), y: 36, w: fw, h: fh } : { x: 12, y: 30 + k * (fh + 18 + under + gap), w: fw, h: fh })
  // Frame 1 uses the key plan's elevation, drawn into its frame; its section marks and note are left out.
  const f1 = frames[0]!
  const b: Built3D = m ? buildKeyPlan(m, W, H, { style: 'shaded', yaw: -90, pitch: 0, measure, sectionAp }, { x: f1.x, y: f1.y - 40, w: f1.w, h: f1.h + 110 }, true) : empty(W, H)
  b.marks = []
  b.texts = b.texts.filter(t => t.text !== 'Nose' && t.y <= f1.y + f1.h)
  b.dots = b.dots ?? []
  // Scales by frame; 0 where a frame is empty, so each arrow reads its own two frames.
  const pxPerUm = [0, 0, 0, 0]
  const scaleAt = (k: number, px: number) => { pxPerUm[k] = px; b.scales.push({ x: frames[k]!.x, y: frames[k]!.y + fh + 22, pxPerUm: px }) }
  const first = b.scales[0]
  b.scales = []
  if (m && first) scaleAt(0, first.pxPerUm)
  const titles = ['1  Whole brain', '2  Section', '3  Neighbourhood, 0.3 mm', '4  A cortical neuron, for scale']
  frames.forEach((f, k) => {
    b.strokes.push({ pts: [[f.x, f.y, f.x + f.w, f.y, f.x + f.w, f.y + f.h, f.x, f.y + f.h, f.x, f.y]], pen: 2, color: INK, layer: `frame-${k + 1}` })
    b.texts.push({ text: titles[k]!, x: f.x, y: f.y - 14, size: 12.5, weight: 600 })
  })
  const capY = fh + CAP
  let lines = 0
  const cap = (text: string, f: { x: number; y: number }) => { lines = Math.max(lines, Math.round((caption(b, text, f.x, f.y + capY, fw) - f.y - capY) / 14)) }
  // A section with no atlas position has no line to explain.
  if (m) cap(`Mouse brain from the side. Red dashes: the striatum inside it${sectionAp != null ? '; the dash-dot line: the section in 2' : ''}.`, f1)
  const alt: string[] = []
  let windowCells: number | null = null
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
    scaleAt(1, T.s / 1000)
    cap(`${d.title}.${tag ? ' The red square is the window in 3.' : ' No striatum in this section.'}`, f)
    if (tag) {
      const h = (WINDOW_MM / 2) * T.s, cx = X(T, tag.x), cy = Y(T, tag.y)
      b.strokes.push({ pts: [[cx - h, cy - h, cx + h, cy - h, cx + h, cy + h, cx - h, cy + h, cx - h, cy - h]], pen: 2, color: ACCENT, layer: 'neighbourhood-window' })
      // Frame 3: the window's cells as 10 µm discs.
      const g = frames[2]!, side = Math.min(g.w, g.h) - 16, s3 = side / (WINDOW_MM * 1000)
      const ox = g.x + (g.w - side) / 2, oy = g.y + (g.h - side) / 2
      const w = windowDots(d, tag.x, tag.y, x => ox + (x - (tag.x - WINDOW_MM / 2)) * s3 * 1000, y => oy + (y - (tag.y - WINDOW_MM / 2)) * s3 * 1000, (SOMA_UM / 2) * s3, 'neighbourhood')
      b.dots.push(...w.dots)
      scaleAt(2, s3)
      windowCells = w.count
      cap(`${w.count} typed cells in the window, drawn as ${SOMA_UM} µm discs.`, g)
    } else cap('No window: this section has no striatum.', frames[2]!)
    alt.push(`Frame 2: ${d.title}${tag ? ', with the window marked' : ', no striatum'}.`)
  }
  if (neuron) {
    const f = frames[3]!, s4 = Math.min((f.w - 16) / neuron.widthUm, (f.h - 16) / neuron.heightUm)
    const ox = f.x + (f.w - neuron.widthUm * s4) / 2 - neuron.bbox[0] * s4, oy = f.y + (f.h + neuron.heightUm * s4) / 2
    const r = neuronStrokes(neuron, x => ox + x * s4, y => oy - (y - neuron.bbox[1]) * s4, s4, 'neuron', false)
    b.strokes.push(...r.strokes); b.dots.push(...r.dots)
    scaleAt(3, s4)
    cap(`Not a striatal cell: the Allen Cell Types Database has none. Mouse, ${neuron.area}, specimen ${neuron.specimenId}. Dendrites ${Math.round(neuron.heightUm)} × ${Math.round(neuron.widthUm)} µm; the window in 3 is ${WINDOW_MM * 1000} µm.`, f)
  }
  // The narrowest frames wrap a caption past six lines: draw again with room for it.
  if (lines > capLines) return buildLadder(m, d, neuron, sectionAp, W, H, measure, lines)
  // Arrows between frames, each with the step in magnification.
  const steps: string[] = []
  for (let k = 0; k < n - 1; k++) {
    const a = frames[k]!, c = frames[k + 1]!
    const ratio = pxPerUm[k] && pxPerUm[k + 1] ? pxPerUm[k + 1]! / pxPerUm[k]! : 0
    const label = ratio ? stepLabel(ratio) : ''
    if (label) steps.push(`${k + 1} to ${k + 2}: ${label}`)
    if (wide) {
      const x = a.x + a.w + 6, y = a.y + a.h / 2
      b.strokes.push({ pts: [[x, y, x + gap - 12, y], [x + gap - 18, y - 4, x + gap - 12, y, x + gap - 18, y + 4]], pen: 1, color: INK, layer: 'steps' })
      if (label) b.texts.push({ text: label, x: x + (gap - 12) / 2, y: y - 10, size: 11, align: 'center', color: SUB })
    } else {
      const x = a.x + a.w / 2, y = a.y + a.h + under + 4
      b.strokes.push({ pts: [[x, y, x, c.y - 22], [x - 4, c.y - 28, x, c.y - 22, x + 4, c.y - 28]], pen: 1, color: INK, layer: 'steps' })
      if (label) b.texts.push({ text: label, x: x + 10, y: (y + c.y - 22) / 2 + 4, size: 11, color: SUB })
    }
  }
  b.alt = [`A scale ladder in four frames, from the whole mouse brain to one neuron. ${alt.join(' ')}${windowCells !== null ? ` Frame 3: ${windowCells} cells in a 0.3 mm window.` : ''}${neuron ? ` Frame 4: a mouse cortical pyramidal cell, ${Math.round(neuron.heightUm)} µm tall.` : ''} Steps in magnification: ${steps.join('; ') || 'none yet'}.`]
  return b
}
