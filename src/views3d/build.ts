// The 3D drawings (V-03 key plan, V-05 exploded axonometric, V-06 plan and
// elevations, V-07 see-through view) built as geometry in px of a W x H frame:
// a fill image (local colour and soft shade), line strokes, labels, keynotes
// and texts. The screen paints it on a canvas; the export writes the same
// geometry to SVG at real millimetres, so the two always match.
import type { Mesh } from '../geom/surface'
import { camera, ease, explodeLayout, hlrLines, joinRuns, project, softShade, viewMap, visibleAnchors, zbuffer, type BBox, type Camera, type Part, type Shade, type ViewMap } from '../draw3d/engine'
import { computeLineArt, type LineArt } from '../draw3d/lineart'
import { columnLabels, wrapLabel } from '../draw/section'
import { ACCENT, INK, SUB } from '../draw/tokens'

/** Pastel local colours, one per structure (Gil's pick, 2026-11-19). */
export const PASTEL: Record<string, string> = { CP: '#F2A19C', ACB: '#F6BDB7', GPe: '#8FB3EE', GPi: '#A8C3F2', STN: '#F3CF7A', SNr: '#9DD39D', SNc: '#5FB85F', TH: '#C7B3E6', root: '#EFEFF1' }
export const SHELL_WASH = '#F3F3F5'
export const NAMES: Record<string, string> = {
  root: 'Brain', TH: 'Thalamus', CP: 'Caudoputamen (dorsal striatum)', ACB: 'Nucleus accumbens', GPe: 'Globus pallidus, external segment',
  GPi: 'Globus pallidus, internal (entopeduncular)', STN: 'Subthalamic nucleus', SNr: 'Substantia nigra, reticular part', SNc: 'Substantia nigra, compact part',
}
/** Short names for labels on the see-through view. */
const SHORT: Record<string, string> = { CP: 'Caudoputamen (dorsal striatum)', ACB: 'Nucleus accumbens (ventral striatum)', GPe: 'Globus pallidus, external segment', GPi: 'Globus pallidus, internal (entopeduncular)', STN: 'Subthalamic nucleus', SNr: 'Substantia nigra, reticular part', SNc: 'Substantia nigra, compact part', TH: 'Thalamus' }
/** Every part that shows gets a label (the fact-check asked for all eight). */
const p0 = (k: string) => k.length > 0
const INNER = ['TH', 'CP', 'ACB', 'GPe', 'GPi', 'STN', 'SNr', 'SNc']
const FOCUS = ['CP', 'ACB']

export type Style3D = 'shaded' | 'lines'
export interface Stroke { pts: number[][]; pen: number; color: string; dash?: number[]; layer: string; /** Drawn over the cells instead of under them. */ over?: boolean }
export interface Label { text: string; lines: string[]; lx: number; ly: number; ax: number; ay: number; side: 'left' | 'right'; color: string; weight: number; lineH: number }
export interface Keynote { n: number; x: number; y: number; ax: number; ay: number; filled: boolean; name: string }
/** A cell body or soma: a filled disc, or a ring. */
export interface Dot { x: number; y: number; r: number; color: string; ring?: boolean; layer: string }
/** A filled outline (boxes, arrowheads, unit squares), optionally stroked. */
export interface Shape { pts: number[]; fill: string; stroke?: string; pen?: number; dash?: number[]; layer: string }
/** An architectural section mark: the section's letter over the drawing that shows it, with an arrow for the direction of view. */
export interface SectionMark { x: number; y: number; letter: string; sheet: string; toward?: 'left' | 'right' }
export interface TextItem { text: string; x: number; y: number; size: number; weight?: number; color?: string; align?: 'left' | 'center' | 'right' }
export interface Built3D {
  W: number
  H: number
  /** Fill image at `fill.ss` x resolution, covering the frame. */
  fill: Shade | null
  strokes: Stroke[]
  labels: Label[]
  keynotes: Keynote[]
  texts: TextItem[]
  marks: SectionMark[]
  /** Scale bars: where, and px per µm. */
  scales: { x: number; y: number; pxPerUm: number }[]
  /** Facts for the readout, such as how many vector paths. */
  facts: string[]
  /** What the drawing shows, in words, for screen readers. */
  alt?: string[]
  /** Cell bodies and somata. */
  dots?: Dot[]
  /** Filled outlines, drawn under the strokes. */
  shapes?: Shape[]
  /** Key plan only: AP position (µm) under a screen x, and back. */
  ap?: { toX: (ap: number) => number; fromX: (x: number) => number; y0: number; y1: number }
}
export interface Options3D {
  style: Style3D
  yaw: number
  pitch: number
  /** Exploded view: 0 = assembled, 1 = fully taken apart. */
  explode?: number
  /** Quick pass while dragging: flat colour, no shade, no hidden lines. */
  draft?: boolean
  measure: (s: string) => number
  /** Fixed scale in px per µm (exports use a standard magnification); fitted if absent. */
  scale?: number
  /** Key plan: the section's CCF AP position in µm, or null if unregistered. */
  sectionAp?: number | null
  sectionId?: string
}

