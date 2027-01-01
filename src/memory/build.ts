// X-02 as geometry, for the screen and the export sheet alike: a blank section
// to draw on, then your line and the atlas's line over the cells, with what
// your line holds beside them.
import { GROUP_INDEX } from '../data/groups'
import type { SectionData } from '../data/types'
import { emptyBuilt, noteLines, wrap } from '../draw/chart'
import { ACCENT, CONTEXT, INK, SUB } from '../draw/tokens'
import type { Built3D } from '../views3d/build'
import { inStep, partOf, type Answer, type Line, type Region } from './line'

export const METHOD_MEMORY = 'Your line was drawn by hand with the tissue hidden. The atlas’s line is traced on a 25 µm grid from the atlas region of each cell. Shares count every cell in the dataset; the drawing may thin them.'
/** Cells drawn at most, thinned by one even stride. */
const MAX_DOTS = 9000
const MAX_TEXT = 62

export interface Memory {
  yours: Line
  /** The line before this one on the same section, for comparison. */
  before: { line: Line; head: string } | null
  /** How much of the answer shows: null while drawing, then 0 to 1 as the atlas draws its line. */
  shown: number | null
  answer: Answer | null
}
export const EMPTY: Memory = { yours: [], before: null, shown: null, answer: null }

/** Where the section sits in the frame: px per mm, and its left and top edge. */
export function memoryFrame(d: SectionData, W: number, H: number, scale?: number) {
  // Never too small to draw on: a short frame grows instead.
  const wide = W >= 620, head = 30, bw = d.bbox[2] - d.bbox[0], bh = d.bbox[3] - d.bbox[1]
  const side = wide ? Math.min(400, W * 0.4) : 0
  const fitW = (W - 24 - side - (wide ? 32 : 0)) / bw
  const s = scale ? scale * 1000 : Math.max(Math.min(fitW, wide ? 62 : Infinity), Math.min(fitW, (H - head - 46) / bh))
  return { s, ox: 12, oy: head, wide, bottom: head + bh * s, right: 12 + bw * s }
}

