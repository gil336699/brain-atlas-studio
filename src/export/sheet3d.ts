// The export sheet for the 3D drawings: the same A3 sheet and title block as
// the section sheets, with the drawing at a standard magnification. Lines are
// vector paths on named layers; the local colour and soft shade is one image
// layer under them. SVG and PNG come from the same built geometry.
import type { SectionData } from '../data/types'
import { drawCells, drawLines, label, niceLength, type Transform } from '../draw/section'
import { INK, PAPER, SUB } from '../draw/tokens'
import type { Mesh } from '../geom/surface'
import { drawingById } from '../views/drawings'
import { buildExploded, buildKeyPlan, buildOrtho, buildSeeThrough, type Built3D, type Options3D } from '../views3d/build'
import { describeView, keyPlanAreas, type Drawing3D, type View3D } from '../views3d/layout'
import type { DrawingId } from '../views/drawings'
import { builtSVG, paintBuilt } from '../views3d/paint'
import { canvasPNG, drawTitleBlockPNG } from './png'
import { bestMag, datasetRows, magLabel, MAGS, SHEET, sectionGroupsSVG, titleBlockSVG } from './sheet'

/** Build resolution: px per sheet mm. */
export const PX_PER_MM_3D = 4
export const METHOD_3D = 'Hidden lines and line art after ln (M. Fogleman, MIT). Soft shade after Illustrate (D. S. Goodsell, Apache 2.0).'
const METHOD = METHOD_3D

export interface Sheet3D {
  id: DrawingId
  built: Built3D
  mag: number
  area: { x: number; y: number; w: number; h: number }
  date: string
  inset: { d: SectionData; T: Transform; mag: number; rect: { x: number; y: number; w: number; h: number } } | null
  /** How the drawing is scaled on the sheet: one standard magnification, a scale bar per frame, or a diagram. */
  scaleKind: 'mag' | 'frames' | 'diagram'
  method: string
  /** A line under the heading, such as where the viewer stands. */
  subtitle?: string
}

/** The sheet's drawing area in mm, and the build size in px for it. */
export function sheetArea() {
  const area = { x: SHEET.margin, y: SHEET.margin + 8, w: SHEET.w - 2 * SHEET.margin, h: SHEET.h - 2 * SHEET.margin - SHEET.titleH - 14 }
  return { area, W: Math.round(area.w * PX_PER_MM_3D), H: Math.round(area.h * PX_PER_MM_3D) }
}

/** How the current drawing is built for the sheet: its builder (given a scale when it has one), scale kind and method line. */
export interface ExportSpec { build: (W: number, H: number, scale?: number) => Built3D; scaleKind: Sheet3D['scaleKind']; method: string; subtitle?: string }

/**
 * Lay out any built drawing on the sheet. With scaleKind 'mag' it is built
 * once fitted, then again at the largest standard magnification under that.
 */
export function sheetFromBuild(id: DrawingId, build: (W: number, H: number, scale?: number) => Built3D, scaleKind: Sheet3D['scaleKind'], method: string, date = new Date(), subtitle?: string): Sheet3D {
  const { area, W, H } = sheetArea()
  let built = build(W, H), mag = 0
  if (scaleKind === 'mag' && built.scales[0]) {
    const mFit = (built.scales[0].pxPerUm * 1000) / PX_PER_MM_3D
    mag = [...MAGS].reverse().find(v => v <= mFit) ?? MAGS[0]!
    built = build(W, H, (mag * PX_PER_MM_3D) / 1000)
  }
  // A drawing with nothing to measure (no striatum in either section, say) has no
  // magnification to state: the sheet says it is not to scale.
  const kind: Sheet3D['scaleKind'] = scaleKind === 'mag' && !mag ? 'diagram' : scaleKind
  const pad = (v: number) => String(v).padStart(2, '0')
  return { id, built, mag, area, inset: null, scaleKind: kind, method, subtitle, date: `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}` }
}

function build(id: Drawing3D, m: Record<string, Mesh>, W: number, H: number, o: Options3D): Built3D {
  if (id === 'V-05') return buildExploded(m, W, H, o)
  if (id === 'V-06') return buildOrtho(m, W, H, o)
  if (id === 'V-07') return buildSeeThrough(m, W, H, o)
  return buildKeyPlan(m, W, H, o, keyPlanAreas(W, H).plan)
}