type Meshes = Record<string, Mesh>
const part = (m: Meshes, key: string, role?: Part['role']): Part | null => (m[key] && m[key]!.nf ? { mesh: m[key]!, role: role ?? (FOCUS.includes(key) ? 'focus' : 'part') } : null)
const present = (ps: (Part | null)[]): Part[] => ps.filter((p): p is Part => !!p)

/** Paint a flat silhouette of `wash` parts under the shaded parts, in the fill image. */
function addWash(fill: Shade, wash: Part[], map: ViewMap, W: number, H: number, color: string): void {
  if (!wash.length) return
  const zb = zbuffer(wash, map, W, H, fill.ss)
  const [r, g, b] = [parseInt(color.slice(1, 3), 16), parseInt(color.slice(3, 5), 16), parseInt(color.slice(5, 7), 16)]
  for (let k = 0; k < zb.ids.length; k++) if (zb.ids[k] && !fill.ids[k]) { fill.rgba[4 * k] = r; fill.rgba[4 * k + 1] = g; fill.rgba[4 * k + 2] = b; fill.rgba[4 * k + 3] = 255 }
}

/** Line art layers to px strokes: brain sections faint, outlines firm, the focus in the accent. */
function lineArtStrokes(A: LineArt, map: ViewMap): Stroke[] {
  return A.layers.map(L => {
    const focus = L.role === 'focus'
    const pen = L.role === 'shell' ? 0 : L.role === 'shellOutline' ? 2 : L.outline ? 2 : focus ? 1 : 0
    const color = L.role === 'shell' ? '#A1A1A6' : focus ? ACCENT : INK
    return { pts: L.lines.map(pl => { const o: number[] = []; for (let k = 0; k < pl.length; k += 2) o.push(map.X(pl[k]!), map.Y(pl[k + 1]!)); return o }), pen, color, layer: L.id }
  })
}

/** Atlas volume to two significant figures, from the voxel count (the smoothed surface runs low on thin parts). */
function atlasVolume(m: Mesh): string { return String(Number((m.atlasMm3 ?? m.mm3).toPrecision(2))) }

/**
 * An orientation mark: short arrows for front, up and the midline as this
 * camera shows them, so a turned view (or a medial one) is not misread.
 */
export function orientationMark(b: Built3D, cam: Camera, x: number, y: number): void {
  const o = [0, 0, 0], at = (dx: number, dy: number, dz: number) => { cam(dx, dy, dz, o); return [o[0]!, -o[1]!] as [number, number] }
  const axes: [string, [number, number]][] = [['Front', at(-1, 0, 0)], ['Up', at(0, -1, 0)], ['Midline', at(0, 0, 1)]]
  const names: Built3D['texts'] = []
  for (const [name, [dx, dy]] of axes) {
    const L = Math.hypot(dx, dy)
    if (L < 0.2) { names.push({ text: `${name}: toward you`, x: x - 20, y: y + 40 + 14 * axes.findIndex(a => a[0] === name), size: 10.5, color: SUB }); continue }
    const ux = dx / L, uy = dy / L, len = 26 * L
    const ex = x + ux * len, ey = y + uy * len
    b.strokes.push({ pts: [[x, y, ex, ey], [ex - 5 * ux + 3 * uy, ey - 5 * uy - 3 * ux, ex, ey, ex - 5 * ux - 3 * uy, ey - 5 * uy + 3 * ux]], pen: 1, color: INK, layer: 'orientation' })
    const align = ux < -0.3 ? 'right' : ux > 0.3 ? 'left' : 'center'
    const tx = Math.max(align === 'right' ? 50 : 4, Math.min(b.W - (align === 'left' ? 50 : 4), ex + ux * 12))
    names.push({ text: name, x: tx, y: ey + uy * 12, size: 10.5, color: SUB, align })
  }
  // Seen nearly level, two arrows point the same way: their names go one above the other, and all stay on the page.
  const span = (t: Built3D['texts'][number]) => { const w = t.text.length * t.size * 0.6, x0 = t.align === 'right' ? t.x - w : t.align === 'center' ? t.x - w / 2 : t.x; return [x0, x0 + w] as const }
  names.sort((p, q) => p.y - q.y)
  names.forEach((t, i) => { for (const u of names.slice(0, i)) { const [a0, a1] = span(t), [b0, b1] = span(u); if (a0 < b1 && b0 < a1) t.y = Math.max(t.y, u.y + 13) } })
  const over = Math.max(0, ...names.map(t => t.y)) - (b.H - 8)
  if (over > 0) for (const t of names) if (t.y > y + 26) t.y -= over
  b.texts.push(...names)
}

