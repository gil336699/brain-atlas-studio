// PNG of the export sheet, drawn with the same layout and drawing functions as
// the SVG, at a chosen resolution (dots per inch on the A3 sheet).
import type { SectionData } from '../data/types'
import { canvasMeasure, drawCells, drawConfidence, drawLines, drawTags, label, lengthLabel, niceLength, placeTags, type Transform } from '../draw/section'
import { keyRow, legendItems } from '../draw/legend'
import { ACCENT, CONF_BANDS, CONTEXT, FOCUS, FONT, INK, PAPER, SUB } from '../draw/tokens'
import { withPrintSize } from './pngSize'
import { KEY_MM, keyY, magLabel, NOTE_MM, paneHead, rowSize, SHEET, titleRows, type SheetLayout } from './sheet'

const PX_PER_MM = 96 / 25.4

export function renderSheetPNG(layout: SheetLayout, dpi = 150): Promise<Blob> {
  const scale = dpi / 96
  const W = Math.round(SHEET.w * PX_PER_MM * scale), H = Math.round(SHEET.h * PX_PER_MM * scale)
  const canvas = document.createElement('canvas')
  canvas.width = W
  canvas.height = H
  const ctx = canvas.getContext('2d')!
  ctx.setTransform(scale, 0, 0, scale, 0, 0)
  const k = PX_PER_MM
  ctx.fillStyle = PAPER
  ctx.fillRect(0, 0, SHEET.w * k, SHEET.h * k)
  for (const pane of layout.panes) {
    const d: SectionData = pane.section
    const T: Transform = { s: pane.T.s * k, ox: pane.T.ox * k, oy: pane.T.oy * k }
    if (layout.view === 'confidence') drawConfidence(ctx, d, T, scale)
    else drawCells(ctx, d, T, { focus: layout.focus, minConf: d.species === 'human' ? 50 : 0, dpr: scale })
    drawLines(ctx, d, T)
    const r = { x: pane.rect.x * k, y: pane.rect.y * k, w: pane.rect.w * k, h: pane.rect.h * k }
    // As in the SVG: labels on the cell sheets, score notes on the confidence sheet.
    if (layout.view !== 'confidence') drawTags(ctx, placeTags(d, T, r.x + r.w - 34 * k, 'right', r.y + 4 * k, r.y + r.h - 4 * k, 33 * k, canvasMeasure(ctx)))
    const head = paneHead(layout, pane)
    label(ctx, pane.heading, r.x, head.y * k, { size: 13.6, weight: 700 })
    for (const n of head.notes) label(ctx, n.text, r.x, n.y * k, { size: NOTE_MM.size * k, color: SUB })
    const L = niceLength(40 / pane.mag), bw = L * pane.mag * k, bx = r.x, by = r.y + r.h + 8 * k
    for (let q = 0; q < 4; q++) { ctx.fillStyle = q % 2 ? PAPER : INK; ctx.fillRect(bx + (q * bw) / 4, by - 4, bw / 4, 8) }
    ctx.strokeStyle = INK
    ctx.lineWidth = 0.7
    ctx.strokeRect(bx, by - 4, bw, 8)
    label(ctx, '0', bx, by + 18, { size: 10, align: 'center' })
    label(ctx, lengthLabel(L), bx + bw, by + 18, { size: 10, align: 'center' })
    label(ctx, `Scale ${magLabel(pane.mag)}`, bx + bw + 30, by + 4, { size: 10 })
  }
  // Key, right-aligned on the scale-bar row, as in the SVG.
  const ky = keyY(layout) * k, u = KEY_MM.u * k, keySize = KEY_MM.size * k
  const measure = (s: string) => { ctx.font = `400 ${keySize}px ${FONT}`; return ctx.measureText(s).width }
  for (const { item, gx, gw, tx } of keyRow(legendItems(layout.view === 'confidence', layout.focus), (SHEET.w - SHEET.margin) * k, measure, u)) {
    const cx = gx + gw / 2
    if (item.mark === 'ramp') CONF_BANDS.forEach(([, c], q) => { ctx.fillStyle = c; ctx.fillRect(gx + q * u * 1.1, ky - u / 2, u, u) })
    else if (item.mark === 'square') { ctx.fillStyle = CONTEXT.neu; ctx.fillRect(cx - 0.5 * k, ky - 0.5 * k, k, k) }
    else {
      ctx.beginPath()
      ctx.arc(cx, ky, (item.mark === 'ring' ? 0.85 : 0.8) * k, 0, Math.PI * 2)
      if (item.mark === 'ring') { ctx.strokeStyle = FOCUS[1].color; ctx.lineWidth = 0.3 * k; ctx.stroke() } else { ctx.fillStyle = item.mark === 'dot' ? FOCUS[0].color : ACCENT; ctx.fill() }
    }
    label(ctx, item.text, tx, ky, { size: keySize, color: item.quiet ? SUB : INK })
  }
  drawTitleBlockPNG(ctx, titleRows(layout), k)
  return canvasPNG(canvas, dpi)
}

/** The canvas as a PNG file that says its real size: `dpi` pixels to the inch. */
export async function canvasPNG(canvas: HTMLCanvasElement, dpi: number): Promise<Blob> {
  const png = await new Promise<Blob>((resolve, reject) => canvas.toBlob(b => (b ? resolve(b) : reject(new Error('The PNG could not be made.'))), 'image/png'))
  return withPrintSize(png, dpi)
}

/** The title block on a canvas whose units are px at 96 per inch (k px per mm), as in the SVG. */
export function drawTitleBlockPNG(ctx: CanvasRenderingContext2D, rows: [string, string][], k: number): void {
  const ty = (SHEET.h - SHEET.margin - SHEET.titleH) * k, x0 = SHEET.margin * k, tw = (SHEET.w - 2 * SHEET.margin) * k, th = SHEET.titleH * k
  ctx.strokeStyle = INK
  ctx.lineWidth = 1.3
  ctx.strokeRect(x0, ty, tw, th)
  ctx.beginPath()
  ctx.moveTo(x0 + tw / 3, ty)
  ctx.lineTo(x0 + tw / 3, ty + th)
  ctx.stroke()
  const dataRows = Math.max(1, rows.length - 4)
  const step1 = Math.min(8.2, (SHEET.titleH - 9) / Math.max(1, dataRows - 1)) * k
  rows.forEach(([key, val], i) => {
    const col = i < 4 ? 0 : 1, row = i < 4 ? i : i - 4
    const x = x0 + 3 * k + col * (tw / 3), y = ty + 7 * k + row * (col ? step1 : 8.2 * k)
    const strong = col === 1
    label(ctx, key, x, y, { size: 8.3, color: strong ? INK : SUB, weight: strong ? 700 : 400 })
    label(ctx, val, x + (col ? 30 : 20) * k, y, { size: col ? 7.9 * (rowSize(val) / 2.1) : 9.4 })
  })
}
