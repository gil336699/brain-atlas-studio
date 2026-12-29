// Phase 4 diagrams built as geometry (boxes, arrows, unit squares, texts),
// painted on screen and written to SVG like the other drawings:
// V-11 (and V-12) the basal ganglia loop, V-13 cell mix by species, and the
// rows of V-14, the taxonomy schedule.
import { GROUPS, GROUP_INDEX, type GroupKey } from '../data/groups'
import type { SectionData } from '../data/types'
import { emptyBuilt as empty, wrap } from '../draw/chart'
import { ACCENT, INK, PAPER, SUB } from '../draw/tokens'
import type { Built3D, Shape, Stroke } from '../views3d/build'

const charsIn = (w: number, size = 11) => Math.max(14, Math.floor(w / (size * 0.56)))

export type CircuitMode = 'healthy' | 'parkinsons'
/** The diagram's own units: 660 wide, 410 tall down to the note under the thalamus. */
const VW = 660, VD = 410

/** Each connection of the loop: its layer name, from and to, and whether it excites or inhibits. */
export const CONNECTIONS = {
  'cortex-d1': 'exc', 'cortex-d2': 'exc', hyperdirect: 'exc',
  'direct-path': 'inh', 'indirect-d2-gpe': 'inh', 'indirect-gpe-stn': 'inh', 'indirect-stn-gpi': 'exc',
  output: 'inh', return: 'exc', 'dopamine-d1': 'exc', 'dopamine-d2': 'inh',
} as const satisfies Record<string, 'exc' | 'inh'>
export type Connection = keyof typeof CONNECTIONS

export const CIRCUIT_CREDIT = 'After Albin, Young and Penney (1989) and DeLong (1990); hyperdirect path after Nambu, Tokuno and Takada (2002).'

/**
 * The basal ganglia loop as the classic rate model draws it (Albin, Young and
 * Penney 1989; DeLong 1990), with the hyperdirect path from cortex to the
 * subthalamic nucleus (Nambu, Tokuno and Takada 2002). In Parkinson's mode the
 * arrows change as that model predicts when the dopamine cells of the compact
 * part of the nigra are lost; it makes no prediction for the hyperdirect path,
 * which is drawn unchanged.
 */
