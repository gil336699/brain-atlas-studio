// X-02, draw it before you see it: the line someone drew from memory, the
// atlas's own line around the striatum, and how the two compare. Everything is
// in the section's own millimetres (y down). Pure, with no screen in it.
import type { SectionData } from '../data/types'
import { fillGaps, modeFilter, polygonMask, splat } from '../geom/grid'
import { traceLabels } from '../geom/trace'

/** A line as flat [x, y, x, y, ...] points. */
export type Line = number[]
const CELL = 0.025
/** Less striatum than this is a stray patch, not something to draw, mm². */
const MIN_AREA = 0.1

export interface Region {
  /** The atlas's line: closed loops, the largest first. */
  loops: Line[]
  area: number
  /** Its middle (the mean of its area). */
  cx: number
  cy: number
}

/** Signed area of a closed line, mm². */
export function loopArea(p: Line): number {
  let a = 0
  for (let i = 0; i < p.length; i += 2) { const j = (i + 2) % p.length; a += p[i]! * p[j + 1]! - p[j]! * p[i + 1]! }
  return a / 2
}

/** The area and middle of everything inside the loops, counted on a fine grid, so a line that crosses itself counts too. */
export function measure(loops: Line[]): { area: number; cx: number; cy: number } {
  const all = loops.filter(l => l.length >= 6), inside = all.map(l => polygonMask(l, CELL / 2))
  let n = 0, sx = 0, sy = 0, x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity
  for (const l of all) for (let k = 0; k < l.length; k += 2) { x0 = Math.min(x0, l[k]!); x1 = Math.max(x1, l[k]!); y0 = Math.min(y0, l[k + 1]!); y1 = Math.max(y1, l[k + 1]!) }
  for (let y = y0 + CELL / 2; y < y1; y += CELL) for (let x = x0 + CELL / 2; x < x1; x += CELL) {
    let k = 0
    for (const f of inside) if (f(x, y)) k++
    if (k % 2) { n++; sx += x; sy += y }
  }
  return { area: n * CELL * CELL, cx: n ? sx / n : 0, cy: n ? sy / n : 0 }
}

/**
 * The atlas's line around the striatum (caudoputamen and nucleus accumbens),
 * traced from the cells' atlas regions as the section drawings trace theirs.
 * Null when the section has none.
 */
export function striatumRegion(d: SectionData): Region | null {
  if (!d.striatal) return null
  const ids = new Uint8Array(d.n)
  for (let i = 0; i < d.n; i++) ids[i] = d.striatal[i] ? 1 : 2
  const L = splat(d.x, d.y, ids, d.bbox, CELL)
  fillGaps(L, 3, 3)
  modeFilter(L)
  const loops = traceLabels(L.grid, L.w, L.h, (a, b) => (a === 1 || b === 1 ? 'striatum' : null), L.cell, L.x0, L.y0, { minLen: 6, eps: 0.9 })
    .filter(t => t.closed && Math.abs(loopArea(t.pts)) >= 0.02).map(t => t.pts)
    .sort((a, b) => Math.abs(loopArea(b)) - Math.abs(loopArea(a)))
  if (!loops.length) return null
  const m = measure(loops)
  return m.area >= MIN_AREA ? { loops, ...m } : null
}

/** Where two segments cross, as the share along the first; null when they don't. */
function crossing(ax: number, ay: number, bx: number, by: number, cx: number, cy: number, dx: number, dy: number): number | null {
  const q = (bx - ax) * (dy - cy) - (by - ay) * (dx - cx)
  if (Math.abs(q) < 1e-12) return null
  const t = ((cx - ax) * (dy - cy) - (cy - ay) * (dx - cx)) / q, u = ((cx - ax) * (by - ay) - (cy - ay) * (bx - ax)) / q
  return t >= 0 && t <= 1 && u >= 0 && u <= 1 ? t : null
}