/** A numbered key in rows under a drawing (narrow frames). */
function bottomKey(b: Built3D, items: { n: number; text: string; filled: boolean }[], x: number, y: number, measure: (s: string) => number): void {
  // One size for all the names: the longest must fit the narrowest phones.
  const size = Math.min(12, 12 * (b.W - x - 34) / Math.max(1, ...items.map(it => measure(it.text))))
  items.forEach((it, i) => {
    b.keynotes.push({ n: it.n, x: x + 9, y: y + i * 21, ax: NaN, ay: NaN, filled: it.filled, name: '' })
    b.texts.push({ text: it.text, x: x + 26, y: y + i * 21, size })
  })
}

/** Section spacing the line art uses for the brain (a 33rd of its length), in µm. */
function shellGapOf(m: Meshes): number {
  const r = m.root
  if (!r?.nf) return 400
  let a = Infinity, b = -Infinity
  for (let i = 0; i < r.nv; i++) { const x = r.P[3 * i]!; if (x < a) a = x; if (x > b) b = x }
  return (b - a) / 33
}

/** A label anchor on a part's visible line art: the drawn point nearest its projected middle, or null if none of its lines show. */
function lineAnchor(A: LineArt, key: string, map: ViewMap, mid: [number, number]): [number, number] | null {
  let best: [number, number] | null = null, bd = Infinity
  for (const L of A.layers) {
    if (L.key !== key) continue
    for (const pl of L.lines) for (let k = 0; k < pl.length; k += 2) {
      const x = map.X(pl[k]!), y = map.Y(pl[k + 1]!), d = (x - mid[0]) ** 2 + (y - mid[1]) ** 2
      if (d < bd) { bd = d; best = [x, y] }
    }
  }
  return best
}

/** Visible outlines (and, if asked, hidden ones dashed) of parts against a depth buffer of `occluders`. */
function outlines(parts: Part[], occluders: Part[], map: ViewMap, W: number, H: number, o: { crease?: number; pen: number; color: (p: Part) => string; hidden?: { pen: number; dash: number[] }; dash?: number[]; layer: (p: Part) => string }): Stroke[] {
  const zb = zbuffer(occluders, map, W, H)
  const out: Stroke[] = []
  for (const p of parts) {
    const l = hlrLines(p, map, zb, { crease: o.crease })
    out.push({ pts: joinRuns(l.visible), pen: o.pen, color: o.color(p), dash: o.dash, layer: o.layer(p) })
    if (o.hidden) out.push({ pts: joinRuns(l.hidden), pen: o.hidden.pen, color: o.color(p), dash: o.hidden.dash, layer: `${o.layer(p)}-hidden` })
  }
  return out
}

function cached<T>(store: Map<string, T>, key: string, make: () => T): T {
  let v = store.get(key)
  if (!v) { v = make(); store.set(key, v); if (store.size > 12) store.delete(store.keys().next().value!) }
  return v
}
const lineArtCache = new Map<string, LineArt>()
/** A cache key part that changes when any mesh changes, not only its name. */
const meshKey = (m: Meshes) => Object.values(m).map(x => `${x.key}:${x.nv}:${x.nf}:${x.P[0] ?? 0}`).join()
const explodeCache = new Map<string, Record<string, [number, number, number]>>()

