// The export sheet (V-16): an A3 landscape drawing sheet in millimetres. Each
// pane is drawn at a standard magnification (like 1:50 on a plan, but larger
// than life, such as 10 : 1), with ISO pen widths, one named group (an
// Illustrator layer) per element, and a title block that carries every
// dataset's license and credit. SVG and PNG come from the same layout.
import { GROUPS, GROUP_INDEX, type GroupKey } from '../data/groups'
import { DATASETS, type DatasetId } from '../data/licenses'
import type { SectionData } from '../data/types'
import { scoreLine, SCORE_NOTE } from '../data/titles'
import { keyRow, legendItems } from '../draw/legend'
import { cellPlan, confidenceStats, keepCell, lengthLabel, niceLength, placeTags, thinShare, wrapLabel, type Transform } from '../draw/section'
import { ACCENT, CONF_BANDS, CONTEXT, FOCUS, INK, ISO_MM, LINE_ORDER, LINE_STYLE, SUB } from '../draw/tokens'

export type ViewKind = 'pair' | 'scale' | 'confidence'
export const VIEW_NAMES: Record<ViewKind, { id: string; name: string }> = {
  pair: { id: 'V-01', name: 'Human and mouse, side by side' },
  scale: { id: 'V-02', name: 'Human and mouse at one scale' },
  confidence: { id: 'V-04', name: 'Mapping confidence' },
}

export const SHEET = { w: 420, h: 297, margin: 12, titleH: 40 }
/** The label column at each pane's right edge, in sheet mm; drawings stay clear of it. */
export const LABEL_COL = 36
export const MAGS = [0.5, 1, 2, 2.5, 4, 5, 10, 20, 25, 50, 100, 200, 250, 500]
/** Paper px per paper mm, used to keep stipple density the same as on screen. */
const PX_PER_MM = 96 / 25.4

export interface SheetPane { section: SectionData; mag: number; T: Transform; rect: { x: number; y: number; w: number; h: number }; heading: string }
export interface SheetLayout { view: ViewKind; panes: SheetPane[]; date: string; focus: GroupKey[] }

export function bestMag(section: SectionData, w: number, h: number, cap = Infinity): number {
  const bw = section.bbox[2] - section.bbox[0], bh = section.bbox[3] - section.bbox[1]
  let best = MAGS[0]!
  for (const m of MAGS) if (bw * m <= w && bh * m <= h && m <= cap) best = m
  return best
}

export function sheetLayout(view: ViewKind, sections: SectionData[], focus: GroupKey[], date = new Date()): SheetLayout {
  const { w, h, margin, titleH } = SHEET
  // The confidence sheet needs room above the panes for its score notes.
  const gap = 14, top = margin + (view === 'confidence' ? 17 : 10), areaH = h - margin - titleH - top - 16
  const paneW = (w - 2 * margin - gap * (sections.length - 1)) / sections.length
  const rects = sections.map((_, k) => ({ x: margin + k * (paneW + gap), y: top, w: paneW, h: areaH }))
  let mags = sections.map((s, k) => bestMag(s, rects[k]!.w - LABEL_COL - 4, rects[k]!.h))
  if (view === 'scale') { const m = Math.min(...mags); mags = mags.map(() => m) }
  const panes = sections.map((section, k) => {
    const r = rects[k]!, m = mags[k]!
    const bw = section.bbox[2] - section.bbox[0], bh = section.bbox[3] - section.bbox[1]
    // Centred in the pane left of the label column, so labels never print over the drawing.
    const T: Transform = { s: m, ox: r.x + (r.w - LABEL_COL - bw * m) / 2 - section.bbox[0] * m, oy: r.y + (r.h - bh * m) / 2 - section.bbox[1] * m }
    return { section, mag: m, T, rect: r, heading: `${section.species === 'mouse' ? 'Mouse' : 'Human'}: ${section.title}` }
  })
  const pad = (v: number) => String(v).padStart(2, '0')
  return { view, panes, date: `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`, focus }
}

