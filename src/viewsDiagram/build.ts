// Phase 4 diagrams built as geometry (boxes, arrows, unit squares, texts),
// painted on screen and written to SVG like the other drawings:
// V-11 (and V-12) the basal ganglia loop, V-13 cell mix by species, and the
// rows of V-14, the taxonomy schedule.
import { GROUPS, GROUP_INDEX, type GroupKey } from '../data/groups'
import type { SectionData } from '../data/types'
import { ACCENT, INK, PAPER, SUB } from '../draw/tokens'
import type { Built3D, Shape, Stroke } from '../views3d/build'

const empty = (W: number, H: number): Built3D => ({ W, H, fill: null, strokes: [], labels: [], keynotes: [], texts: [], marks: [], scales: [], facts: [], dots: [], shapes: [] })

export type CircuitMode = 'healthy' | 'parkinsons'
const VW = 660, VH = 470

/**
 * The basal ganglia loop as the classic rate model draws it (Albin, Young and
 * Penney 1989; DeLong 1990), with the hyperdirect path from cortex to the
 * subthalamic nucleus. In Parkinson's mode the arrows change as that model
 * predicts when the dopamine cells of the compact part of the nigra are lost.
 */
export function buildCircuit(mode: CircuitMode, W: number, H: number): Built3D {
  const b = empty(W, H)
  const pd = mode === 'parkinsons'
  const s = Math.min(W / VW, (H - 8) / VH), ox = (W - VW * s) / 2, oy = 4
  const P = (x: number, y: number): [number, number] => [ox + x * s, oy + y * s]
  const nodes: Record<string, { x: number; y: number; w: number; label: string; focus?: boolean }> = {
    ctx: { x: 330, y: 40, w: 300, label: 'Cortex' },
    d1: { x: 200, y: 132, w: 150, label: 'Striatum, D1 cells', focus: true },
    d2: { x: 460, y: 132, w: 150, label: 'Striatum, D2 cells', focus: true },
    gpe: { x: 460, y: 214, w: 110, label: 'GPe' },
    stn: { x: 460, y: 296, w: 110, label: 'STN' },
    gpi: { x: 200, y: 296, w: 150, label: 'GPi and SNr' },
    th: { x: 330, y: 378, w: 136, label: 'Thalamus' },
    snc: { x: 66, y: 214, w: 104, label: 'SNc' },
  }
  const box = (k: string) => {
    const n = nodes[k]!, h = 36, x = n.x - n.w / 2, y = n.y - h / 2
    const lost = pd && k === 'snc'
    const [x0, y0] = P(x, y), [x1, y1] = P(x + n.w, y + h)
    const sh: Shape = { pts: [x0, y0, x1, y0, x1, y1, x0, y1], fill: lost ? '#F2F2F4' : n.focus ? '#F7DEDC' : PAPER, stroke: lost ? '#A1A1A6' : INK, pen: 2, dash: lost ? [5, 3] : undefined, layer: `box-${k}` }
    b.shapes!.push(sh)
    const [tx, ty] = P(n.x, n.y)
    b.texts.push({ text: n.label, x: tx, y: ty, size: 14 * Math.min(1, s * 1.1), weight: 600, align: 'center', color: lost ? '#8E8E93' : INK })
  }
  const line = (pts: [number, number][], kind: 'exc' | 'inh', w: number, color: string, dash?: number[], layer = 'paths') => {
    const px = pts.map(([x, y]) => P(x, y))
    const st: Stroke = { pts: [px.flat()], pen: w, color, dash, layer }
    b.strokes.push(st)
    const [x1, y1] = px[px.length - 2]!, [x2, y2] = px[px.length - 1]!
    const ang = Math.atan2(y2 - y1, x2 - x1)
    if (kind === 'exc') {
      const a = 10 * Math.min(1, s * 1.1), c = 5 * Math.min(1, s * 1.1)
      b.shapes!.push({ pts: [x2, y2, x2 - a * Math.cos(ang) + c * Math.sin(ang), y2 - a * Math.sin(ang) - c * Math.cos(ang), x2 - a * Math.cos(ang) - c * Math.sin(ang), y2 - a * Math.sin(ang) + c * Math.cos(ang)], fill: color, layer: `${layer}-heads` })
    } else {
      const c = 7 * Math.min(1, s * 1.1)
      b.strokes.push({ pts: [[x2 + c * Math.sin(ang), y2 - c * Math.cos(ang), x2 - c * Math.sin(ang), y2 + c * Math.cos(ang)]], pen: Math.max(3, w), color, layer: `${layer}-heads` })
    }
  }
  const note = (x: number, y: number, text: string, color = INK, weight = 400, align: 'left' | 'center' | 'right' = 'left') => { const [tx, ty] = P(x, y); b.texts.push({ text, x: tx, y: ty, size: 12.5 * Math.min(1, s * 1.1), weight, color, align }) }
  const changed = ACCENT
  // Cortex drives both striatal cell types and, by the hyperdirect path, the STN.
  line([[260, 60], [225, 112]], 'exc', 2, INK)
  line([[400, 60], [435, 112]], 'exc', 2, INK)
  line([[480, 40], [560, 40], [560, 296], [517, 296]], 'exc', 1, INK, undefined, 'hyperdirect')
  note(566, 168, 'Hyperdirect', SUB)
  // Direct path: D1 cells inhibit the output nuclei.
  line([[200, 152], [200, 274]], 'inh', pd ? 1 : 2, pd ? changed : INK, pd ? [3, 2] : undefined, 'direct-path')
  note(208, 214, pd ? 'Direct: weaker' : 'Direct path', pd ? changed : INK, pd ? 600 : 400)
  // Indirect path: D2 cells inhibit GPe, which inhibits STN, which excites the output nuclei.
  line([[460, 152], [460, 192]], 'inh', pd ? 4 : 2, pd ? changed : INK, undefined, 'indirect-path')
  note(470, 175, pd ? 'Indirect: stronger' : 'Indirect path', pd ? changed : INK, pd ? 600 : 400)
  line([[460, 234], [460, 274]], 'inh', pd ? 1 : 2, pd ? changed : INK, pd ? [3, 2] : undefined, 'indirect-path')
  if (pd) note(470, 257, 'GPe quieter', changed, 600)
  line([[405, 296], [279, 296]], 'exc', pd ? 4 : 2, pd ? changed : INK, undefined, 'indirect-path')
  // The output nuclei brake the thalamus, which drives the cortex.
  line([[220, 316], [280, 360]], 'inh', pd ? 4 : 2, pd ? changed : INK, undefined, 'output')
  if (pd) note(150, 352, 'More braking', changed, 600)
  line([[400, 378], [616, 378], [616, 26], [482, 26]], 'exc', pd ? 1 : 2, pd ? changed : INK, pd ? [3, 2] : undefined, 'return')
  note(622, 210, pd ? 'Less drive' : 'Back to', pd ? changed : INK, pd ? 600 : 400)
  note(622, 226, pd ? 'to cortex' : 'cortex', pd ? changed : INK, pd ? 600 : 400)
  // Dopamine from SNc: excites D1 cells (D1 receptors), damps D2 cells (D2 receptors).
  const dopa = pd ? '#A1A1A6' : ACCENT, dd = pd ? [1.5, 3] : [6, 3], dw = pd ? 1 : 2
  line([[80, 196], [138, 150]], 'exc', dw, dopa, dd, 'dopamine')
  line([[50, 196], [50, 94], [460, 94], [460, 112]], 'inh', dw, dopa, dd, 'dopamine')
  note(14, 252, pd ? 'Dopamine cells lost' : 'Dopamine', pd ? changed : ACCENT, 600)
  if (!pd) { note(30, 150, 'excites D1 cells', ACCENT); note(282, 80, 'damps D2 cells', ACCENT) }
  for (const k of Object.keys(nodes)) box(k)
  // Key.
  const ly = 424
  line([[20, ly], [52, ly]], 'exc', 2, INK, undefined, 'key'); note(60, ly, 'excites')
  line([[130, ly], [162, ly]], 'inh', 2, INK, undefined, 'key'); note(170, ly, 'inhibits')
  line([[250, ly], [282, ly]], 'exc', 2, ACCENT, [6, 3], 'key'); note(290, ly, 'dopamine')
  note(640, ly, pd ? 'Parkinson’s, as the model predicts' : 'Healthy', INK, 700, 'right')
  note(20, ly + 26, 'The classic rate model (Albin, Young and Penney 1989; DeLong 1990), simplified: line weight is how strongly a path acts.', SUB)
  return b
}