/** V-07: the basal ganglia and thalamus inside a see-through brain. */
export function buildSeeThrough(m: Meshes, W: number, H: number, o: Options3D): Built3D {
  const shell = part(m, 'root', 'shell')
  const inner = present(INNER.map(k => part(m, k)))
  // Wide frames: labels in two columns, each on its anchor's side, so leaders do not cross.
  const two = W > 980
  const colW = W > 640 ? Math.round(Math.min(two ? 200 : 230, W * (two ? 0.17 : 0.26))) : 0
  const keyBelow = colW ? 0 : 6 * 21 + 62
  const rect = two ? { x: 12 + colW, y: 12, w: W - 24 - 2 * colW, h: H - 52 } : { x: 12, y: 12, w: W - 24 - colW, h: H - 52 - keyBelow }
  const cam = camera(o.yaw, o.pitch)
  const bb = project(present([shell, ...inner]), cam)
  const map = viewMap(bb, rect, 8, o.scale)
  const b: Built3D = { W, H, fill: null, strokes: [], labels: [], keynotes: [], texts: [], marks: [], scales: [{ x: 16, y: rect.y + rect.h + 14, pxPerUm: map.s }], facts: [] }
  let anchors: ([number, number] | null)[] = []
  if (o.style === 'lines' && !o.draft) {
    const A = cached(lineArtCache, `see|${o.yaw}|${o.pitch}|${meshKey(m)}`, () => computeLineArt(shell?.mesh ?? null, inner.map(p => p.mesh), FOCUS, cam))
    b.strokes.push(...lineArtStrokes(A, map))
    b.facts.push(`${A.paths.toLocaleString('en-US')} vector paths`, `${A.tests.toLocaleString('en-US')} visibility tests in ${A.ms} ms`)
    anchors = inner.map(p => lineAnchor(A, p.mesh.key, map, [map.X(p.cs![0]), map.Y(p.cs![1])]))
  } else {
    b.fill = softShade(inner, map, W, H, inner.map(p => PASTEL[p.mesh.key] ?? '#E5E5EA'), { flat: o.draft, ss: o.draft ? 1 : 2 })
    if (shell) addWash(b.fill, [shell], map, W, H, SHELL_WASH)
    anchors = visibleAnchors(b.fill, inner.length)
    if (!o.draft) b.strokes.push(...outlines(inner, inner, map, W, H, { crease: (75 * Math.PI) / 180, pen: 2, color: () => INK, layer: p => `${p.mesh.key}-outline` }))
    if (shell && !o.draft) b.strokes.push(...outlines([shell], [shell], map, W, H, { pen: 2, color: () => INK, dash: [9, 3, 2, 3], layer: () => 'brain-outline' }))
  }
  // No room for label columns: number the parts and list them under the drawing.
  if (!colW && !o.draft) {
    const shown = inner.map((p, i) => ({ p, a: anchors[i] })).filter(x => x.a && p0(x.p.mesh.key))
    // A number that would land on another moves to the first free place around its part.
    const taken: [number, number][] = []
    const spot = (ax: number, ay: number): [number, number] => {
      const p = ([[16, -14], [16, 14], [-16, 14], [-16, -14], [0, 26], [0, -26], [30, 0], [-30, 0]] as const).map(([dx, dy]): [number, number] => [ax + dx, ay + dy])
      const at = p.find(q => !taken.some(t => Math.hypot(t[0] - q[0], t[1] - q[1]) < 19)) ?? p[0]!
      taken.push(at)
      return at
    }
    const spots = shown.map(x => spot(x.a![0], x.a![1]))
    shown.forEach((x, i) => b.keynotes.push({ n: i + 1, x: spots[i]![0], y: spots[i]![1], ax: x.a![0], ay: x.a![1], filled: x.p.role === 'focus', name: SHORT[x.p.mesh.key]! }))
    bottomKey(b, shown.map((x, i) => ({ n: i + 1, text: SHORT[x.p.mesh.key]!, filled: x.p.role === 'focus' })), 16, rect.y + rect.h + 48, o.measure)
  }
  // Labels in a column at the right, one per structure that shows.
  if (colW && !o.draft) {
    const items = inner.map((p, i) => ({ p, a: anchors[i] })).filter(x => x.a && p0(x.p.mesh.key)).map(x => ({ text: SHORT[x.p.mesh.key]!, ax: x.a![0], ay: x.a![1], focus: x.p.role === 'focus' }))
    const mid = rect.x + rect.w / 2
    const sides: (['left' | 'right', typeof items])[] = two ? [['left', items.filter(i => i.ax < mid)], ['right', items.filter(i => i.ax >= mid)]] : [['right', items]]
    for (const [side, list] of sides) {
      const colX = side === 'right' ? W - colW + 14 : colW - 2
      const placed = columnLabels(list, colX, side, rect.y + 10, rect.y + rect.h - 10, colW - 28, o.measure, 14)
      for (const pl of placed) b.labels.push({ ...pl, color: INK, weight: list.find(i => i.text === pl.text)?.focus ? 600 : 400 })
    }
    b.alt = items.map(i => i.text)
  }
  const caption = o.style === 'lines' && !o.draft ? `Brain drawn with section lines every ${(shellGapOf(m) / 1000).toFixed(1)} mm; lines that something hides are left out.` : 'Brain drawn see-through, as a dash-dot outline.'
  // Beside the scale bar when there is room; under the key on narrow frames.
  // Beside the scale bar when there is room; under the key on narrow frames.
  if (colW) b.texts.push({ text: `${caption} Scale holds for lengths parallel to the page.`, x: 140, y: rect.y + rect.h + 14, size: 11.5, color: SUB })
  else b.texts.push({ text: caption.split(';')[0]!, x: 16, y: H - 10, size: 11.5, color: SUB })
  if (!o.draft) orientationMark(b, cam, rect.x + 70, rect.y + 44)
  return b
}