export const magLabel = (m: number) => (m >= 1 ? `${m} : 1` : `1 : ${1 / m}`)
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
const f = (v: number) => v.toFixed(2)

export function datasetsOf(layout: SheetLayout): DatasetId[] {
  return [...new Set(layout.panes.flatMap(p => p.section.datasets))]
}

/** Title block rows, shared by SVG and PNG. */
export function titleRows(layout: SheetLayout): [string, string][] {
  const v = VIEW_NAMES[layout.view]
  const ids = datasetsOf(layout)
  return [
    ['Project', 'Brain Atlas Studio'],
    ['Drawing', `${v.id} ${v.name}`],
    ['Scale', layout.panes.map(p => `${p.section.species === 'mouse' ? 'Mouse' : 'Human'} ${magLabel(p.mag)}`).join('; ')],
    ['Date', layout.date],
    ...datasetRows(ids),
  ]
}
/** One title block row per dataset: license, then title, release and credit. */
export const datasetRows = (ids: DatasetId[]): [string, string][] => ids.map(id => [DATASETS[id].licenseLabel, `${DATASETS[id].title}, release ${DATASETS[id].release}. ${DATASETS[id].credit}. Cite: ${DATASETS[id].cite}.`])

export function sheetSVG(layout: SheetLayout): string {
  const { w, h } = SHEET
  const parts: string[] = []
  for (const pane of layout.panes) {
    const sp = pane.section.species, d = pane.section, T = pane.T
    const conf = layout.view === 'confidence'
    parts.push(...sectionGroupsSVG(d, T, layout.focus, conf))
    // Labels in a 34 mm column at the pane's right edge, wrapped to fit (2.8 mm
    // type). The confidence sheet has no labels; it says what the score is.
    const placed = conf ? [] : placeTags(d, T, pane.rect.x + pane.rect.w - 34, 'right', pane.rect.y + 4, pane.rect.y + pane.rect.h - 4, 33, s => s.length * 1.45, 3.4)
    const tagParts = placed.map(p => `<path d="M${f(p.ax)} ${f(p.ay)}L${f(p.lx - 4)} ${f(p.ly)}L${f(p.lx - 1.5)} ${f(p.ly)}" fill="none" stroke="${ACCENT}" stroke-width="${ISO_MM[1]}"/><circle cx="${f(p.ax)}" cy="${f(p.ay)}" r="0.5" fill="${ACCENT}"/>${p.lines.map((line, q) => `<text x="${f(p.lx)}" y="${f(p.ly + 1 + q * p.lineH)}" font-size="2.8">${esc(line)}</text>`).join('')}`)
    const head = paneHead(layout, pane)
    const headParts = `<text x="${f(pane.rect.x)}" y="${f(head.y)}" font-size="3.6" font-weight="700">${esc(pane.heading)}</text>${head.notes.map(n => `<text x="${f(pane.rect.x)}" y="${f(n.y)}" font-size="${NOTE_MM.size}" fill="${SUB}">${esc(n.text)}</text>`).join('')}`
    parts.push(`<g id="${sp}-labels" font-family="Helvetica, Arial, sans-serif" fill="${INK}">${headParts}${tagParts.join('')}</g>`)
    // Scale bar and magnification.
    const L = niceLength(40 / pane.mag), bw = L * pane.mag, bx = pane.rect.x, by = pane.rect.y + pane.rect.h + 8
    const quarters = [0, 1, 2, 3].map(q => `<rect x="${f(bx + q * bw / 4)}" y="${f(by - 1)}" width="${f(bw / 4)}" height="2" fill="${q % 2 ? '#FFFFFF' : INK}"/>`).join('')
    parts.push(`<g id="${sp}-scale-bar" font-family="Helvetica, Arial, sans-serif" font-size="2.6" fill="${INK}">${quarters}<rect x="${f(bx)}" y="${f(by - 1)}" width="${f(bw)}" height="2" fill="none" stroke="${INK}" stroke-width="0.18"/><text x="${f(bx)}" y="${f(by + 5)}" text-anchor="middle">0</text><text x="${f(bx + bw)}" y="${f(by + 5)}" text-anchor="middle">${lengthLabel(L)}</text><text x="${f(bx + bw + 8)}" y="${f(by + 1)}">Scale ${magLabel(pane.mag)}</text></g>`)
  }
  parts.push(keySVG(layout))
  parts.push(titleBlockSVG(titleRows(layout)))
  return `<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg" width="${w}mm" height="${h}mm" viewBox="0 0 ${w} ${h}">\n<title>Brain Atlas Studio ${VIEW_NAMES[layout.view].id}</title>\n<rect id="paper" width="${w}" height="${h}" fill="#FFFFFF"/>\n${parts.join('\n')}\n</svg>\n`
}