/** Unit squares: each is 1 % of the striatum's cells, by largest remainder so they total 100. */
export function unitAlloc(counts: number[]): { units: number[]; total: number } {
  const total = counts.reduce((a, v) => a + v, 0)
  if (!total) return { units: counts.map(() => 0), total }
  const raw = counts.map(v => (v / total) * 100), fl = raw.map(Math.floor)
  let left = 100 - fl.reduce((a, v) => a + v, 0)
  raw.map((v, i) => [v - fl[i]!, i] as const).sort((a, c) => c[0] - a[0]).forEach(([, i]) => { if (left > 0) { fl[i]!++; left-- } })
  return { units: fl, total }
}

/** Groups in the order of the chart, and how each square is marked: tone and pattern, so it reads in grey. */
export const UNIT_ORDER: GroupKey[] = ['d1', 'd2', 'neu', 'astro', 'oligo', 'vasc', 'other']
const UNIT_MARK: Record<GroupKey, { fill?: string; ring?: string; hatch?: string; dots?: string; cross?: string }> = {
  d1: { fill: ACCENT }, d2: { ring: ACCENT }, neu: { fill: '#6E6E73' }, astro: { hatch: '#6E6E73' },
  oligo: { dots: '#6E6E73' }, vasc: { cross: '#6E6E73' }, other: { fill: '#D1D1D6' }, dopa: { fill: '#6E6E73' },
}
function unitSquare(b: Built3D, x: number, y: number, c: number, g: GroupKey, layer: string): void {
  const m = UNIT_MARK[g]
  const sq = [x, y, x + c, y, x + c, y + c, x, y + c]
  if (m.fill) b.shapes!.push({ pts: sq, fill: m.fill, layer })
  if (m.ring) b.shapes!.push({ pts: [x + 0.75, y + 0.75, x + c - 0.75, y + 0.75, x + c - 0.75, y + c - 0.75, x + 0.75, y + c - 0.75], fill: PAPER, stroke: m.ring, pen: 2, layer })
  const edge = m.hatch ?? m.dots ?? m.cross
  if (edge) b.shapes!.push({ pts: sq, fill: PAPER, stroke: edge, pen: 0, layer })
  if (m.hatch) { const pl: number[][] = []; for (let k = 3; k < 2 * c; k += 3.5) pl.push([x + Math.max(0, k - c), y + Math.min(c, k), x + Math.min(c, k), y + Math.max(0, k - c)]); b.strokes.push({ pts: pl, pen: 1, color: m.hatch, layer }) }
  if (m.dots) for (let a = 2.5; a < c - 1; a += 4) for (let e = 2.5; e < c - 1; e += 4) b.dots!.push({ x: x + a, y: y + e, r: 0.7, color: m.dots, layer })
  if (m.cross) b.strokes.push({ pts: [[x + 2, y + 2, x + c - 2, y + c - 2], [x + c - 2, y + 2, x + 2, y + c - 2]], pen: 1, color: m.cross, layer })
}