/** V-05: the basal ganglia taken apart along one direction, with keynotes and a key. */
export function buildExploded(m: Meshes, W: number, H: number, o: Options3D): Built3D {
  const keys = [['CP', 'ACB'], ['GPe'], ['GPi'], ['STN'], ['SNr'], ['SNc']]
  const groups = keys.map(g => present(g.map(k => part(m, k)))).filter(g => g.length)
  const all = groups.flat()
  const cam = camera(o.yaw, o.pitch)
  const dir = (() => { const v = [0, 1, -1.15]; const l = Math.hypot(...v); return v.map(x => x / l) as [number, number, number] })()
  const full = cached(explodeCache, `${o.yaw}|${o.pitch}|${all.map(p => p.mesh.key + p.mesh.nf).join()}`, () => explodeLayout(groups, cam, dir, 260))
  const e = ease(o.explode ?? 1)
  for (const p of all) { const f = full[p.mesh.key]!; p.off = [f[0] * e, f[1] * e, f[2] * e] }
  const home: Part[] = all.map(p => ({ mesh: p.mesh, role: 'part' }))
  const keyW = W > 700 ? 250 : 0
  // Narrow frames: the key goes under the drawing instead of beside it.
  const keyH = keyW ? 0 : 7 * 21 + 50
  const rect = { x: 12, y: 12, w: W - 24 - keyW, h: H - 54 - keyH }
  // Fit the fully taken-apart layout, so the frame does not jump while parts move.
  const fullParts = all.map(p => ({ mesh: p.mesh, role: p.role, off: full[p.mesh.key] }))
  const bbF = project(fullParts, cam), bbH = project(home, cam)
  project(all, cam)
  const bb: BBox = [Math.min(bbF[0], bbH[0]), Math.min(bbF[1], bbH[1]), Math.max(bbF[2], bbH[2]), Math.max(bbF[3], bbH[3])]
  const map = viewMap(bb, rect, 18, o.scale)
  const b: Built3D = { W, H, fill: null, strokes: [], labels: [], keynotes: [], texts: [], marks: [], scales: [{ x: 16, y: rect.y + rect.h + 12, pxPerUm: map.s }], facts: [] }
  const moved = e > 0.02
  if (moved && !o.draft) {
    // Where each part sits, as phantom outlines, and alignment lines to it.
    b.strokes.push(...outlines(home.slice(groups[0]!.length), home, map, W, H, { pen: 1, color: () => '#8E8E93', dash: [6, 2.5, 1.5, 2.5], layer: p => `${p.mesh.key}-home` }))
    b.strokes.push({ pts: all.map((p, i) => [map.X(home[i]!.cs![0]), map.Y(home[i]!.cs![1]), map.X(p.cs![0]), map.Y(p.cs![1])]).filter(l => Math.hypot(l[2]! - l[0]!, l[3]! - l[1]!) > 4), pen: 1, color: INK, dash: [4, 3], layer: 'alignment-lines' })
  }
  let anchors: ([number, number] | null)[] = all.map(p => [map.X(p.cs![0]), map.Y(p.cs![1])])
  if (o.style === 'lines' && !o.draft) {
    // Line art needs each part at its offset: shift meshes by their offsets.
    const shifted = all.map(p => shiftMesh(p.mesh, p.off!))
    const B = cached(lineArtCache, `explode|${o.yaw}|${o.pitch}|${e.toFixed(3)}|${meshKey(m)}`, () => computeLineArt(null, shifted, FOCUS, cam))
    b.strokes.push(...lineArtStrokes(B, map))
    b.facts.push(`${B.paths.toLocaleString('en-US')} vector paths`)
  } else {
    b.fill = softShade(all, map, W, H, all.map(p => PASTEL[p.mesh.key] ?? '#E5E5EA'), { flat: o.draft, ss: o.draft ? 1 : 2 })
    if (!o.draft) {
      b.strokes.push(...outlines(all, all, map, W, H, { crease: (72 * Math.PI) / 180, pen: 3, color: () => INK, layer: p => `${p.mesh.key}-outline` }))
      anchors = visibleAnchors(b.fill, all.length).map((a, i) => a ?? anchors[i]!)
    }
  }
  const numbered = ['CP', 'ACB', 'GPe', 'GPi', 'STN', 'SNr', 'SNc']
  // Beside the scale bar where it fits, else under the key.
  const scaleNote = 'Scale holds for lengths parallel to the page.', beside = 140 + o.measure(scaleNote) <= W - 8
  b.texts.push({ text: scaleNote, x: beside ? 140 : 16, y: rect.y + rect.h + (beside ? 12 : 48 + 7 * 21), size: 11, color: SUB })
  if (!o.draft && (o.explode ?? 1) >= 0.98) {
    // Keynotes beside each part, on whichever side is free.
    const boxes = all.map(p => { let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity; const V = p.V!; for (let i = 0; i < p.mesh.nv; i++) { const x = map.X(V[3 * i]!), y = map.Y(-V[3 * i + 1]!); if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y } return [x0, y0, x1, y1] as BBox })
    const used: [number, number][] = []
    all.forEach((p, i) => {
      const bx = boxes[i]!, a = anchors[i]!, n = numbered.indexOf(p.mesh.key) + 1
      const free = (x: number, y: number) => x > 14 && x < W - keyW - 14 && y > 12 && y < H - 40 && !boxes.some(q => x > q[0] - 10 && x < q[2] + 10 && y > q[1] - 10 && y < q[3] + 10) && !used.some(u => Math.hypot(u[0] - x, u[1] - y) < 24)
      let x = bx[2] + 22, y = a[1]
      if (!free(x, y)) { x = bx[0] - 22; if (!free(x, y)) { x = bx[2] + 22; y = bx[1] - 12; if (!free(x, y)) { x = (bx[0] + bx[2]) / 2; y = bx[3] + 16 } } }
      used.push([x, y])
      b.keynotes.push({ n, x, y, ax: a[0], ay: a[1], filled: p.role === 'focus', name: NAMES[p.mesh.key]! })
    })
  }
  b.alt = numbered.filter(k => m[k]?.nf).map((k, i) => `${i + 1}: ${NAMES[k]}, atlas volume ${atlasVolume(m[k]!)} cubic millimetres per hemisphere`)
  if (!keyW) bottomKey(b, numbered.filter(k => m[k]?.nf).map(k => ({ n: numbered.indexOf(k) + 1, text: `${NAMES[k]!}, ${atlasVolume(m[k]!)} mm³`, filled: FOCUS.includes(k) })), 16, rect.y + rect.h + 48, o.measure)
  if (keyW) {
    const lx = W - keyW + 6
    let ly = 26
    b.texts.push({ text: 'Key', x: lx, y: ly, size: 13, weight: 700 })
    b.texts.push({ text: 'Atlas volumes, per hemisphere', x: lx + 34, y: ly, size: 11, color: SUB }); ly += 24
    for (const [i, k] of numbered.entries()) {
      if (!m[k]?.nf) continue
      b.keynotes.push({ n: i + 1, x: lx + 9, y: ly, ax: NaN, ay: NaN, filled: FOCUS.includes(k), name: '' })
      // The live readout: each part's atlas volume, counted from the atlas voxels.
      const lines = wrapLabel(NAMES[k]!, keyW - 34, o.measure)
      lines.forEach((t, q) => b.texts.push({ text: t, x: lx + 26, y: ly - 6 + q * 14, size: 12 }))
      b.texts.push({ text: `${atlasVolume(m[k]!)} mm³`, x: lx + 26, y: ly + 8 + (lines.length - 1) * 14, size: 11, color: SUB }); ly += 31 + (lines.length - 1) * 14
    }
    ly += 8
    b.strokes.push({ pts: [[lx, ly, lx + 18, ly]], pen: 1, color: INK, dash: [4, 3], layer: 'key' })
    b.texts.push({ text: 'Shift line (not a connection)', x: lx + 26, y: ly, size: 12 }); ly += 20
    b.strokes.push({ pts: [[lx, ly, lx + 18, ly]], pen: 1, color: '#8E8E93', dash: [6, 2.5, 1.5, 2.5], layer: 'key' })
    b.texts.push({ text: 'Where the part sits', x: lx + 26, y: ly, size: 12 }); ly += 26
    b.texts.push({ text: 'Mouse, left hemisphere.', x: lx, y: ly, size: 12, color: SUB }); ly += 16
    b.texts.push({ text: 'Parts are moved, never resized.', x: lx, y: ly, size: 12, color: SUB })
    orientationMark(b, cam, lx + 30, ly + 60)
  }
  return b
}

