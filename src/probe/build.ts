// X-01 as geometry, for the screen and the export sheet alike: the section
// with its needle, and beside it, at the same scale and height, the track log,
// drawn like an engineer's borehole log. While the needle goes down the tissue
// is blank; the drawing fills in when it stops.
import { GROUP_INDEX } from '../data/groups'
import type { SectionData } from '../data/types'
import { emptyBuilt, noteLines, wrap } from '../draw/chart'
import { ACCENT, CONTEXT, INK, SUB } from '../draw/tokens'
import type { Built3D } from '../views3d/build'
import { judge, type Path } from './track'

export const METHOD_PROBE = 'A straight path through one mouse section; a cell is passed when its centre lies within 20 µm of it. Edges of the striatum (caudoputamen and nucleus accumbens) read from the cells’ atlas regions in 0.1 mm steps. No electrical recording is used.'
/** Cells drawn in the section at most, thinned by one even stride. */
const MAX_DOTS = 9000
export interface TrackState { depth: number; stopped: boolean; marks: boolean }

export function buildTrack(d: SectionData, p: Path | null, st: TrackState, W: number, H: number, o: { scale?: number } = {}): Built3D {
  const b = emptyBuilt(W, H)
  const wide = W >= 620, logW = wide ? 264 : 130, head = 40
  const chars = Math.max(30, Math.floor((W - 24) / 6.4))
  const verdict = p && st.stopped ? judge(d, p, st.depth).text : ''
  const NOTE = 'The sounds stand for cell types; they are not recordings. In life the striatum is a rather quiet place for an electrode.'
  // Room for the result is kept from the start, so the section never changes size when the needle stops.
  const foot = 62 + Math.max(2, Math.ceil(170 / chars), wrap(verdict, chars).length) * 17 + wrap(NOTE, chars).length * 15
  const bw = d.bbox[2] - d.bbox[0], bh = d.bbox[3] - d.bbox[1]
  // Never too small to see: a short frame grows instead (the stage reads how far the drawing runs).
  const fitW = (W - 24 - logW - 16) / bw
  const s = o.scale ? o.scale * 1000 : Math.max(Math.min(fitW, wide ? 36 : Infinity), Math.min(fitW, (H - head - foot) / bh))
  const ox = 12, X = (v: number) => ox + (v - d.bbox[0]) * s, Y = (v: number) => head + (v - d.bbox[1]) * s
  const poly = (pts: Float32Array, closed: boolean) => {
    const pl: number[] = []
    for (let i = 0; i < pts.length; i += 2) pl.push(X(pts[i]!), Y(pts[i + 1]!))
    if (closed) pl.push(pl[0]!, pl[1]!)
    return pl
  }
  for (const L of d.lines) {
    if (L.cls === 'outline') {
      if (!st.stopped && L.closed) b.shapes!.push({ pts: poly(L.pts, false), fill: '#F3F3F5', layer: 'blank-tissue' })
      b.strokes.push({ pts: [poly(L.pts, L.closed)], pen: 2, color: INK, layer: 'tissue-outline' })
    } else if (st.stopped) b.strokes.push({ pts: [poly(L.pts, L.closed)], pen: 0, color: '#8E8E93', layer: 'region-lines' })
  }
  if (st.stopped) {
    const stride = Math.max(1, Math.ceil(d.n / MAX_DOTS))
    for (let i = 0; i < d.n; i += stride) {
      if (!Number.isFinite(d.x[i]) || !Number.isFinite(d.y[i])) continue
      const g = d.group[i]!, x = X(d.x[i]!), y = Y(d.y[i]!)
      if (g === GROUP_INDEX.d1) b.dots!.push({ x, y, r: 1.4, color: ACCENT, layer: 'canonical-d1' })
      else if (g === GROUP_INDEX.d2) b.dots!.push({ x, y, r: 1.4, color: ACCENT, ring: true, layer: 'canonical-d2' })
      else b.dots!.push({ x, y, r: 0.7, color: CONTEXT.neu, layer: 'other-cells' })
    }
  }
  b.texts.push({ text: st.stopped ? 'The section' : 'The tissue is hidden', x: ox, y: 10, size: 12.5, weight: 600 })
  const bottom = head + bh * s
  b.scales.push({ x: ox, y: bottom + 16, pxPerUm: s / 1000 })
  if (!p) {
    b.texts.push({ text: 'No tissue under the needle here.', x: ox, y: 26, size: 11.5, color: SUB })
    return b
  }
  // The needle, from above the tissue down to its tip.
  const nx = X(p.x), ny = Y(p.top), tip = ny + st.depth * s
  b.strokes.push({ pts: [[nx, ny - 24, nx, tip]], pen: 3, color: INK, layer: 'needle' })
  b.dots!.push({ x: nx, y: tip, r: 3.4, color: ACCENT, layer: 'needle-tip' })

  // The log: a depth scale level with the section, so a line across joins the two.
  const lx = ox + bw * s + (wide ? 56 : 44), lw = wide ? 48 : 30, end = p.bottom - p.top
  b.texts.push({ text: 'Track log', x: lx, y: 10, size: 12.5, weight: 600 })
  if (st.stopped) for (const sp of p.spans) {
    b.shapes!.push({ pts: [lx, ny + sp.from * s, lx + lw, ny + sp.from * s, lx + lw, ny + sp.to * s, lx, ny + sp.to * s], fill: '#F7DEDC', layer: 'log-striatum' })
    const my = ny + ((sp.from + sp.to) / 2) * s
    // Its name keeps clear of the stop line, which has a name of its own.
    const ty = Math.abs(my - tip) < 30 ? (tip + 34 < ny + sp.to * s || my >= tip ? tip + 34 : tip - 34) : my
    b.texts.push({ text: 'Striatum', x: lx + lw + 8, y: ty - 7, size: 12, weight: 600, color: ACCENT })
    b.texts.push({ text: `${sp.from.toFixed(1)} to ${sp.to.toFixed(1)} mm`, x: lx + lw + 8, y: ty + 7, size: 11, color: SUB })
  }
  b.strokes.push({ pts: [[lx, ny, lx + lw, ny, lx + lw, ny + end * s, lx, ny + end * s, lx, ny]], pen: 1, color: INK, layer: 'log-frame' })
  const step = s >= 22 ? 1 : 2
  for (let v = 0; v <= end; v += step) {
    b.strokes.push({ pts: [[lx - 5, ny + v * s, lx, ny + v * s]], pen: 1, color: INK, layer: 'log-frame' })
    b.texts.push({ text: v === 0 ? '0 mm' : String(v), x: lx - 8, y: ny + v * s, size: 10.5, color: SUB, align: 'right' })
  }
  if (st.stopped || st.marks) for (const c of p.cells) {
    if (c.depth > st.depth) break
    const y = ny + c.depth * s
    if (c.voice === 'd1') b.dots!.push({ x: lx + lw * 0.68, y, r: 1.9, color: ACCENT, layer: 'log-canonical-d1' })
    else if (c.voice === 'd2') b.dots!.push({ x: lx + lw * 0.86, y, r: 1.9, color: ACCENT, ring: true, layer: 'log-canonical-d2' })
    else b.strokes.push({ pts: [[lx + 2, y, lx + (c.voice === 'neuron' ? lw * 0.5 : lw * 0.22), y]], pen: 1, color: c.voice === 'neuron' ? '#6E6E73' : '#A1A1A6', layer: c.voice === 'neuron' ? 'log-other-neurons' : 'log-other-cells' })
  }
  if (st.stopped) {
    b.strokes.push({ pts: [[nx + 5, tip, lx + lw + 6, tip]], pen: 1, color: INK, dash: [3, 2.5], layer: 'stop-line' })
    b.texts.push({ text: wide ? `You stopped, ${st.depth.toFixed(1)} mm` : `Stop, ${st.depth.toFixed(1)}`, x: lx + lw + 8, y: tip, size: 12, weight: 600 })
    noteLines(b, NOTE, ox, noteLines(b, verdict, ox, bottom + 48, chars, 12.5, INK, 17) + 4, chars, 11, SUB)
    const n = (v: string) => p.cells.filter(c => c.voice === v && c.depth <= st.depth).length
    b.alt = [verdict, `The needle passed ${n('d1')} canonical D1 and ${n('d2')} canonical D2 spiny neurons, ${n('neuron')} other neurons and ${n('other')} other cells.`, NOTE]
  }
  return b
}