/** One section's cells (one group per cell group) and region lines as SVG, with T mapping section mm to sheet mm. */
export function sectionGroupsSVG(d: SectionData, T: Transform, focus: GroupKey[], conf: boolean, prefix: string = d.species): string[] {
  const parts: string[] = []
  const sp = prefix
  const k = PX_PER_MM
  // Thin the stipple for the paper scale exactly as the screen does.
  const Tpx: Transform = { s: T.s * k, ox: 0, oy: 0 }
  const { focusIdx, keep } = cellPlan(d, Tpx, { focus: focus, minConf: d.species === 'human' ? 50 : 0, dpr: 1 })
  // The confidence map is denser than the cell map, on screen and on paper.
  const confShare = thinShare(d, Tpx, 0.16)
  const kept = conf ? (i: number) => keepCell(i, confShare) : keep
  for (let gi = 0; gi < GROUPS.length; gi++) {
    const key = GROUPS[gi]!.key, focusAt = focusIdx.indexOf(gi)
    const out: string[] = []
    for (let i = 0; i < d.n; i++) {
      if (d.group[i] !== gi || (!conf && d.species === 'human' && d.conf[i]! < 50) || !kept(i)) continue
      const x = T.ox + d.x[i]! * T.s, y = T.oy + d.y[i]! * T.s
      if (conf) {
        const c = d.conf[i]!
        const band = CONF_BANDS.find(([min]) => c >= min)
        if (!band) out.push(`<circle cx="${f(x)}" cy="${f(y)}" r="0.4" fill="${ACCENT}"/>`)
        else out.push(`<rect x="${f(x - 0.17)}" y="${f(y - 0.17)}" width="0.34" height="0.34" fill="${band[1]}"/>`)
      } else if (focusAt === 0) out.push(`<circle cx="${f(x)}" cy="${f(y)}" r="${f(FOCUS[0].r / k)}" fill="${FOCUS[0].color}"/>`)
      else if (focusAt === 1) out.push(`<circle cx="${f(x)}" cy="${f(y)}" r="${f(FOCUS[1].r / k)}" fill="none" stroke="${FOCUS[1].color}" stroke-width="${f(FOCUS[1].lw / k)}"/>`)
      else out.push(`<rect x="${f(x - 0.12)}" y="${f(y - 0.12)}" width="0.24" height="0.24" fill="${CONTEXT[key]}"/>`)
    }
    if (out.length) parts.push(`<g id="${sp}-cells-${key}">${out.join('')}</g>`)
  }
  const lineParts: string[] = []
  for (const cls of LINE_ORDER) {
    const st = LINE_STYLE[cls]
    const dd = d.lines.filter(L => L.cls === cls).map(L => {
      let s = `M${f(T.ox + L.pts[0]! * T.s)} ${f(T.oy + L.pts[1]! * T.s)}`
      for (let q = 2; q < L.pts.length; q += 2) s += `L${f(T.ox + L.pts[q]! * T.s)} ${f(T.oy + L.pts[q + 1]! * T.s)}`
      return s + (L.closed ? 'Z' : '')
    }).join('')
    if (dd) lineParts.push(`<path d="${dd}" fill="none" stroke="${st.color}" stroke-width="${ISO_MM[st.pen]}" stroke-linejoin="round" stroke-linecap="round" data-class="${cls}"/>`)
  }
  if (d.midline !== null) lineParts.push(`<path d="M${f(T.ox + d.midline * T.s)} ${f(T.oy + d.bbox[1] * T.s - 3)}V${f(T.oy + d.bbox[3] * T.s + 3)}" stroke="${INK}" stroke-width="${ISO_MM[1]}" stroke-dasharray="3 1 0.5 1" data-class="midline"/>`)
  parts.push(`<g id="${sp}-region-lines">${lineParts.join('')}</g>`)
  return parts
}