/** Hands overshoot: where the end of a line crosses its start, the two loose tails go. */
export function trimEnds(p: Line): Line {
  const n = p.length / 2, zone = Math.max(1, Math.floor(n * 0.2))
  for (let i = 0; i < Math.min(zone, n - 3); i++) for (let j = n - 2; j > Math.max(i + 1, n - 2 - zone); j--) {
    const t = crossing(p[2 * i]!, p[2 * i + 1]!, p[2 * i + 2]!, p[2 * i + 3]!, p[2 * j]!, p[2 * j + 1]!, p[2 * j + 2]!, p[2 * j + 3]!)
    if (t === null) continue
    const x = p[2 * i]! + t * (p[2 * i + 2]! - p[2 * i]!), y = p[2 * i + 1]! + t * (p[2 * i + 3]! - p[2 * i + 1]!)
    return [x, y, ...p.slice(2 * i + 2, 2 * j + 2)]
  }
  return p
}

export const lineLength = (p: Line) => { let s = 0; for (let k = 2; k < p.length; k += 2) s += Math.hypot(p[k]! - p[k - 2]!, p[k + 1]! - p[k - 1]!); return s }
/** A line that holds some tissue, so it can be closed and answered. */
export const canClose = (p: Line) => p.length >= 6 && (Math.abs(loopArea(p)) > 0.02 || (p.length >= 8 && measure([p]).area > 0.02))

/** The same loop, starting beside where the person started and running the way they drew, so the atlas answers in step. */
export function inStep(loop: Line, yours: Line): Line {
  const n = loop.length / 2
  let k = 0, best = Infinity
  for (let i = 0; i < n; i++) { const r = Math.hypot(loop[2 * i]! - yours[0]!, loop[2 * i + 1]! - yours[1]!); if (r < best) { best = r; k = i } }
  const same = Math.sign(loopArea(loop)) === Math.sign(loopArea(yours)), out: Line = []
  for (let i = 0; i <= n; i++) { const q = (((same ? k + i : k - i) % n) + n) % n; out.push(loop[2 * q]!, loop[2 * q + 1]!) }
  return out
}

/** The first `share` of a line, by length. */
export function partOf(p: Line, share: number): Line {
  if (share >= 1) return p
  let left = lineLength(p) * Math.max(0, share)
  const out = [p[0]!, p[1]!]
  for (let k = 2; k < p.length; k += 2) {
    const dx = p[k]! - p[k - 2]!, dy = p[k + 1]! - p[k - 1]!, s = Math.hypot(dx, dy)
    if (s >= left) { if (s) out.push(p[k - 2]! + (dx * left) / s, p[k - 1]! + (dy * left) / s); break }
    out.push(p[k]!, p[k + 1]!)
    left -= s
  }
  return out
}

export interface Answer {
  /** Striatal cells in the section, those inside the line, and every cell inside the line. */
  striatal: number
  caught: number
  held: number
  area: number
  /** From the atlas's middle to the line's, mm: right and down. */
  dx: number
  dy: number
  /** The regions to number on the drawing, as indices into the section's tags: the striatum's parts, the tubercle, and what else the line takes in. */
  pins: number[]
  /** The heading, then sentences, all counted from the cells and the two lines. */
  head: string
  text: string[]
}

const pct = (v: number) => (v > 0 && v < 0.005 ? 'under 1 %' : v < 1 && v > 0.995 ? 'over 99 %' : `${Math.round(v * 100)} %`)
/** A region's name inside a sentence: "the corpus callosum", "field CA1", "the dorsal part of the anterior cingulate area". */
export function inWords(name: string): string {
  const t = name.charAt(0).toLowerCase() + name.slice(1), part = /^(.+), (.+ part)$/.exec(t), cut = part ? null : /^([^,]+), (.+)$/.exec(t)
  if (part) return `the ${part[2]} of the ${part[1]}`
  return `${/^field /.test(t) ? '' : 'the '}${cut ? `${cut[1]} (${cut[2]})` : t}`
}
const list = (v: string[]) => (v.length < 2 ? v.join('') : `${v.slice(0, -1).join(', ')} and ${v[v.length - 1]}`)
const isStr = (t: string) => /^(Caudoputamen|Nucleus accumbens)/.test(t), isTub = (t: string) => /^Olfactory tubercle/.test(t)