export function buildCircuit(mode: CircuitMode, W: number, H: number): Built3D {
  const b = empty(W, H)
  const pd = mode === 'parkinsons'
  // Text under the diagram is laid out in px, so it wraps instead of shrinking.
  const notes = [CIRCUIT_CREDIT + ' Simplified: line weight is how strongly a path acts.', ...(pd ? ['The hyperdirect path is drawn unchanged; the classic model makes no prediction for it.'] : [])]
  // On narrow frames the path labels would crowd the boxes, so they move into a list under the diagram.
  const listed = W < 560
  const list = !listed ? [] : pd
    ? ['In Parkinson’s the dopamine cells of the SNc are lost: the direct path weakens, the indirect path strengthens, GPe quietens, the output nuclei (GPi and SNr) brake the thalamus more, and the cortex gets less drive.']
    : ['Direct path: D1 cells inhibit the output nuclei (GPi and SNr). Indirect path: D2 cells inhibit GPe, which inhibits the STN, which excites the output nuclei. Hyperdirect path: cortex to STN. Dopamine from the SNc excites D1 cells and damps D2 cells.']
  const listLines = list.flatMap(t => wrap(t, charsIn(W - 24)))
  const noteLines = notes.flatMap(t => wrap(t, charsIn(W - 24)))
  const bottom = 22 + 20 + (W < 340 ? 20 : 0) + (listLines.length ? listLines.length * 15 + 8 : 0) + noteLines.length * 15 + 6
  const s = Math.max(0.2, Math.min(W / VW, (H - 8 - bottom) / VD)), ox = (W - VW * s) / 2, oy = 4
  const P = (x: number, y: number): [number, number] => [ox + x * s, oy + y * s]
  const fs = (px: number) => Math.max(9.5, px * Math.min(1, s * 1.1))
  const small = s < 0.72
  const nodes: Record<string, { x: number; y: number; w: number; label: string; short?: string; focus?: boolean }> = {
    ctx: { x: 330, y: 40, w: 300, label: 'Cortex' },
    d1: { x: 200, y: 132, w: 150, label: 'Striatum, D1 cells', short: 'D1 cells', focus: true },
    d2: { x: 460, y: 132, w: 150, label: 'Striatum, D2 cells', short: 'D2 cells', focus: true },
    gpe: { x: 460, y: 214, w: 110, label: 'GPe' },
    stn: { x: 460, y: 296, w: 110, label: 'STN' },
    gpi: { x: 200, y: 296, w: 150, label: 'GPi and SNr', short: 'GPi, SNr' },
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
    b.texts.push({ text: small && n.short ? n.short : n.label, x: tx, y: ty, size: fs(14), weight: 600, align: 'center', color: lost ? '#8E8E93' : INK })
  }
  const line = (pts: [number, number][], layer: Connection | 'key', kind: 'exc' | 'inh', w: number, color: string, dash?: number[], key = '') => {
    const px = pts.map(([x, y]) => P(x, y))
    const id = key ? `key-${key}` : layer
    const st: Stroke = { pts: [px.flat()], pen: w, color, dash, layer: id }
    b.strokes.push(st)
    const [x1, y1] = px[px.length - 2]!, [x2, y2] = px[px.length - 1]!
    const ang = Math.atan2(y2 - y1, x2 - x1), q = Math.min(1, s * 1.1)
    if (kind === 'exc') {
      const a = 10 * q, c = 5 * q
      b.shapes!.push({ pts: [x2, y2, x2 - a * Math.cos(ang) + c * Math.sin(ang), y2 - a * Math.sin(ang) - c * Math.cos(ang), x2 - a * Math.cos(ang) - c * Math.sin(ang), y2 - a * Math.sin(ang) + c * Math.cos(ang)], fill: color, layer: `${id}-heads` })
    } else {
      const c = 7 * q
      b.strokes.push({ pts: [[x2 + c * Math.sin(ang), y2 - c * Math.cos(ang), x2 - c * Math.sin(ang), y2 + c * Math.cos(ang)]], pen: Math.max(3, w), color, layer: `${id}-heads` })
    }
  }
  const note = (x: number, y: number, text: string, color = INK, weight = 400, align: 'left' | 'center' | 'right' = 'left') => { if (listed) return; const [tx, ty] = P(x, y); b.texts.push({ text, x: tx, y: ty, size: fs(12.5), weight, color, align }) }
  const changed = ACCENT
  const k = CONNECTIONS
  // Cortex drives both striatal cell types and, by the hyperdirect path, the STN.
  line([[260, 60], [225, 112]], 'cortex-d1', k['cortex-d1'], 2, INK)
  line([[400, 60], [435, 112]], 'cortex-d2', k['cortex-d2'], 2, INK)
  line([[480, 40], [560, 40], [560, 296], [517, 296]], 'hyperdirect', k.hyperdirect, 1, INK)
  // Left of its line, over the D2 box: right of it, the name would run into the line back to the cortex on smaller frames.
  note(552, 80, 'Hyperdirect', SUB, 400, 'right')
  // Direct path: D1 cells inhibit the output nuclei.
  line([[200, 152], [200, 274]], 'direct-path', k['direct-path'], pd ? 1 : 2, pd ? changed : INK, pd ? [3, 2] : undefined)
  note(208, 214, pd ? 'Direct: weaker' : 'Direct path', pd ? changed : INK, pd ? 600 : 400)
  // Indirect path: D2 cells inhibit GPe, which inhibits STN, which excites the output nuclei.
  line([[460, 152], [460, 192]], 'indirect-d2-gpe', k['indirect-d2-gpe'], pd ? 4 : 2, pd ? changed : INK)
  note(470, 175, pd ? 'Indirect: stronger' : 'Indirect path', pd ? changed : INK, pd ? 600 : 400)
  line([[460, 234], [460, 274]], 'indirect-gpe-stn', k['indirect-gpe-stn'], pd ? 1 : 2, pd ? changed : INK, pd ? [3, 2] : undefined)
  if (pd) note(470, 257, 'GPe quieter', changed, 600)
  line([[405, 296], [279, 296]], 'indirect-stn-gpi', k['indirect-stn-gpi'], pd ? 4 : 2, pd ? changed : INK)
  // The output nuclei brake the thalamus, which drives the cortex.
  line([[220, 316], [280, 360]], 'output', k.output, pd ? 4 : 2, pd ? changed : INK)
  if (pd) note(150, 352, 'More braking', changed, 600)
  line([[400, 378], [616, 378], [616, 26], [482, 26]], 'return', k.return, pd ? 1 : 2, pd ? changed : INK, pd ? [3, 2] : undefined)
  note(420, 400, pd ? 'Less drive to cortex' : 'Back to cortex', pd ? changed : INK, pd ? 600 : 400)
  // Dopamine from SNc: excites D1 cells (D1 receptors), damps D2 cells (D2 receptors).
  const dopa = pd ? '#A1A1A6' : ACCENT, dd = pd ? [1.5, 3] : [6, 3], dw = pd ? 1 : 2
  line([[80, 196], [138, 150]], 'dopamine-d1', k['dopamine-d1'], dw, dopa, dd)
  line([[50, 196], [50, 94], [460, 94], [460, 112]], 'dopamine-d2', k['dopamine-d2'], dw, dopa, dd)
  note(14, 252, pd ? 'Dopamine cells lost' : 'Dopamine', pd ? changed : ACCENT, 600)
  if (!pd) { note(118, 172, 'excites', ACCENT); note(118, 172 + 15 / s, 'D1 cells', ACCENT); note(282, 80, 'damps D2 cells', ACCENT) }
  for (const key of Object.keys(nodes)) box(key)
  // Key, mode and credit in px under the diagram.
  const ky = oy + VD * s + 18
  const kx = (x: number) => (x - ox) / s
  const keyAt = (x: number, label: string, kind: 'exc' | 'inh', color: string, dash: number[] | undefined, id: string) => {
    line([[kx(x), (ky - oy) / s], [kx(x + 30), (ky - oy) / s]], 'key', kind, 2, color, dash, id)
    b.texts.push({ text: label, x: x + 38, y: ky + 4, size: 12 })
  }
  keyAt(12, 'excites', 'exc', INK, undefined, 'excites')
  keyAt(112, 'inhibits', 'inh', INK, undefined, 'inhibits')
  // On the narrowest frames the third key item takes a row of its own.
  const keyWrap = W < 340
  if (keyWrap) { const y2 = ky + 20; line([[kx(12), (y2 - oy) / s], [kx(42), (y2 - oy) / s]], 'key', 'exc', 2, ACCENT, [6, 3], 'dopamine'); b.texts.push({ text: 'dopamine', x: 50, y: y2 + 4, size: 12 }) }
  else keyAt(214, 'dopamine', 'exc', ACCENT, [6, 3], 'dopamine')
  const kd = keyWrap ? 20 : 0
  b.texts.push({ text: pd ? 'Parkinson’s, as the model predicts' : 'Healthy', x: 12, y: ky + 24 + kd, size: 12, weight: 700 })
  listLines.forEach((l, i) => b.texts.push({ text: l, x: 12, y: ky + 42 + kd + i * 15, size: 11.5, color: pd ? ACCENT : INK }))
  const ly0 = ky + 42 + kd + (listLines.length ? listLines.length * 15 + 8 : 0)
  noteLines.forEach((l, i) => b.texts.push({ text: l, x: 12, y: ly0 + i * 15, size: 11, color: SUB }))
  b.alt = [pd
    ? 'The basal ganglia loop in Parkinson’s, as the classic rate model predicts: the dopamine cells of the compact part of the substantia nigra are lost, so the direct path from D1 cells to the output nuclei (GPi and SNr) weakens, the indirect path from D2 cells strengthens, GPe quietens, the STN drives the output nuclei harder, and they brake the thalamus more, giving less drive back to the cortex. The hyperdirect path from cortex to STN is drawn unchanged.'
    : 'The basal ganglia loop as the classic rate model draws it: cortex excites D1 and D2 cells of the striatum. D1 cells inhibit the output nuclei (GPi and SNr): the direct path. D2 cells inhibit GPe, which inhibits the STN, which excites the output nuclei: the indirect path. The cortex also excites the STN directly: the hyperdirect path. The output nuclei inhibit the thalamus, which excites the cortex. Dopamine from the SNc excites D1 cells and damps D2 cells.']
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

/** Eccentric spiny neurons (human STR Eccentric SPN, mouse 063 STR D1 Sema5a Gaba): counted with other neurons. */
export const isEccentric = (subclass: string) => /Eccentric|Sema5a/i.test(subclass)
/** The share of a section's striatal cells that are eccentric spiny neurons. */
export function eccentricShare(d: SectionData): number {
  let all = 0, ecc = 0
  for (let i = 0; i < d.n; i++) if (d.striatal?.[i]) { all++; if (isEccentric(d.subclasses[d.subclassIndex[i]!] ?? '')) ecc++ }
  return all ? ecc / all : 0
}

/** V-13: the striatum's cell mix in human and mouse as unit charts, each square 1 % of cells. */
export function buildCellMix(sec: { human: SectionData | null; mouse: SectionData | null }, W: number, H: number): Built3D {
  const b = empty(W, H)
  const sets = ([['Human striatum', sec.human], ['Mouse caudoputamen and accumbens', sec.mouse]] as const).filter(([, d]) => d)
  const wide = W >= 680
  // The key and notes are laid out first, so the charts fit above them at any width.
  const keyItems = UNIT_ORDER.map(g => ({ g, name: g === 'other' ? 'Other or unassigned' : GROUPS[GROUP_INDEX[g]]!.short }))
  let keyRows = 1, lx = 24
  for (const it of keyItems) { const w = it.name.length * 6.6 + 40; if (lx + w > W - 12) { keyRows++; lx = 24 } lx += w }
  // Only sections that hold striatum: a section with none has no share to give.
  const withStr = sets.filter(([, d]) => d!.composition.some(v => v > 0))
  const ecc = withStr.map(([, d]) => `${d!.species} ${(eccentricShare(d!) * 100).toFixed(1)} %`).join(', ')
  const notes = [
    `Eccentric spiny neurons${ecc ? ` (${ecc} of striatal cells)` : ''} are counted with other neurons, not with D1 or D2.`,
    'Shares of the typed cells in one section, so compare the direction, not exact percentages. The human outline is hand-drawn and takes in fibre bundles; the mouse release kept only confidently typed cells; the gene panels (about 300 and 1,122 genes) and the mapping differ.',
  ].flatMap(t => wrap(t, charsIn(W - 36)))
  const bottom = keyRows * 20 + 12 + notes.length * 15 + 8
  const perChart = wide ? 1 : sets.length
  // Under each chart: its two lines of shares, then clear space before the key.
  const UNDER_CHART = 56
  const head = 74, stackGap = 124
  let chartsEnd = head
  const c = Math.max(6, Math.min(22, ((wide ? W / 2 : W) - 80) / 11.4, (H - bottom - head - UNDER_CHART - (perChart - 1) * stackGap) / (perChart * 11.8)))
  const gap = 2, block = c * 10 + gap * 9
  const alt: string[] = []
  sets.forEach(([label, d], k) => {
    const counts = UNIT_ORDER.map(g => (g === 'other' ? d!.composition[GROUP_INDEX.other]! + d!.composition[GROUP_INDEX.dopa]! : d!.composition[GROUP_INDEX[g]]!))
    const { units, total } = unitAlloc(counts)
    const bx = wide ? 24 + k * Math.max(block + 80, W / 2) : 24, by = wide ? head : head + k * (block + stackGap)
    b.texts.push({ text: label, x: bx, y: by - 52, size: 13, weight: 600 })
    const tl = wrap(d!.title, charsIn((wide ? W / 2 : W) - 36, 11.5))
    b.texts.push({ text: tl[0]!, x: bx, y: by - 34, size: 11.5, color: SUB })
    // A title on two lines moves up, so it never runs into the count under it.
    if (tl[1]) { b.texts.forEach(t => { if (t.x === bx && (t.y === by - 52 || t.y === by - 34)) t.y -= 13 }); b.texts.push({ text: tl.slice(1).join(' '), x: bx, y: by - 34, size: 11.5, color: SUB }) }
    if (!total) {
      b.texts.push({ text: `No striatum in this ${d!.species === 'human' ? 'plane' : 'section'}.`, x: bx, y: by - 16, size: 11.5, color: SUB })
      alt.push(`${label}: no striatum in this section.`)
      return
    }
    b.texts.push({ text: `${total.toLocaleString('en-US')} cells; each square is 1 %`, x: bx, y: by - 16, size: 11.5, color: SUB })
    let q = 0
    UNIT_ORDER.forEach((g, gi) => { for (let u = 0; u < units[gi]!; u++, q++) unitSquare(b, bx + (q % 10) * (c + gap), by + Math.floor(q / 10) * (c + gap), c, g, `${d!.species}-${g}`) })
    const neurons = units[0]! + units[1]! + units[2]!
    b.texts.push({ text: `Neurons ${neurons} %, glia and other cells ${100 - neurons} %`, x: bx, y: by + block + 18, size: 12, weight: 600 })
    b.texts.push({ text: `Canonical spiny neurons ${units[0]! + units[1]!} % (D1 ${units[0]}, D2 ${units[1]})`, x: bx, y: by + block + 36, size: W < 360 ? 11 : 12, color: SUB })
    chartsEnd = Math.max(chartsEnd, by + block + 36)
    alt.push(`${label}, ${total} cells: ${UNIT_ORDER.map((_, gi) => `${keyItems[gi]!.name} ${units[gi]} %`).join(', ')}.`)
  })
  // Key, in rows, then the notes.
  lx = 24
  let ly = Math.max(H - bottom + 14, chartsEnd + 26)
  for (const it of keyItems) {
    const w = it.name.length * 6.6 + 40
    if (lx + w > W - 12) { lx = 24; ly += 20 }
    unitSquare(b, lx, ly - 9, 12, it.g, 'key')
    b.texts.push({ text: it.name, x: lx + 18, y: ly + 1, size: 12 })
    lx += w
  }
  notes.forEach((l, i) => b.texts.push({ text: l, x: 24, y: ly + 24 + i * 15, size: 11, color: SUB }))
  b.alt = [`Unit charts of the striatum’s cell mix, each square 1 % of the cells. ${alt.join(' ')}`]
  return b
}

export interface ScheduleRow { mark: GroupKey; subclass: string; group: string; count: number; share: number }
/** V-14: each cell type in the section's striatum, with its group, count and share, largest first. */
export function scheduleRows(d: SectionData, minShare = 0.003): { rows: ScheduleRow[]; rest: { types: number; count: number; share: number }; total: number } {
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
  const groupName = (k: number) => (isEccentric(d.subclasses[k] ?? '') ? 'Other neurons (eccentric spiny)' : GROUPS[groupOf.get(k)!]!.name)
  const all = [...counts].map(([k, n]) => ({ mark: GROUPS[groupOf.get(k)!]!.key, subclass: d.subclasses[k]!, group: groupName(k), count: n, share: total ? n / total : 0 }))
  all.sort((a, c) => c.count - a.count)
  const rows = all.filter(r => r.share >= minShare), small = all.filter(r => r.share < minShare)
  const restCount = small.reduce((a, r) => a + r.count, 0)
  return { rows, rest: { types: small.length, count: restCount, share: total ? restCount / total : 0 }, total }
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
    b.texts.push({ text: `${d!.title}. ${total.toLocaleString('en-US')} cells in the striatum${d!.species === 'human' ? ', subclass score 0.50 or more' : ''}.`, x, y, size: 11, color: SUB }); y += 24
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
    if (!total) b.texts.push({ text: `No striatum in this ${d!.species === 'human' ? 'plane' : 'section'}.`, x: cols[0]!, y: y + step, size: 11, color: SUB })
    if (rest.types) {
      y += step
      b.texts.push({ text: `${rest.types} more types, each under 0.3 %`, x: cols[0]!, y, size: 11, color: SUB })
      b.texts.push({ text: rest.count.toLocaleString('en-US'), x: cols[2]!, y, size: 11, align: 'right', color: SUB })
      b.texts.push({ text: `${(rest.share * 100).toFixed(1)} %`, x: cols[3]!, y, size: 11, align: 'right', color: SUB })
    }
  })
  b.alt = [`A schedule of the cell types in each striatum, largest first, with each type's group, count and share.`]
  return b
}