export function buildMemory(d: SectionData, r: Region | null, m: Memory, W: number, H: number, o: { scale?: number } = {}): Built3D {
  const b = emptyBuilt(W, H), { s, ox, oy, wide, bottom, right } = memoryFrame(d, W, H, o.scale)
  const X = (v: number) => ox + (v - d.bbox[0]) * s, Y = (v: number) => oy + (v - d.bbox[1]) * s
  const poly = (pts: ArrayLike<number>, closed: boolean) => {
    const pl: number[] = []
    for (let i = 0; i < pts.length; i += 2) pl.push(X(pts[i]!), Y(pts[i + 1]!))
    if (closed && pl.length) pl.push(pl[0]!, pl[1]!)
    return pl
  }
  const done = m.shown !== null && m.shown >= 1 && !!m.answer && !!r
  for (const L of d.lines) {
    if (L.cls === 'outline') {
      if (!done && L.closed) b.shapes!.push({ pts: poly(L.pts, false), fill: '#F3F3F5', layer: 'blank-tissue' })
      b.strokes.push({ pts: [poly(L.pts, L.closed)], pen: 2, color: INK, layer: 'tissue-outline' })
    } else if (done) b.strokes.push({ pts: [poly(L.pts, L.closed)], pen: 0, color: '#AEAEB2', layer: 'region-lines' })
  }
  if (d.midline !== null) b.strokes.push({ pts: [[X(d.midline), oy - 6, X(d.midline), bottom + 6]], pen: 1, color: INK, dash: [9, 3, 1.5, 3], layer: 'midline' })
  if (done) {
    // What the line takes in, tinted under the cells.
    b.shapes!.push({ pts: poly(m.yours, false), fill: '#ECECF0', layer: 'inside-your-line' })
    const stride = Math.max(1, Math.ceil(d.n / MAX_DOTS))
    for (let i = 0; i < d.n; i += stride) {
      if (!Number.isFinite(d.x[i]) || !Number.isFinite(d.y[i])) continue
      const g = d.group[i]!, x = X(d.x[i]!), y = Y(d.y[i]!)
      if (g === GROUP_INDEX.d1) b.dots!.push({ x, y, r: 1.1, color: ACCENT, layer: 'canonical-d1' })
      else if (g === GROUP_INDEX.d2) b.dots!.push({ x, y, r: 1.3, color: ACCENT, ring: true, layer: 'canonical-d2' })
      else b.dots!.push({ x, y, r: 0.7, color: CONTEXT.neu, layer: 'other-cells' })
    }
  }
  if (done && m.before) b.strokes.push({ pts: [poly(m.before.line, true)], pen: 3, color: '#5E5E63', dash: [7, 5], layer: 'your-previous-line', over: true })
  if (r && m.shown !== null) r.loops.forEach((l, i) => {
    if (i && !done) return
    b.strokes.push({ pts: [poly(partOf(inStep(l, m.yours), m.shown!), false)], pen: 4, color: ACCENT, layer: 'atlas-line', over: true })
  })
  if (m.yours.length) b.strokes.push({ pts: [poly(m.yours, m.shown !== null)], pen: 4, color: INK, layer: 'your-line', over: true })

  b.texts.push({ text: done ? 'The section' : 'The tissue is hidden', x: ox, y: 10, size: 12.5, weight: 600 })
  if (d.midline !== null) b.texts.push({ text: 'Midline', x: X(d.midline), y: 10, size: 11, color: SUB, align: 'center' })
  b.scales.push({ x: ox, y: bottom + 16, pxPerUm: s / 1000 })
  if (!done) return b

  // The answer: beside the section on a wide frame, under it on a narrow one.
  const a = m.answer!, tx = wide ? right + 36 : ox, chars = Math.min(MAX_TEXT, Math.max(24, Math.floor((W - tx - 12) / 6.6)))
  let y = wide ? oy + 8 : bottom + 52
  const key = (text: string, color: string, dash?: number[]) => { b.strokes.push({ pts: [[tx, y, tx + 22, y]], pen: dash ? 3 : 4, color, dash, layer: 'key' }); b.texts.push({ text, x: tx + 30, y, size: 12 }); y += 18 }
  key('Your line', INK)
  key('The atlas’s line', ACCENT)
  if (m.before) key('Your previous line', '#5E5E63', [7, 5])
  b.dots!.push({ x: tx + 5, y, r: 2.4, color: ACCENT, layer: 'key' }, { x: tx + 16, y, r: 2.6, color: ACCENT, ring: true, layer: 'key' })
  b.texts.push({ text: 'Canonical D1 and D2 spiny neurons', x: tx + 30, y, size: 12 })
  a.pins.forEach((k, i) => {
    const t = d.tags[k]!
    y += 19
    b.keynotes.push({ n: i + 1, x: X(t.x), y: Y(t.y), ax: NaN, ay: NaN, filled: false, name: t.text }, { n: i + 1, x: tx + 10, y, ax: NaN, ay: NaN, filled: false, name: t.text })
    const lines = wrap(t.text, chars - 5)
    lines.forEach((l, q) => b.texts.push({ text: l, x: tx + 30, y: y + q * 14, size: 12 }))
    y += (lines.length - 1) * 14 + 2
  })
  y = noteLines(b, a.head, tx, y + 30, Math.floor(chars * 0.84), 14, INK, 19)
  y = noteLines(b, a.text[0]!, tx, y, Math.floor(chars * 0.84), 14, INK, 19)
  for (const t of a.text.slice(1)) y = noteLines(b, t, tx, y + 4, chars, 12, INK, 16)
  const earlier = m.before ? [`Your previous line took in ${m.before.head.replace(/^Your line takes in /, '')}`] : []
  for (const t of earlier) y = noteLines(b, t, tx, y + 4, chars, 12, SUB, 16)
  const NOTE = 'Striatum here means the caudoputamen and nucleus accumbens; the Allen atlas’s own striatum group is wider. The atlas’s line is traced from this section’s cells after they were matched to the atlas, so it is approximate.'
  noteLines(b, NOTE, tx, y + 10, chars, 11, SUB, 15)
  b.alt = [`${d.title}, seen from behind.`, a.head, ...a.text, ...earlier, NOTE]
  return b
}