/** Room for a dataset row's text in the title block, mm: the right two thirds, less the key column. */
const ROW_MM = (SHEET.w - 2 * SHEET.margin) * (2 / 3) - 36
/** A dataset row's type size, mm: at most 2.1, and never under 1.6, the smallest that still reads on paper. */
const ROW_TYPE = { max: 2.1, min: 1.6 }
/** A character's width in type sizes, in the PNG's font, the wider of the two: over a full row, and over the widest part of one. */
const CHAR = { row: 0.53, part: 0.55 }

export interface TitleRow { key: string; lines: string[]; size: number; lead: number; col: 0 | 1; y: number }

/**
 * Where the title block's rows go, for the SVG and the PNG alike, in mm from the block's top: project, drawing, scale and
 * date in the left third, then one row per dataset (license, title, release, credit) in the rest. A row too long for one
 * line takes two or more, so a license's credit never runs off the sheet, and the rows after it move down.
 */
export function titleBlockRows(rows: [string, string][]): TitleRow[] {
  const set = rows.map(([key, val], i): TitleRow => {
    if (i < 4) return { key, lines: [val], size: 2.5, lead: 0, col: 0, y: 7 + i * 8.2 }
    const one = ROW_MM / (val.length * CHAR.row)
    if (one >= ROW_TYPE.min) return { key, lines: [val], size: Math.min(ROW_TYPE.max, one), lead: 0, col: 1, y: 0 }
    const lines = wrapLabel(val, ROW_MM, t => t.length * CHAR.part * ROW_TYPE.min)
    const size = Math.min(ROW_TYPE.max, ROW_MM / (Math.max(...lines.map(t => t.length)) * CHAR.part))
    return { key, lines, size, lead: size * 1.35, col: 1, y: 0 }
  })
  const data = set.slice(4), extra = (r: TitleRow) => (r.lines.length - 1) * r.lead
  const step = Math.min(8.2, (SHEET.titleH - 9 - data.reduce((sum, r) => sum + extra(r), 0)) / Math.max(1, data.length - 1))
  let above = 0
  data.forEach((r, i) => { r.y = 7 + above + i * step; above += extra(r) })
  return set
}

export function titleBlockSVG(rows: [string, string][]): string {
  // Title block: a ruled strip across the bottom of the sheet.
  const { w, h, margin, titleH } = SHEET
  const ty = h - margin - titleH
  const tb: string[] = [`<rect x="${margin}" y="${f(ty)}" width="${w - 2 * margin}" height="${titleH}" fill="none" stroke="${INK}" stroke-width="0.35"/>`]
  const colW = (w - 2 * margin) / 3
  for (const r of titleBlockRows(rows)) {
    const x = margin + 3 + r.col * colW, y = ty + r.y
    // Every dataset row's license key is bold, whatever the license is called.
    const strong = r.col === 1
    tb.push(`<text x="${f(x)}" y="${f(y)}" font-size="2.2"${strong ? ' font-weight="700"' : ''} fill="${strong ? INK : SUB}">${esc(r.key)}</text>`)
    r.lines.forEach((line, q) => tb.push(`<text x="${f(x + (strong ? 30 : 20))}" y="${f(y + q * r.lead)}" font-size="${f(r.size)}">${esc(line)}</text>`))
  }
  tb.push(`<line x1="${f(margin + colW)}" y1="${f(ty)}" x2="${f(margin + colW)}" y2="${f(ty + titleH)}" stroke="${INK}" stroke-width="0.25"/>`)
  return `<g id="title-block" font-family="Helvetica, Arial, sans-serif" fill="${INK}">${tb.join('')}</g>`
}

