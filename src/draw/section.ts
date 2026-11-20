// Draw a section as an atlas plate: stippled cells (selected groups in the
// accent, all others small and grey), region lines by weight, a dash-dot
// midline, leader-line labels and a graphic scale bar. Pure functions over a
// canvas context, so the screen and the PNG export share them.
import { GROUP_INDEX, GROUPS, type GroupKey } from '../data/groups'
import type { SectionData } from '../data/types'
import { CONF, CONF_BANDS, CONTEXT, FOCUS, FONT, INK, LINE_ORDER, LINE_STYLE, LW, PAPER, SUB } from './tokens'

export interface Rect { x: number; y: number; w: number; h: number }
/** Screen position = origin + mm * s. */
export interface Transform { s: number; ox: number; oy: number }

export const X = (T: Transform, x: number) => T.ox + x * T.s
export const Y = (T: Transform, y: number) => T.oy + y * T.s

export function fit(bbox: readonly number[], r: Rect, pad = 6): Transform {
  const w = bbox[2]! - bbox[0]!, h = bbox[3]! - bbox[1]!
  const s = Math.min((r.w - 2 * pad) / w, (r.h - 2 * pad) / h)
  return { s, ox: r.x + (r.w - w * s) / 2 - bbox[0]! * s, oy: r.y + (r.h - h * s) / 2 - bbox[1]! * s }
}
export function atScale(bbox: readonly number[], r: Rect, s: number): Transform {
  const w = bbox[2]! - bbox[0]!, h = bbox[3]! - bbox[1]!
  return { s, ox: r.x + (r.w - w * s) / 2 - bbox[0]! * s, oy: r.y + (r.h - h * s) / 2 - bbox[1]! * s }
}

// Stipple thinning: at low zoom there are more cells than pixels, so a fixed,
// repeatable share is drawn. Every group gets the same share, with no
// exceptions, so relative density stays true (the help text promises this).
export const keepCell = (i: number, share: number) => share >= 1 || (Math.imul(i + 1, 2654435761) >>> 0) / 4294967296 < share
export function thinShare(d: SectionData, T: Transform, target = 0.09): number {
  const area = Math.max(1, (d.bbox[2] - d.bbox[0]) * T.s * (d.bbox[3] - d.bbox[1]) * T.s * 0.55)
  return Math.min(1, target / (d.n / area))
}

const sprites = new Map<string, { img: HTMLCanvasElement; half: number; size: number }>()
function sprite(shape: 'dot' | 'ring', r: number, color: string, lw: number, dpr: number) {
  const key = `${shape}|${r}|${color}|${lw}|${dpr}`
  let sp = sprites.get(key)
  if (sp) return sp
  const size = Math.ceil((r + lw + 1) * 2 * dpr)
  const c = document.createElement('canvas')
  c.width = c.height = size
  const g = c.getContext('2d')!
  g.scale(dpr, dpr)
  const m = size / dpr / 2
  g.beginPath()
  g.arc(m, m, r, 0, Math.PI * 2)
  if (shape === 'dot') { g.fillStyle = color; g.fill() } else { g.strokeStyle = color; g.lineWidth = lw; g.stroke() }
  sp = { img: c, half: m, size: size / dpr }
  sprites.set(key, sp)
  return sp
}

export interface CellStyle { focus: GroupKey[]; minConf: number; dpr: number }

/** Which cells to draw and how, shared by the canvas and the SVG export. */
export function cellPlan(d: SectionData, T: Transform, st: CellStyle) {
  const share = thinShare(d, T)
  const focusIdx = st.focus.map(k => GROUP_INDEX[k])
  // One share for every cell, whatever its group: a rare group is thinned like the rest.
  const keep = (i: number) => keepCell(i, share)
  return { share, focusIdx, keep }
}

export function drawCells(ctx: CanvasRenderingContext2D, d: SectionData, T: Transform, st: CellStyle): void {
  const { focusIdx, keep } = cellPlan(d, T, st)
  const cs = 0.9
  for (let gi = 0; gi < GROUPS.length; gi++) {
    if (focusIdx.includes(gi)) continue
    ctx.fillStyle = CONTEXT[GROUPS[gi]!.key]
    for (let i = 0; i < d.n; i++) {
      if (d.group[i] !== gi || d.conf[i]! < st.minConf || !keep(i)) continue
      ctx.fillRect(X(T, d.x[i]!) - cs / 2, Y(T, d.y[i]!) - cs / 2, cs, cs)
    }
  }
  for (let f = focusIdx.length - 1; f >= 0; f--) {
    const spec = FOCUS[Math.min(f, FOCUS.length - 1)]!
    const sp = sprite(spec.shape, spec.r, spec.color, spec.lw, st.dpr)
    const gi = focusIdx[f]!
    for (let i = 0; i < d.n; i++) {
      if (d.group[i] !== gi || d.conf[i]! < st.minConf || !keep(i)) continue
      ctx.drawImage(sp.img, X(T, d.x[i]!) - sp.half, Y(T, d.y[i]!) - sp.half, sp.size, sp.size)
    }
  }
}