/** Lay out a 3D drawing on the sheet at the largest standard magnification that fits. */
export function sheet3DLayout(id: Drawing3D, meshes: Record<string, Mesh>, view: View3D, measure: (s: string) => number, opts: { date?: Date; section?: SectionData | null; sectionAp?: number | null } = {}): Sheet3D {
  const area = { x: SHEET.margin, y: SHEET.margin + 8, w: SHEET.w - 2 * SHEET.margin, h: SHEET.h - 2 * SHEET.margin - SHEET.titleH - 14 }
  const W = Math.round(area.w * PX_PER_MM_3D), H = Math.round(area.h * PX_PER_MM_3D)
  const o: Options3D = { style: view.style, yaw: view.yaw, pitch: view.pitch, explode: view.explode, draft: false, measure, sectionAp: opts.sectionAp ?? null, sectionId: 'V-01' }
  const fitted = build(id, meshes, W, H, o)
  // Sheet mm per tissue mm at the fitted size; then the largest standard magnification under it.
  const mFit = ((fitted.scales[0]?.pxPerUm ?? 0.01) * 1000) / PX_PER_MM_3D
  const mag = [...MAGS].reverse().find(v => v <= mFit) ?? MAGS[0]!
  const built = build(id, meshes, W, H, { ...o, scale: (mag * PX_PER_MM_3D) / 1000 })
  let inset: Sheet3D['inset'] = null
  if (id === 'V-03' && opts.section) {
    const s = keyPlanAreas(W, H).sec, k = 1 / PX_PER_MM_3D
    const rect = { x: area.x + s.x * k, y: area.y + (s.y + 18) * k, w: s.w * k, h: (s.h - 18) * k }
    const d = opts.section, im = bestMag(d, rect.w, rect.h)
    const bw = d.bbox[2] - d.bbox[0], bh = d.bbox[3] - d.bbox[1]
    inset = { d, mag: im, rect, T: { s: im, ox: rect.x + (rect.w - bw * im) / 2 - d.bbox[0] * im, oy: rect.y + (rect.h - bh * im) / 2 - d.bbox[1] * im } }
  }
  const date = opts.date ?? new Date()
  const pad = (v: number) => String(v).padStart(2, '0')
  const subtitle = id === 'V-05' || id === 'V-07' ? `Mouse, left hemisphere, ${describeView(view.yaw, view.pitch)}.` : undefined
  return { id, built, mag, area, inset, scaleKind: 'mag', method: METHOD, subtitle, date: `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}` }
}

export function titleRows3D(s: Sheet3D): [string, string][] {
  const d = drawingById(s.id)!
  return [
    ['Project', 'Brain Atlas Studio'],
    ['Drawing', `${d.id} ${d.name}`],
    ['Scale', s.scaleKind === 'mag' ? `${magLabel(s.mag)}${s.inset ? `; section ${magLabel(s.inset.mag)}` : ''}` : s.scaleKind === 'frames' ? 'Each frame has its own scale bar' : 'Not to scale (a diagram)'],
    ['Date', s.date],
    ...datasetRows(d.datasets),
    ['Method', s.method],
  ]
}

const f2 = (v: number) => v.toFixed(2)
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;')

/** Where the first scale bar's magnification note goes, in sheet mm. */
export function scaleNote(s: Sheet3D): { x: number; y: number } | null {
  const sc = s.built.scales[0]
  if (!sc || s.scaleKind !== 'mag') return null
  const k = 1 / PX_PER_MM_3D
  // Under the scale bar, or beside it where a caption sits under it.
  const caption = s.built.texts.some(t => Math.abs(t.y - (sc.y + 30)) < 14 && t.x < sc.x + 90 && t.x > sc.x - 90)
  const bar = niceLength(100 / (sc.pxPerUm * 1000)) * sc.pxPerUm * 1000
  return caption ? { x: s.area.x + (sc.x + bar + 10) * k, y: s.area.y + (sc.y + 4) * k } : { x: s.area.x + sc.x * k, y: s.area.y + (sc.y + 30) * k }
}