/** A copy of a mesh moved by an offset (for line art of taken-apart parts). */
function shiftMesh(m: Mesh, off: [number, number, number]): Mesh {
  if (!off[0] && !off[1] && !off[2]) return m
  const P = new Float32Array(m.P.length)
  for (let i = 0; i < m.nv; i++) { P[3 * i] = m.P[3 * i]! + off[0]; P[3 * i + 1] = m.P[3 * i + 1]! + off[1]; P[3 * i + 2] = m.P[3 * i + 2]! + off[2] }
  return { ...m, P, c: [m.c[0] + off[0], m.c[1] + off[1], m.c[2] + off[2]] }
}

/**
 * V-06: plan and elevations at one scale, in third-angle projection: the
 * side elevation from the left is the principal view, the plan (from above)
 * sits over it, and the end elevation (from the nose) sits at its left. The
 * striatum hidden inside the brain is dashed.
 */
export function buildOrtho(m: Meshes, W: number, H: number, o: Options3D): Built3D {
  const views: Record<'plan' | 'side' | 'end', Camera> = { plan: camera(-90, 90), side: camera(-90, 0), end: camera(0, 0) }
  const mk = () => present([part(m, 'root', 'shell'), part(m, 'CP', 'focus'), part(m, 'ACB', 'focus')])
  const sets = { plan: mk(), side: mk(), end: mk() }
  const bbs = { plan: project(sets.plan, views.plan), side: project(sets.side, views.side), end: project(sets.end, views.end) }
  const wS = bbs.side[2] - bbs.side[0], hS = bbs.side[3] - bbs.side[1], wE = bbs.end[2] - bbs.end[0], hP = bbs.plan[3] - bbs.plan[1]
  const gap = 40, padL = 24, padT = 28, labelH = 46, keyW = W > 900 ? 230 : 0
  const fitS = (below: number) => Math.min((W - padL * 2 - gap - keyW) / (wE + wS), (H - padT - labelH * 2 - gap - below) / (hP + hS))
  let s = o.scale ?? fitS(0)
  // With no key column, the key goes over the end elevation, or right of the drawing, wherever it fits; else it takes a band underneath.
  const KEY_W = 172, keyOver = () => wE * s + gap >= KEY_W, keyRight = () => W - (padL + wE * s + gap + wS * s) >= KEY_W + 30
  const under = !keyW && !keyOver() && !keyRight()
  if (under && !o.scale) s = Math.max(fitS(KEY_H), 0.4 * fitS(0))
  const xE = padL, xS = padL + wE * s + gap, yP = padT, yS = padT + hP * s + gap + labelH
  const maps: Record<'plan' | 'side' | 'end', ViewMap> = {
    plan: { s, X: x => xS + (x - bbs.plan[0]) * s, Y: y => yP + (y - bbs.plan[1]) * s },
    side: { s, X: x => xS + (x - bbs.side[0]) * s, Y: y => yS + (y - bbs.side[1]) * s },
    end: { s, X: x => xE + (x - bbs.end[0]) * s, Y: y => yS + (y - bbs.end[1]) * s },
  }
  const b: Built3D = { W, H, fill: null, strokes: [], labels: [], keynotes: [], texts: [], marks: [], scales: [], facts: [] }
  // Projection lines between the views, as on a drawing board.
  const sx0 = maps.side.X(bbs.side[0]), sx1 = maps.side.X(bbs.side[2]), sy0 = maps.side.Y(bbs.side[1]), sy1 = maps.side.Y(bbs.side[3])
  const ex1 = maps.end.X(bbs.end[2]), pyB = maps.plan.Y(bbs.plan[3])
  b.strokes.push({ pts: [[sx0, sy0 - 4, sx0, pyB + 4], [sx1, sy0 - 4, sx1, pyB + 4], [ex1 + 4, sy0, sx0 - 4, sy0], [ex1 + 4, sy1, sx0 - 4, sy1]], pen: 0, color: '#B8B8BD', layer: 'projection-lines' })
  // One fill image for all three views: the brain wash with the striatum tinted.
  const fill: Shade = { rgba: new Uint8ClampedArray(W * H * 4), ids: new Uint8Array(W * H), w: W, h: H, ss: 1 }
  for (const k of ['plan', 'side', 'end'] as const) {
    const [shell, ...st] = sets[k]
    const zbS = zbuffer(shell ? [shell] : [], maps[k], W, H), zbF = zbuffer(st, maps[k], W, H)
    for (let i = 0; i < W * H; i++) {
      if (zbF.ids[i]) { fill.rgba[4 * i] = 0xEF; fill.rgba[4 * i + 1] = 0xC6; fill.rgba[4 * i + 2] = 0xC3; fill.rgba[4 * i + 3] = 255; fill.ids[i] = 2 }
      else if (zbS.ids[i]) { fill.rgba[4 * i] = 0xF3; fill.rgba[4 * i + 1] = 0xF3; fill.rgba[4 * i + 2] = 0xF5; fill.rgba[4 * i + 3] = 255; fill.ids[i] = 1 }
    }
    b.strokes.push(...outlines(st, sets[k], maps[k], W, H, { pen: 2, color: () => ACCENT, hidden: { pen: 1, dash: [4, 2.5] }, layer: p => `${k}-${p.mesh.key}` }))
    if (shell) b.strokes.push(...outlines([shell], [shell], maps[k], W, H, { pen: 3, color: () => INK, layer: () => `${k}-brain-outline` }))
  }
  b.fill = fill
  b.texts.push({ text: 'Plan, from above', x: xS, y: yP - 14, size: 12.5, weight: 600 })
  b.texts.push({ text: 'Side elevation, from the left', x: xS, y: yS + hS * s + 18, size: 12.5, weight: 600 })
  b.texts.push({ text: 'End elevation', x: xE, y: yS + hS * s + 18, size: 12.5, weight: 600 })
  b.texts.push({ text: 'from the nose', x: xE, y: yS + hS * s + 33, size: 12, color: SUB })
  // Key: beside the drawing when there is room, else under the end elevation.
  const right = !keyW && !under && !keyOver()
  const legX = keyW ? W - keyW + 10 : right ? xS + wS * s + 24 : xE, legY = keyW ? padT + 20 : under ? yS + hS * s + 60 : yP + 10
  b.strokes.push({ pts: [[legX, legY, legX + 22, legY]], pen: 1, color: ACCENT, dash: [4, 2.5], layer: 'key' })
  b.texts.push({ text: 'Striatum, hidden inside', x: legX + 30, y: legY, size: 12 })
  b.strokes.push({ pts: [[legX, legY + 20, legX + 22, legY + 20]], pen: 2, color: ACCENT, layer: 'key' })
  b.texts.push({ text: 'Striatum, visible', x: legX + 30, y: legY + 20, size: 12 })
  b.strokes.push({ pts: [[legX, legY + 40, legX + 22, legY + 40]], pen: 3, color: INK, layer: 'key' })
  b.texts.push({ text: 'Outline of the brain', x: legX + 30, y: legY + 40, size: 12 })
  b.texts.push({ text: 'Mouse, left hemisphere.', x: legX, y: legY + 66, size: 12, color: SUB })
  b.texts.push({ text: 'Third-angle projection.', x: legX, y: legY + 82, size: 12, color: SUB })
  b.texts.push({ text: 'Striatum: caudoputamen', x: legX, y: legY + 98, size: 12, color: SUB })
  b.texts.push({ text: 'and accumbens.', x: legX, y: legY + 114, size: 12, color: SUB })
  b.scales.push({ x: legX, y: legY + 142, pxPerUm: s })
  return b
}