export function drawLines(ctx: CanvasRenderingContext2D, d: SectionData, T: Transform, scale = 1): void {
  ctx.lineJoin = 'round'
  ctx.lineCap = 'round'
  for (const cls of LINE_ORDER) {
    const style = LINE_STYLE[cls]
    ctx.lineWidth = LW[style.pen]! * scale
    ctx.strokeStyle = style.color
    ctx.beginPath()
    for (const L of d.lines) {
      if (L.cls !== cls) continue
      const p = L.pts
      ctx.moveTo(X(T, p[0]!), Y(T, p[1]!))
      for (let k = 2; k < p.length; k += 2) ctx.lineTo(X(T, p[k]!), Y(T, p[k + 1]!))
      if (L.closed) ctx.closePath()
    }
    ctx.stroke()
  }
  if (d.midline !== null) {
    ctx.save()
    ctx.setLineDash([9, 3, 1.5, 3])
    ctx.lineWidth = LW[1]
    ctx.strokeStyle = INK
    ctx.beginPath()
    ctx.moveTo(X(T, d.midline), Y(T, d.bbox[1]) - 8)
    ctx.lineTo(X(T, d.midline), Y(T, d.bbox[3]) + 8)
    ctx.stroke()
    ctx.restore()
  }
}

export function label(ctx: CanvasRenderingContext2D, s: string, x: number, y: number, o: { size?: number; weight?: number; color?: string; align?: CanvasTextAlign } = {}): void {
  ctx.font = `${o.weight ?? 400} ${o.size ?? 12.5}px ${FONT}`
  ctx.fillStyle = o.color ?? INK
  ctx.textAlign = o.align ?? 'left'
  ctx.textBaseline = 'middle'
  ctx.fillText(s, x, y)
}

/** Break a label into lines that fit `maxW`: two balanced lines if they fit, else as many as needed. */
export function wrapLabel(text: string, maxW: number, measure: (s: string) => number): string[] {
  if (measure(text) <= maxW) return [text]
  const words = text.split(' ')
  let best: string[] = [text], bestW = Infinity
  for (let k = 1; k < words.length; k++) {
    const a = words.slice(0, k).join(' '), b = words.slice(k).join(' ')
    const w = Math.max(measure(a), measure(b))
    if (w < bestW) { bestW = w; best = [a, b] }
  }
  if (bestW <= maxW) return best
  // Too long for two lines: fill lines word by word.
  const lines: string[] = []
  let line = ''
  for (const word of words) {
    const next = line ? `${line} ${word}` : word
    if (line && measure(next) > maxW) { lines.push(line); line = word } else line = next
  }
  if (line) lines.push(line)
  return lines
}
const approxMeasure = (s: string) => s.length * 6.4

/** Leader-line tags placed beside the drawing, wrapped to fit, never overlapping. */
export function placeTags(d: SectionData, T: Transform, colX: number, side: 'left' | 'right', top: number, bottom: number,
  maxW = Infinity, measure: (s: string) => number = approxMeasure, lineH = 13) {
  return columnLabels(d.tags.map(t => ({ text: t.text, ax: X(T, t.x), ay: Y(T, t.y) })), colX, side, top, bottom, maxW, measure, lineH)
}
/**
 * Labels in a column beside a drawing: each wrapped to fit, kept in the order
 * of its anchor from top to bottom, pushed apart so none overlap, and kept
 * between `top` and `bottom`. Shared by the sections and the 3D views.
 */