export function sheet3DSVG(s: Sheet3D, fillHref: string | null): string {
  const { w, h, margin } = SHEET
  const d = drawingById(s.id)!
  const parts: string[] = []
  parts.push(`<g id="heading" font-family="Helvetica, Arial, sans-serif" fill="${INK}"><text x="${margin}" y="${margin + 3}" font-size="3.6" font-weight="700">${esc(`${d.id} ${d.name}`)}</text>${s.subtitle ? `<text x="${margin + 150}" y="${margin + 3}" font-size="2.6" fill="${SUB}">${esc(s.subtitle)}</text>` : ''}</g>`)
  parts.push(builtSVG(s.built, 1 / PX_PER_MM_3D, s.area.x, s.area.y, s.mag, fillHref))
  const note = scaleNote(s)
  if (note) parts.push(`<g id="magnification" font-family="Helvetica, Arial, sans-serif" font-size="2.6" fill="${INK}"><text x="${f2(note.x)}" y="${f2(note.y)}">Scale ${magLabel(s.mag)}</text></g>`)
  if (s.inset) {
    const { d: sec, T, rect, mag } = s.inset
    parts.push(...sectionGroupsSVG(sec, T, ['d1', 'd2'], false, 'section-a'))
    parts.push(`<g id="section-a-heading" font-family="Helvetica, Arial, sans-serif" fill="${INK}"><text x="${f2(rect.x)}" y="${f2(rect.y - 3)}" font-size="3.1" font-weight="700">${esc(`Section A: ${sec.title}`)}</text><text x="${f2(rect.x)}" y="${f2(rect.y + rect.h + 5)}" font-size="2.6" fill="${SUB}">Section A at ${magLabel(mag)}</text></g>`)
  }
  parts.push(titleBlockSVG(titleRows3D(s)))
  return `<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${w}mm" height="${h}mm" viewBox="0 0 ${w} ${h}">\n<title>Brain Atlas Studio ${d.id}</title>\n<rect id="paper" width="${w}" height="${h}" fill="${PAPER}"/>\n${parts.join('\n')}\n</svg>\n`
}

/** The same sheet as a PNG at `dpi` (browser only). */
export function renderSheet3DPNG(s: Sheet3D, dpi = 150): Promise<Blob> {
  const scale = dpi / 96, k = 96 / 25.4
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(SHEET.w * k * scale); canvas.height = Math.round(SHEET.h * k * scale)
  const ctx = canvas.getContext('2d')!
  ctx.setTransform(scale, 0, 0, scale, 0, 0)
  ctx.fillStyle = PAPER; ctx.fillRect(0, 0, SHEET.w * k, SHEET.h * k)
  const d = drawingById(s.id)!
  label(ctx, `${d.id} ${d.name}`, SHEET.margin * k, (SHEET.margin + 2) * k, { size: 13.6, weight: 700 })
  if (s.subtitle) label(ctx, s.subtitle, (SHEET.margin + 150) * k, (SHEET.margin + 2) * k, { size: 9.8, color: SUB })
  ctx.save()
  ctx.translate(s.area.x * k, s.area.y * k)
  ctx.scale(k / PX_PER_MM_3D, k / PX_PER_MM_3D)
  paintBuilt(ctx, s.built)
  ctx.restore()
  const note = scaleNote(s)
  if (note) label(ctx, `Scale ${magLabel(s.mag)}`, note.x * k, note.y * k, { size: 9.8 })
  if (s.inset) {
    const { d: sec, T, rect, mag } = s.inset
    const Tpx: Transform = { s: T.s * k, ox: T.ox * k, oy: T.oy * k }
    drawCells(ctx, sec, Tpx, { focus: ['d1', 'd2'], minConf: 0, dpr: scale })
    drawLines(ctx, sec, Tpx)
    label(ctx, `Section A: ${sec.title}`, rect.x * k, (rect.y - 4) * k, { size: 11.7, weight: 700 })
    label(ctx, `Section A at ${magLabel(mag)}`, rect.x * k, (rect.y + rect.h + 5) * k, { size: 9.8, color: SUB })
  }
  drawTitleBlockPNG(ctx, titleRows3D(s), k)
  return canvasPNG(canvas, dpi)
}