/** V-13: the striatum's cell mix in human and mouse as unit charts, each square 1 % of cells. */
export function buildCellMix(sec: { human: SectionData | null; mouse: SectionData | null }, W: number, H: number): Built3D {
  const b = empty(W, H)
  const sets = ([['Human striatum', sec.human], ['Mouse caudoputamen and accumbens', sec.mouse]] as const).filter(([, d]) => d)
  const wide = W >= 680
  const c = Math.max(10, Math.min(22, ((wide ? W / 2 : W) - 80) / 11.4, (H - 190) / (wide ? 11.4 : 23)))
  const gap = 2, block = c * 10 + gap * 9
  sets.forEach(([label, d], k) => {
    const counts = UNIT_ORDER.map(g => (g === 'other' ? d!.composition[GROUP_INDEX.other]! + d!.composition[GROUP_INDEX.dopa]! : d!.composition[GROUP_INDEX[g]]!))
    const { units, total } = unitAlloc(counts)
    const bx = wide ? 24 + k * Math.max(block + 80, W / 2) : 24, by = wide ? 56 : 56 + k * (block + 96)
    b.texts.push({ text: label, x: bx, y: by - 34, size: 13, weight: 600 })
    b.texts.push({ text: `${total.toLocaleString('en-US')} cells in this ${d!.species === 'human' ? 'plane' : 'section'}; each square is 1 %`, x: bx, y: by - 16, size: 11.5, color: SUB })
    let q = 0
    UNIT_ORDER.forEach((g, gi) => { for (let u = 0; u < units[gi]!; u++, q++) unitSquare(b, bx + (q % 10) * (c + gap), by + Math.floor(q / 10) * (c + gap), c, g, `${d!.species}-${g}`) })
    const neurons = units[0]! + units[1]! + units[2]!
    b.texts.push({ text: `Neurons ${neurons} %, glia and other cells ${100 - neurons} %`, x: bx, y: by + block + 18, size: 12, weight: 600 })
    b.texts.push({ text: `Canonical spiny neurons ${units[0]! + units[1]!} % (D1 ${units[0]}, D2 ${units[1]})`, x: bx, y: by + block + 36, size: 12, color: SUB })
  })
  // Key, in rows.
  let lx = 24, ly = H - 44
  for (const g of UNIT_ORDER) {
    const name = g === 'other' ? 'Other or unassigned' : GROUPS[GROUP_INDEX[g]]!.short
    const w = name.length * 6.6 + 40
    if (lx + w > W - 12) { lx = 24; ly += 20 }
    unitSquare(b, lx, ly - 6, 12, g, 'key')
    b.texts.push({ text: name, x: lx + 18, y: ly, size: 12 })
    lx += w
  }
  return b
}