/** What the line holds, and where it lies beside the atlas's. */
export function compare(d: SectionData, r: Region, yours: Line): Answer {
  const hit = polygonMask(yours, CELL / 2), inside = new Uint8Array(d.n)
  let striatal = 0, caught = 0, held = 0
  for (let i = 0; i < d.n; i++) {
    const s = !!d.striatal?.[i], x = d.x[i]!, y = d.y[i]!
    if (s) striatal++
    if (!Number.isFinite(x) || !Number.isFinite(y) || !hit(x, y)) continue
    inside[i] = 1
    held++
    if (s) caught++
  }
  const m = measure([yours]), dx = m.cx - r.cx, dy = m.cy - r.cy
  const head = `Your line takes in ${pct(striatal ? caught / striatal : 0)} of the striatum’s cells.`
  const text: string[] = []
  text.push(held ? `Of the ${held.toLocaleString('en-US')} cells inside it, ${pct(caught / held)} belong to the striatum.` : 'No cells lie inside it.')
  // Left and right become toward the midline and away from it, where the section has a midline.
  const mid = d.midline === null ? null : Math.sign(d.midline - r.cx), way: string[] = []
  if (Math.abs(dx) >= 0.15) way.push(`${Math.abs(dx).toFixed(1)} mm too far ${mid === null ? (dx > 0 ? 'right' : 'left') : Math.sign(dx) === mid ? 'toward the midline' : 'from the midline'}`)
  if (Math.abs(dy) >= 0.15) way.push(`${Math.abs(dy).toFixed(1)} mm too ${dy > 0 ? 'low' : 'high'}`)
  text.push(way.length ? `Its middle is ${way.join(' and ')}.` : 'Its middle is about where the atlas’s is.')
  const size = m.area / r.area, mm2 = (v: number) => v.toFixed(r.area < 1 ? 2 : 1)
  text.push(size > 0.9 && size < 1.1 ? 'It is about as large as the atlas’s.' : `It is ${size < 0.1 ? 'under 0.1' : size.toFixed(1)} times as large as the atlas’s (${mm2(m.area)} against ${mm2(r.area)} mm²).`)
  // Labelled regions, by the share of each one's cells inside the line.
  const all = d.tags.map(() => 0), within = d.tags.map(() => 0)
  if (d.tagOf) for (let i = 0; i < d.n; i++) { const k = d.tagOf[i]!; if (k) { all[k - 1]!++; if (inside[i]) within[k - 1]!++ } }
  const share = d.tags.map((_, k) => (all[k] ? within[k]! / all[k]! : 0)), how = (v: number) => (v > 0.95 ? '' : v > 0.5 ? 'most of ' : 'part of ')
  const pins = d.tags.map((_, k) => k).filter(k => all[k] && (isStr(d.tags[k]!.text) || isTub(d.tags[k]!.text)))
  const left = caught ? pins.filter(k => isStr(d.tags[k]!.text) && share[k]! < 0.5) : []
  if (left.length) text.push(`It leaves out ${list(left.map(k => `${how(1 - share[k]!)}${inWords(d.tags[k]!.text)}`))}, ${left.length > 1 ? 'parts' : 'a part'} of the striatum.`)
  const extra = d.tags.map((_, k) => k).filter(k => !isStr(d.tags[k]!.text) && !isTub(d.tags[k]!.text) && share[k]! >= 0.25).sort((a, b) => share[b]! - share[a]!)
  if (extra.length) {
    const more = extra.length - 3
    text.push(`It also takes in ${list([...extra.slice(0, 3).map(k => `${how(share[k]!)}${inWords(d.tags[k]!.text)}`), ...(more > 0 ? [`${more} other ${more > 1 ? 'regions' : 'region'}`] : [])])}.`)
  }
  const tub = d.tags.findIndex(t => isTub(t.text))
  if (tub >= 0 && share[tub]! >= 0.1) text.push(`It also takes in ${how(share[tub]!)}the olfactory tubercle, which has D1 and D2 spiny neurons too. Many anatomists count it as part of the ventral striatum.`)
  if (r.loops.some((l, k) => k > 0 && polygonMask(r.loops[0]!, CELL / 2)(l[0]!, l[1]!))) text.push('The small red loop inside is not striatum, so the atlas leaves it out.')
  return { striatal, caught, held, area: m.area, dx, dy, pins: [...pins, ...extra.slice(0, 3)], head, text }
}
