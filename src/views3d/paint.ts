// Render a built 3D drawing: on a canvas for the screen, or as SVG groups at
// real millimetres for the export sheet. Both read the same geometry.
import { drawScaleBar, label, lengthLabel, niceLength } from '../draw/section'
import { ACCENT, FONT, INK, ISO_MM, LW, PAPER, SUB } from '../draw/tokens'
import type { Built3D } from './build'

function fillCanvas(b: Built3D): HTMLCanvasElement | null {
  if (!b.fill) return null
  const off = document.createElement('canvas')
  off.width = b.fill.w; off.height = b.fill.h
  off.getContext('2d')!.putImageData(new ImageData(b.fill.rgba as Uint8ClampedArray<ArrayBuffer>, b.fill.w, b.fill.h), 0, 0)
  return off
}

function keynote(ctx: CanvasRenderingContext2D, x: number, y: number, n: number, filled: boolean): void {
  ctx.beginPath(); ctx.arc(x, y, 9, 0, Math.PI * 2)
  ctx.fillStyle = filled ? ACCENT : PAPER; ctx.fill()
  ctx.lineWidth = LW[2]; ctx.strokeStyle = filled ? ACCENT : INK; ctx.stroke()
  label(ctx, String(n), x, y + 0.5, { size: 11, weight: 700, align: 'center', color: filled ? '#FFFFFF' : INK })
}