export interface ScheduleRow { mark: GroupKey; subclass: string; group: string; count: number; share: number }
/** V-14: each cell type in the section's striatum, with its group, count and share, largest first. */
export function scheduleRows(d: SectionData, minShare = 0.003): { rows: ScheduleRow[]; rest: { types: number; count: number }; total: number } {
  const counts = new Map<number, number>(), groupOf = new Map<number, number>()
  let total = 0
  for (let i = 0; i < d.n; i++) {
    if (!d.striatal?.[i]) continue
    if (d.species === 'human' && d.conf[i]! < 50) continue
    const k = d.subclassIndex[i]!
    counts.set(k, (counts.get(k) ?? 0) + 1)
    groupOf.set(k, d.group[i]!)
    total++
  }
  const all = [...counts].map(([k, n]) => ({ mark: GROUPS[groupOf.get(k)!]!.key, subclass: d.subclasses[k]!, group: GROUPS[groupOf.get(k)!]!.name, count: n, share: total ? n / total : 0 }))
  all.sort((a, c) => c.count - a.count)
  const rows = all.filter(r => r.share >= minShare), small = all.filter(r => r.share < minShare)
  return { rows, rest: { types: small.length, count: small.reduce((a, r) => a + r.count, 0) }, total }
}

/** V-14 on a sheet: each species' schedule as rows of text with rules, in two columns. */
export function buildScheduleSheet(sec: { human: SectionData | null; mouse: SectionData | null }, W: number, H: number): Built3D {
  const b = empty(W, H)
  const sets = ([['Human striatum', sec.human], ['Mouse caudoputamen and accumbens', sec.mouse]] as const).filter(([, d]) => d)
  const colW = (W - 36) / Math.max(1, sets.length)
  sets.forEach(([label, d], k) => {
    const { rows, rest, total } = scheduleRows(d!)
    const x = 12 + k * (colW + 12), cols = [x + 18, x + colW * 0.52, x + colW - 70, x + colW - 6]
    let y = 18
    b.texts.push({ text: label, x, y, size: 13, weight: 700 }); y += 18
    b.texts.push({ text: `${d!.title}. ${total.toLocaleString('en-US')} cells in the striatum.`, x, y, size: 11, color: SUB }); y += 24
    const head = (t: string, cx: number, align: 'left' | 'right' = 'left') => b.texts.push({ text: t, x: cx, y, size: 11, weight: 700, align })
    head('Cell type', cols[0]!); head('Group', cols[1]!); head('Cells', cols[2]!, 'right'); head('Share', cols[3]!, 'right')
    y += 8
    b.strokes.push({ pts: [[x, y, x + colW, y]], pen: 2, color: INK, layer: `${d!.species}-schedule-rules` })
    const step = Math.min(18, (H - y - 40) / Math.max(1, rows.length + (rest.types ? 1 : 0)))
    for (const r of rows) {
      y += step
      b.dots!.push({ x: x + 6, y: y - 3, r: 3.2, color: r.mark === 'd1' || r.mark === 'd2' ? ACCENT : '#AEAEB2', ring: r.mark === 'd2', layer: `${d!.species}-schedule-marks` })
      b.texts.push({ text: r.subclass, x: cols[0]!, y, size: 11 })
      b.texts.push({ text: r.group, x: cols[1]!, y, size: 11, color: SUB })
      b.texts.push({ text: r.count.toLocaleString('en-US'), x: cols[2]!, y, size: 11, align: 'right' })
      b.texts.push({ text: `${(r.share * 100).toFixed(1)} %`, x: cols[3]!, y, size: 11, align: 'right' })
      b.strokes.push({ pts: [[x, y + step / 2 - 2, x + colW, y + step / 2 - 2]], pen: 0, color: '#D2D2D7', layer: `${d!.species}-schedule-rules` })
    }
    if (rest.types) { y += step; b.texts.push({ text: `${rest.types} more types, each under 0.3 %`, x: cols[0]!, y, size: 11, color: SUB }); b.texts.push({ text: rest.count.toLocaleString('en-US'), x: cols[2]!, y, size: 11, align: 'right', color: SUB }) }
  })
  return b
}