/** Note type on the sheet, in mm: size, line step and a generous width per character. */
const NOTE_MM = { size: 2.2, step: 2.9, perChar: 1.12 }
/** A pane's heading baseline and, on the confidence sheet, note lines (wrapped to the pane) saying what the score is. */
export function paneHead(layout: SheetLayout, pane: SheetPane): { y: number; notes: { text: string; y: number }[] } {
  if (layout.view !== 'confidence') return { y: pane.rect.y - 4, notes: [] }
  const s = pane.section
  // Macaque and marmoset are typed like human (MapMyCells), so they share its score note.
  const sp = s.species === 'mouse' ? 'mouse' : 'human'
  const lines = wrapLabel(`${SCORE_NOTE[sp]} ${scoreLine(sp, confidenceStats(s))}.`, pane.rect.w, t => t.length * NOTE_MM.perChar)
  const last = pane.rect.y - 2
  const notes = lines.map((text, k) => ({ text, y: last - (lines.length - 1 - k) * NOTE_MM.step }))
  return { y: notes[0]!.y - 4.4, notes }
}
export { NOTE_MM }

/** The row of the scale bars, just above the title block, in sheet mm. */
export const keyY = (layout: SheetLayout) => (layout.panes[0] ? layout.panes[0].rect.y + layout.panes[0].rect.h + 8 : SHEET.h - SHEET.margin - SHEET.titleH - 8)
/** Key size: glyph unit and type size, in sheet mm. */
export const KEY_MM = { u: 2, size: 2.6, perChar: 1.4 }

/** The key, right-aligned on the scale-bar row, so a sheet explains its own marks. */
function keySVG(layout: SheetLayout): string {
  const y = keyY(layout), { u } = KEY_MM
  const slots = keyRow(legendItems(layout.view === 'confidence', layout.focus), SHEET.w - SHEET.margin, s => s.length * KEY_MM.perChar, u)
  const out = slots.map(({ item, gx, gw, tx }) => {
    const cx = gx + gw / 2
    const glyph = item.mark === 'dot' ? `<circle cx="${f(cx)}" cy="${f(y)}" r="0.8" fill="${FOCUS[0].color}"/>`
      : item.mark === 'ring' ? `<circle cx="${f(cx)}" cy="${f(y)}" r="0.85" fill="none" stroke="${FOCUS[1].color}" stroke-width="0.3"/>`
        : item.mark === 'square' ? `<rect x="${f(cx - 0.5)}" y="${f(y - 0.5)}" width="1" height="1" fill="${CONTEXT.neu}"/>`
          : item.mark === 'flag' ? `<circle cx="${f(cx)}" cy="${f(y)}" r="0.8" fill="${ACCENT}"/>`
            : CONF_BANDS.map(([, c], q) => `<rect x="${f(gx + q * u * 1.1)}" y="${f(y - u / 2)}" width="${f(u)}" height="${f(u)}" fill="${c}"/>`).join('')
    return `${glyph}<text x="${f(tx)}" y="${f(y + 0.9)}"${item.quiet ? ` fill="${SUB}"` : ''}>${esc(item.text)}</text>`
  })
  return `<g id="key" font-family="Helvetica, Arial, sans-serif" font-size="${KEY_MM.size}" fill="${INK}">${out.join('')}</g>`
}

export const FOCUS_DEFAULT: GroupKey[] = ['d1', 'd2']
export { GROUP_INDEX }