/** Paint on a canvas whose transform maps CSS px. */
export function paintBuilt(ctx: CanvasRenderingContext2D, b: Built3D): void {
  const img = fillCanvas(b)
  if (img) { ctx.save(); ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high'; ctx.drawImage(img, 0, 0, b.W, b.H); ctx.restore() }
  for (const sh of b.shapes ?? []) {
    ctx.beginPath(); ctx.moveTo(sh.pts[0]!, sh.pts[1]!)
    for (let k = 2; k < sh.pts.length; k += 2) ctx.lineTo(sh.pts[k]!, sh.pts[k + 1]!)
    ctx.closePath(); ctx.fillStyle = sh.fill; ctx.fill()
    if (sh.stroke) { ctx.lineWidth = LW[sh.pen ?? 1]!; ctx.strokeStyle = sh.stroke; ctx.setLineDash(sh.dash ?? []); ctx.stroke(); ctx.setLineDash([]) }
  }
  const strokes = (list: Built3D['strokes']) => {
    ctx.save()
    ctx.lineCap = 'round'; ctx.lineJoin = 'round'
    for (const s of list) {
      ctx.lineWidth = LW[s.pen]!; ctx.strokeStyle = s.color; ctx.setLineDash(s.dash ?? [])
      ctx.beginPath()
      for (const pl of s.pts) { ctx.moveTo(pl[0]!, pl[1]!); for (let k = 2; k < pl.length; k += 2) ctx.lineTo(pl[k]!, pl[k + 1]!) }
      ctx.stroke()
    }
    ctx.restore()
  }
  strokes(b.strokes.filter(s => !s.over))
  for (const d of b.dots ?? []) {
    ctx.beginPath(); ctx.arc(d.x, d.y, d.r, 0, Math.PI * 2)
    if (d.ring) { ctx.lineWidth = Math.max(0.5, d.r * 0.35); ctx.strokeStyle = d.color; ctx.stroke() } else { ctx.fillStyle = d.color; ctx.fill() }
  }
  strokes(b.strokes.filter(s => s.over))
  // Labels with leaders.
  ctx.lineWidth = LW[1]
  for (const l of b.labels) {
    ctx.strokeStyle = INK; ctx.fillStyle = INK
    const ex = l.side === 'right' ? l.lx - 6 : l.lx + 6
    ctx.beginPath(); ctx.moveTo(l.ax, l.ay); ctx.lineTo(ex + (l.side === 'right' ? -10 : 10), l.ly); ctx.lineTo(ex, l.ly); ctx.stroke()
    ctx.beginPath(); ctx.arc(l.ax, l.ay, 1.9, 0, Math.PI * 2); ctx.fill()
    l.lines.forEach((line, k) => label(ctx, line, l.lx, l.ly + k * l.lineH, { size: 12.5, weight: l.weight, color: l.color, align: l.side === 'right' ? 'left' : 'right' }))
  }
  for (const k of b.keynotes) {
    if (Number.isFinite(k.ax)) {
      ctx.lineWidth = LW[1]; ctx.strokeStyle = INK; ctx.fillStyle = INK
      const d = Math.hypot(k.x - k.ax, k.y - k.ay) || 1
      ctx.beginPath(); ctx.moveTo(k.ax, k.ay); ctx.lineTo(k.x - ((k.x - k.ax) / d) * 9, k.y - ((k.y - k.ay) / d) * 9); ctx.stroke()
      ctx.beginPath(); ctx.arc(k.ax, k.ay, 1.9, 0, Math.PI * 2); ctx.fill()
    }
    keynote(ctx, k.x, k.y, k.n, k.filled)
  }
  for (const m of b.marks) {
    ctx.beginPath(); ctx.arc(m.x, m.y, 11, 0, Math.PI * 2); ctx.fillStyle = PAPER; ctx.fill()
    ctx.lineWidth = LW[2]; ctx.strokeStyle = INK; ctx.stroke()
    ctx.beginPath(); ctx.moveTo(m.x - 11, m.y); ctx.lineTo(m.x + 11, m.y); ctx.stroke()
    label(ctx, m.letter, m.x, m.y - 5, { size: 10, weight: 700, align: 'center' })
    label(ctx, m.sheet, m.x, m.y + 5.5, { size: 8, align: 'center', color: SUB })
    const sgn = m.toward === 'left' ? -1 : 1
    ctx.beginPath(); ctx.moveTo(m.x + 11 * sgn, m.y - 6); ctx.lineTo(m.x + 20 * sgn, m.y); ctx.lineTo(m.x + 11 * sgn, m.y + 6); ctx.closePath(); ctx.fillStyle = INK; ctx.fill()
  }
  for (const t of b.texts) label(ctx, t.text, t.x, t.y, { size: t.size, weight: t.weight ?? 400, color: t.color ?? INK, align: t.align ?? 'left' })
  for (const s of b.scales) drawScaleBar(ctx, s.x, s.y, s.pxPerUm * 1000, 100)
}

/** A PNG data URL of the fill image (browser only). */
export function fillDataURL(b: Built3D): string | null {
  const c = fillCanvas(b)
  return c ? c.toDataURL('image/png') : null
}

const f2 = (v: number) => v.toFixed(2)
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

/**
 * SVG groups for a built drawing, mapped to the sheet: x_mm = ox + x * k.
 * `mag` is the drawing's magnification, for the scale bar labels. Pen widths
 * follow ISO 128, like the section sheets.
 */
export function builtSVG(b: Built3D, k: number, ox: number, oy: number, mag: number, fillHref: string | null): string {
  const X = (x: number) => f2(ox + x * k), Y = (y: number) => f2(oy + y * k)
  const out: string[] = []
  // Group ids must be unique in a file: a layer with fills, lines and dots gets
  // one group of each, named for what it holds.
  const used = new Set<string>()
  const uid = (want: string, alt: string) => { let u = used.has(want) ? alt : want, n = 2; while (used.has(u)) u = `${alt}-${n++}`; used.add(u); return u }
  if (fillHref) out.push(`<g id="${uid('local-colour-and-shade', 'local-colour-and-shade')}"><image x="${f2(ox)}" y="${f2(oy)}" width="${f2(b.W * k)}" height="${f2(b.H * k)}" preserveAspectRatio="none" href="${fillHref}" xlink:href="${fillHref}"/></g>`)
  const shapes = new Map<string, string[]>()
  for (const sh of b.shapes ?? []) {
    let d = `M${X(sh.pts[0]!)} ${Y(sh.pts[1]!)}`
    for (let i = 2; i < sh.pts.length; i += 2) d += `L${X(sh.pts[i]!)} ${Y(sh.pts[i + 1]!)}`
    const l = shapes.get(sh.layer) ?? []
    l.push(`<path d="${d}Z" fill="${sh.fill}"${sh.stroke ? ` stroke="${sh.stroke}" stroke-width="${ISO_MM[sh.pen ?? 1]}"${sh.dash ? ` stroke-dasharray="${sh.dash.map(v => f2(v * k)).join(' ')}"` : ''}` : ''}/>`)
    shapes.set(sh.layer, l)
  }
  for (const [id, paths] of shapes) out.push(`<g id="${uid(esc(id), `${esc(id)}-fills`)}">${paths.join('')}</g>`)
  const lines = (list: Built3D['strokes']) => {
    const layers = new Map<string, string[]>()
    for (const s of list) {
      if (!s.pts.length) continue
      const d = s.pts.map(pl => { let p = `M${X(pl[0]!)} ${Y(pl[1]!)}`; for (let i = 2; i < pl.length; i += 2) p += `L${X(pl[i]!)} ${Y(pl[i + 1]!)}`; return p }).join('')
      const dash = s.dash ? ` stroke-dasharray="${s.dash.map(v => f2(v * k)).join(' ')}"` : ''
      const path = `<path d="${d}" fill="none" stroke="${s.color}" stroke-width="${ISO_MM[s.pen]}"${dash} stroke-linecap="round" stroke-linejoin="round"/>`
      const l = layers.get(s.layer) ?? []
      l.push(path)
      layers.set(s.layer, l)
    }
    for (const [id, paths] of layers) out.push(`<g id="${uid(esc(id), `${esc(id)}-lines`)}">${paths.join('')}</g>`)
  }
  lines(b.strokes.filter(s => !s.over))
  const dots = new Map<string, string[]>()
  for (const d of b.dots ?? []) {
    const l = dots.get(d.layer) ?? []
    l.push(d.ring ? `<circle cx="${X(d.x)}" cy="${Y(d.y)}" r="${f2(d.r * k)}" fill="none" stroke="${d.color}" stroke-width="${f2(Math.max(0.5, d.r * 0.35) * k)}"/>` : `<circle cx="${X(d.x)}" cy="${Y(d.y)}" r="${f2(d.r * k)}" fill="${d.color}"/>`)
    dots.set(d.layer, l)
  }
  for (const [id, cs] of dots) out.push(`<g id="${uid(esc(id), `${esc(id)}-dots`)}">${cs.join('')}</g>`)
  lines(b.strokes.filter(s => s.over))
  const font = 'font-family="Helvetica, Arial, sans-serif"'
  const t: string[] = []
  for (const l of b.labels) {
    const ex = l.side === 'right' ? l.lx - 6 : l.lx + 6
    t.push(`<path d="M${X(l.ax)} ${Y(l.ay)}L${X(ex + (l.side === 'right' ? -10 : 10))} ${Y(l.ly)}L${X(ex)} ${Y(l.ly)}" fill="none" stroke="${INK}" stroke-width="${ISO_MM[1]}"/><circle cx="${X(l.ax)}" cy="${Y(l.ay)}" r="0.5" fill="${INK}"/>`)
    l.lines.forEach((line, q) => t.push(`<text x="${X(l.lx)}" y="${Y(l.ly + q * l.lineH + 4)}" font-size="${f2(12.5 * k)}"${l.weight > 500 ? ' font-weight="700"' : ''}${l.side === 'right' ? '' : ' text-anchor="end"'} fill="${l.color}">${esc(line)}</text>`))
  }
  if (t.length) out.push(`<g id="${uid('labels', 'labels')}" ${font}>${t.join('')}</g>`)
  const kn: string[] = []
  for (const n of b.keynotes) {
    if (Number.isFinite(n.ax)) {
      const d = Math.hypot(n.x - n.ax, n.y - n.ay) || 1
      kn.push(`<path d="M${X(n.ax)} ${Y(n.ay)}L${X(n.x - ((n.x - n.ax) / d) * 9)} ${Y(n.y - ((n.y - n.ay) / d) * 9)}" stroke="${INK}" stroke-width="${ISO_MM[1]}"/><circle cx="${X(n.ax)}" cy="${Y(n.ay)}" r="0.5" fill="${INK}"/>`)
    }
    kn.push(`<circle cx="${X(n.x)}" cy="${Y(n.y)}" r="${f2(9 * k)}" fill="${n.filled ? ACCENT : PAPER}" stroke="${n.filled ? ACCENT : INK}" stroke-width="${ISO_MM[2]}"/><text x="${X(n.x)}" y="${Y(n.y + 4)}" font-size="${f2(11 * k)}" font-weight="700" text-anchor="middle" fill="${n.filled ? '#FFFFFF' : INK}">${n.n}</text>`)
  }
  if (kn.length) out.push(`<g id="${uid('keynotes', 'keynotes')}" ${font}>${kn.join('')}</g>`)
  const mk: string[] = []
  for (const m of b.marks) {
    const sg = m.toward === 'left' ? -1 : 1
    mk.push(`<circle cx="${X(m.x)}" cy="${Y(m.y)}" r="${f2(11 * k)}" fill="${PAPER}" stroke="${INK}" stroke-width="${ISO_MM[2]}"/><path d="M${X(m.x - 11)} ${Y(m.y)}H${X(m.x + 11)}" stroke="${INK}" stroke-width="${ISO_MM[2]}"/><path d="M${X(m.x + 11 * sg)} ${Y(m.y - 6)}L${X(m.x + 20 * sg)} ${Y(m.y)}L${X(m.x + 11 * sg)} ${Y(m.y + 6)}Z" fill="${INK}"/><text x="${X(m.x)}" y="${Y(m.y - 2)}" font-size="${f2(10 * k)}" font-weight="700" text-anchor="middle">${esc(m.letter)}</text><text x="${X(m.x)}" y="${Y(m.y + 9)}" font-size="${f2(8 * k)}" text-anchor="middle" fill="${SUB}">${esc(m.sheet)}</text>`)
  }
  if (mk.length) out.push(`<g id="${uid('section-marks', 'section-marks')}" ${font} fill="${INK}">${mk.join('')}</g>`)
  const tx: string[] = []
  for (const s of b.texts) tx.push(`<text x="${X(s.x)}" y="${Y(s.y + s.size * 0.35)}" font-size="${f2(s.size * k)}"${(s.weight ?? 400) > 500 ? ' font-weight="700"' : ''}${s.align === 'center' ? ' text-anchor="middle"' : s.align === 'right' ? ' text-anchor="end"' : ''} fill="${s.color ?? INK}">${esc(s.text)}</text>`)
  if (tx.length) out.push(`<g id="${uid('notes', 'notes')}" ${font}>${tx.join('')}</g>`)
  // Scale bars in true millimetres of tissue at this magnification.
  const sb: string[] = []
  for (const s of b.scales) {
    const L = niceLength(100 / (s.pxPerUm * 1000)), w = L * s.pxPerUm * 1000, x = s.x, y = s.y
    for (let q = 0; q < 4; q++) sb.push(`<rect x="${X(x + (q * w) / 4)}" y="${Y(y - 3)}" width="${f2((w / 4) * k)}" height="${f2(6 * k)}" fill="${q % 2 ? PAPER : INK}"/>`)
    sb.push(`<rect x="${X(x)}" y="${Y(y - 3)}" width="${f2(w * k)}" height="${f2(6 * k)}" fill="none" stroke="${INK}" stroke-width="0.18"/><text x="${X(x)}" y="${Y(y + 16)}" font-size="2.6" text-anchor="middle">0</text><text x="${X(x + w)}" y="${Y(y + 16)}" font-size="2.6" text-anchor="middle">${lengthLabel(L)}</text>`)
  }
  if (sb.length) out.push(`<g id="${uid('scale-bar', 'scale-bar')}" ${font} fill="${INK}">${sb.join('')}</g>`)
  void mag; void FONT
  return out.join('\n')
}
