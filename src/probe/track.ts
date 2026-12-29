// X-01, find the striatum by ear: the straight path of a needle through one
// mouse section. Which cells it passes, where the tissue starts and ends, and
// where the path runs through the striatum. Pure, with no sound or drawing.
import { GROUP_INDEX } from '../data/groups'
import type { SectionData } from '../data/types'

/** A cell counts as passed when its centre lies within this distance of the path, mm. */
export const REACH_MM = 0.02
/** The striatum along the path is judged from a wider strip, so a few stray cells never move its edge. */
const STRIP_MM = 0.06, BIN_MM = 0.1

/** The four sounds: the two canonical spiny types, any other neuron, and everything else. */
export type Voice = 'd1' | 'd2' | 'neuron' | 'other'
export const voiceOf = (group: number): Voice =>
  group === GROUP_INDEX.d1 ? 'd1' : group === GROUP_INDEX.d2 ? 'd2' : group === GROUP_INDEX.neu || group === GROUP_INDEX.dopa ? 'neuron' : 'other'

export interface Passed { depth: number; voice: Voice; dx: number; tubercle: boolean }
export interface Span { from: number; to: number }
export interface Path {
  x: number
  /** Where the tissue starts and ends on this line, mm in the section's own frame (y down). */
  top: number
  bottom: number
  /** Cells the needle passes, from the surface down. */
  cells: Passed[]
  /** Stretches of the path inside the caudoputamen and nucleus accumbens, as depths in mm. */
  spans: Span[]
}

/** The top and bottom of the tissue on a vertical line, from the section's outline; null beside the tissue. */
export function tissueAt(d: SectionData, x: number): [number, number] | null {
  let top = Infinity, bottom = -Infinity
  for (const L of d.lines) {
    if (L.cls !== 'outline') continue
    const p = L.pts, n = p.length / 2
    for (let i = 0; i < (L.closed ? n : n - 1); i++) {
      const j = (i + 1) % n, xa = p[2 * i]!, xb = p[2 * j]!
      if ((xa <= x) === (xb <= x)) continue
      const y = p[2 * i + 1]! + ((x - xa) / (xb - xa)) * (p[2 * j + 1]! - p[2 * i + 1]!)
      if (y < top) top = y
      if (y > bottom) bottom = y
    }
  }
  return bottom > top ? [top, bottom] : null
}

export function pathAt(d: SectionData, x: number): Path | null {
  const t = tissueAt(d, x)
  if (!t) return null
  const [top, bottom] = t, cells: Passed[] = []
  const bins = Math.max(1, Math.ceil((bottom - top) / BIN_MM)), all = new Float64Array(bins), str = new Float64Array(bins)
  for (let i = 0; i < d.n; i++) {
    const dx = d.x[i]! - x, y = d.y[i]!
    if (!(Math.abs(dx) <= STRIP_MM) || !(y >= top && y <= bottom)) continue
    const depth = y - top, k = Math.min(bins - 1, Math.floor(depth / BIN_MM))
    all[k]!++
    if (d.striatal?.[i]) str[k]!++
    if (Math.abs(dx) <= REACH_MM) cells.push({ depth, voice: voiceOf(d.group[i]!), dx, tubercle: !!d.tubercle?.[i] })
  }
  cells.sort((a, b) => a.depth - b.depth)
  // A bin is striatum when most of its cells are; an empty bin follows the one above it.
  const spans: Span[] = []
  let inside = false
  for (let k = 0; k < bins; k++) {
    if (all[k]) inside = str[k]! * 2 > all[k]!
    if (!inside) continue
    const last = spans[spans.length - 1], from = k * BIN_MM, to = Math.min(bottom - top, (k + 1) * BIN_MM)
    if (last && from - last.to < 1.5 * BIN_MM) last.to = to
    else spans.push({ from, to })
  }
  return { x, top, bottom, cells, spans: spans.filter(s => s.to - s.from > 1.5 * BIN_MM) }
}

/**
 * Where to start: the way in, 0 to 1 across the section, whose path runs
 * longest through the striatum; null when no path on this section meets it.
 */
export function bestEntry(d: SectionData): number | null {
  let best: number | null = null, most = 0
  for (let k = 1; k < 40; k++) {
    const p = pathAt(d, d.bbox[0] + (k / 40) * (d.bbox[2] - d.bbox[0]))
    const len = p?.spans.reduce((a, s) => a + s.to - s.from, 0) ?? 0
    if (len > most + 1e-6) { most = len; best = k / 40 }
  }
  return best
}

/** How many of each kind the needle has passed by `depth`, in words. */
export function passedText(p: Path, depth: number): string {
  const n = (v: Voice) => p.cells.filter(c => c.voice === v && c.depth <= depth).length
  return `Cells passed: ${n('d1')} D1 and ${n('d2')} D2 spiny neurons, ${n('neuron')} other neurons, ${n('other')} other cells.`
}

const mm = (v: number) => `${v.toFixed(1)} mm`
export type Outcome = 'in' | 'early' | 'deep' | 'miss'
/** What a stop at `depth` found, in words. The edges come from cells in steps of 0.1 mm, so they are "about". */
export function judge(p: Path, depth: number): { outcome: Outcome; text: string } {
  const hit = p.spans.find(s => depth >= s.from && depth <= s.to)
  if (hit) return { outcome: 'in', text: `You found it. You stopped at ${mm(depth)}, inside the striatum, which this path enters at about ${mm(hit.from)}.` }
  // The tubercle under the accumbens has the same two cell types, so it sounds like striatum. Only the atlas region of the cells at the tip decides.
  const near = p.cells.filter(c => Math.abs(c.depth - depth) <= 0.1)
  if (near.length >= 2 && near.filter(c => c.tubercle).length * 2 > near.length) return { outcome: 'deep', text: `Close. You stopped at ${mm(depth)}, in the olfactory tubercle. It has the same two cell types, and many anatomists count it as part of the ventral striatum.` }
  const first = p.spans[0]
  if (!first) return { outcome: 'miss', text: 'This path never meets the striatum. Enter at another place, or pick another section.' }
  const next = p.spans.find(s => s.from > depth)
  if (next && depth < first.from) return { outcome: 'early', text: `Not there yet. You stopped at ${mm(depth)}; this path enters the striatum at about ${mm(first.from)}.` }
  const out = p.spans.filter(s => s.to < depth).pop() ?? first
  return { outcome: 'deep', text: `You went past it. You stopped at ${mm(depth)}; this path leaves the striatum at about ${mm(out.to)}.` }
}