export function columnLabels(anchors: { text: string; ax: number; ay: number }[], colX: number, side: 'left' | 'right', top: number, bottom: number,
  maxW = Infinity, measure: (s: string) => number = approxMeasure, lineH = 13) {
  const items = anchors.map(t => ({ text: t.text, lines: wrapLabel(t.text, maxW, measure), ax: t.ax, ay: t.ay, ly: t.ay }))
  items.sort((a, b) => a.ay - b.ay)
  const gap = lineH + 4
  const height = (it: { lines: string[] }) => gap + (it.lines.length - 1) * lineH
  let last = -Infinity, lastH = 0
  for (const it of items) { it.ly = Math.max(it.ay, last + lastH, top); last = it.ly; lastH = height(it) }
  const end = items.length ? items[items.length - 1]!.ly + (items[items.length - 1]!.lines.length - 1) * lineH : 0
  const over = end - bottom
  if (over > 0) for (const it of items) it.ly -= over
  for (let k = 1; k < items.length; k++) { const min = items[k - 1]!.ly + height(items[k - 1]!); if (items[k]!.ly < min) items[k]!.ly = min }
  return items.map(it => ({ ...it, lx: colX, side, lineH }))
}
export function drawTags(ctx: CanvasRenderingContext2D, placed: ReturnType<typeof placeTags>, color = '#B3241B'): void {
  ctx.lineWidth = LW[1]
  ctx.strokeStyle = color
  ctx.fillStyle = color
  for (const p of placed) {
    const ex = p.side === 'right' ? p.lx - 6 : p.lx + 6
    ctx.beginPath()
    ctx.moveTo(p.ax, p.ay)
    ctx.lineTo(ex + (p.side === 'right' ? -10 : 10), p.ly)
    ctx.lineTo(ex, p.ly)
    ctx.stroke()
    ctx.beginPath()
    ctx.arc(p.ax, p.ay, 1.9, 0, Math.PI * 2)
    ctx.fill()
    p.lines.forEach((line, k) => label(ctx, line, p.lx, p.ly + k * p.lineH, { size: 12.5, align: p.side === 'right' ? 'left' : 'right' }))
  }
}
/** Text width at the label size, for wrapping. */
export function canvasMeasure(ctx: CanvasRenderingContext2D): (s: string) => number {
  ctx.font = `400 12.5px ${FONT}`
  return s => ctx.measureText(s).width
}

const NICE = [0.01, 0.02, 0.05, 0.1, 0.2, 0.25, 0.5, 1, 2, 5, 10, 20, 50]
export function niceLength(maxMm: number): number {
  let best = NICE[0]!
  for (const s of NICE) if (s <= maxMm) best = s
  return best
}
export const lengthLabel = (mm: number) => (mm >= 1 ? `${mm} mm` : `${Math.round(mm * 1000)} µm`)

/** Graphic scale bar: alternating black and white quarters, as on a plan. */
export function drawScaleBar(ctx: CanvasRenderingContext2D, x: number, y: number, pxPerMm: number, maxW = 110): void {
  const L = niceLength(maxW / pxPerMm), w = L * pxPerMm, q = w / 4
  for (let k = 0; k < 4; k++) { ctx.fillStyle = k % 2 ? PAPER : INK; ctx.fillRect(x + k * q, y - 3, q, 6) }
  ctx.lineWidth = LW[1]
  ctx.strokeStyle = INK
  ctx.strokeRect(x, y - 3, w, 6)
  label(ctx, '0', x, y + 13, { size: 11.5, align: 'center' })
  label(ctx, lengthLabel(L), x + w, y + 13, { size: 11.5, align: 'center' })
}

/** Confidence map: darker is surer; every cell below 70 % gets an accent dot. */
export function drawConfidence(ctx: CanvasRenderingContext2D, d: SectionData, T: Transform, dpr: number): void {
  const share = thinShare(d, T, 0.16)
  // Lightest band first, so the surest cells land on top.
  for (let b = CONF_BANDS.length - 1; b >= 0; b--) {
    const [min, color] = CONF_BANDS[b]!
    const max = b === 0 ? 101 : CONF_BANDS[b - 1]![0]
    ctx.fillStyle = color
    for (let i = 0; i < d.n; i++) {
      const c = d.conf[i]!
      if (c < min || c >= max || !keepCell(i, share)) continue
      ctx.fillRect(X(T, d.x[i]!) - 0.65, Y(T, d.y[i]!) - 0.65, 1.3, 1.3)
    }
  }
  const sp = sprite('dot', 1.5, CONF.flag, 0, dpr)
  for (let i = 0; i < d.n; i++) {
    if (d.conf[i]! >= 70 || !keepCell(i, share)) continue
    ctx.drawImage(sp.img, X(T, d.x[i]!) - sp.half, Y(T, d.y[i]!) - sp.half, sp.size, sp.size)
  }
}
export function confidenceStats(d: SectionData) {
  let low = 0, min = 100
  const hist = new Array<number>(10).fill(0)
  for (let i = 0; i < d.n; i++) { const c = d.conf[i]!; if (c < 70) low++; if (c < min) min = c; hist[Math.min(9, Math.floor(c / 10))]!++ }
  return { low, share: d.n ? low / d.n : 0, min: min / 100, hist }
}
export { SUB }