/** Height of V-06's key where it goes under the drawing: its rows and the scale bar. */
const KEY_H = 185

/** V-03: side elevation of the brain with the current section marked, drawn in `area` of the frame. With `plain` (the scale ladder) it has no note, and the brain takes the note's room. */
export function buildKeyPlan(m: Meshes, W: number, H: number, o: Options3D, area: { x: number; y: number; w: number; h: number }, plain = false): Built3D {
  const cam = camera(-90, 0)
  const shell = part(m, 'root', 'shell'), striatum = present([part(m, 'CP', 'focus'), part(m, 'ACB', 'focus')])
  const parts = present([shell, ...striatum])
  const bb = project(parts, cam)
  // The note is wrapped first; the scale bar sits above it, and the brain above both.
  const note = plain ? [] : wrapLabel(`Red dashes: the striatum (caudoputamen and nucleus accumbens) inside the brain.${o.sectionAp != null ? ' The arrows show the direction of view of section A.' : ''}`, area.w, s => o.measure(s) * 0.9)
  const noteTop = area.y + area.h - 8 - (note.length - 1) * 13
  // Room above and below for the section marks.
  const rect = { x: area.x, y: area.y + 40, w: area.w, h: plain ? area.h - 110 : noteTop - area.y - 116 }
  const map = viewMap(bb, rect, 6, o.scale)
  const b: Built3D = { W, H, fill: null, strokes: [], labels: [], keynotes: [], texts: [], marks: [], scales: [{ x: area.x + 6, y: noteTop - 30, pxPerUm: map.s }], facts: [] }
  b.fill = softShade(shell ? [shell] : [], map, W, H, [PASTEL.root!], { ss: o.draft ? 1 : 2 })
  if (!o.draft) {
    if (shell) b.strokes.push(...outlines([shell], [shell], map, W, H, { crease: (70 * Math.PI) / 180, pen: 3, color: () => INK, layer: () => 'brain-outline' }))
    // The striatum inside, seen through the brain.
    b.strokes.push(...outlines(striatum, striatum, map, W, H, { pen: 1, color: () => ACCENT, dash: [3, 2], layer: p => `${p.mesh.key}-see-through` }))
  }
  // Screen x of an AP position: this camera looks from the left, nose to the left.
  const o3 = [0, 0, 0]
  const toX = (ap: number) => { cam(ap, 4000, 5700, o3); return map.X(o3[0]!) }
  const x0 = toX(0), x1 = toX(1000)
  const fromX = (x: number) => ((x - x0) / (x1 - x0)) * 1000
  const yTop = map.Y(bb[1]) - 20, yBot = map.Y(bb[3]) + 20
  b.ap = { toX, fromX, y0: yTop, y1: yBot }
  if (o.sectionAp != null) {
    const x = toX(o.sectionAp)
    b.strokes.push({ pts: [[x, yTop, x, yBot]], pen: 3, color: ACCENT, dash: [12, 3, 2, 3], layer: 'section-line' })
    // Section marks: letter above, the drawing that shows it below, and a solid arrow for the direction of view.
    // V-01 draws the section as seen from behind, so the view looks toward the nose: the arrow points there.
    for (const yy of [yTop - 13, yBot + 13]) b.marks.push({ x, y: yy, letter: 'A', sheet: o.sectionId ?? 'V-01', toward: 'left' })
  }
  b.texts.push({ text: 'Nose', x: map.X(bb[0]), y: yBot + 6, size: 11.5, color: SUB })
  note.forEach((t, q) => b.texts.push({ text: t, x: area.x, y: noteTop + q * 13, size: 11, color: SUB }))
  return b
}
