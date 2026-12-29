// Phase 6, more species: V-15, matching cell types across species, drawn as a
// schedule (rows of types, a column per primate) from the basal ganglia
// cross-species taxonomy; V-21, four species' sections at one scale.
import { PRIMATES, type CrossSpecies } from '../data/crossSpecies'
import { GROUP_INDEX } from '../data/groups'
import type { AnySpecies, SectionData } from '../data/types'
import { emptyBuilt as empty, noteLines, wrap } from '../draw/chart'
import { ACCENT, CONTEXT, INK, SUB } from '../draw/tokens'
import type { Built3D } from '../views3d/build'

const DOT = '#6E6E73', RULE = '#D2D2D7'

/** The spiny projection neurons, drawn in the accent like everywhere else in the set. */
const isSpiny = (subclass: string) => /^STR (D1|D2|Eccentric) SPN$/.test(subclass)

/** Dot radius for a share, by area, so a type twice as common has twice the ink. */
export const dotRadius = (share: number, maxShare: number, rMax: number) => (share > 0 ? Math.max(0.9, rMax * Math.sqrt(share / maxShare)) : 0)

/** V-15: each cross-species group of the basal ganglia, with its share of the cells sampled in each primate. */
export function buildMatching(x: CrossSpecies, W: number, H: number): Built3D {
  const b = empty(W, H)
  const groups = x.groups
  const shares = groups.map(g => PRIMATES.map(p => (x.totals[p] ? g.counts[p] / x.totals[p] : 0)))
  const maxShare = Math.max(1e-9, ...shares.flat())
  const blocks = W >= 1000 ? 2 : 1
  const perBlock = Math.ceil(groups.length / blocks)
  // The key and its notes, wrapped first so the schedule leaves them room.
  const keyNotes = [
    'A dash means no cells of that group were sampled in that species, not that the species lacks the type. Each species was sampled from its own dissections of the basal ganglia, and nuclei were sorted to about 70 % neurons, so glia look rarer than in tissue: compare which types were sampled and their rough size, not exact shares.',
    'Mouse is not in these files; the taxonomy’s paper aligned its groups to the whole mouse brain taxonomy, where its D1 and D2 spiny neurons match the STR D1 Gaba and STR D2 Gaba subclasses (Johansen et al. 2026).',
  ].flatMap(t => wrap(t, Math.max(40, Math.floor((W - 24) / 6.2))))
  // A narrow key wraps its symbols to a second row.
  const keyH = 62 + keyNotes.length * 15 + (W < 470 ? 20 : 0)
  b.texts.push({ text: 'The same cell types in three primates', x: 12, y: 16, size: 13, weight: 700 })
  // The subtitle wraps on narrow frames; the schedule starts under it.
  const top = noteLines(b, `${groups.length} groups of the basal ganglia cross-species taxonomy; ${PRIMATES.map(p => `${p.toLowerCase()} ${x.totals[p].toLocaleString('en-US')}`).join(', ')} cells in these groups`, 12, 34, Math.max(30, Math.floor((W - 24) / 6.4)), 11.5, SUB) + 8
  const rowH = Math.max(11, Math.min(20, (H - top - keyH - 30) / perBlock))
  const blockW = (W - 24 - (blocks - 1) * 28) / blocks
  const colW = Math.min(76, Math.max(46, blockW * 0.16)), nameW = blockW - colW * 3
  const rMax = Math.min(rowH * 0.62, colW * 0.3)
  // Group names shrink to fit their column on narrow frames, never running into the first species column.
  const longest = Math.max(...groups.map(g => g.group.length))
  const size = Math.max(8.5, Math.min(rowH >= 15 ? 11 : 10, (nameW - 6) / (longest * 0.56)))
  let rowsEnd = 0
  for (let k = 0; k < blocks; k++) {
    const bx = 12 + k * (blockW + 28)
    let y = top + 10
    b.texts.push({ text: 'Cell type (group)', x: bx, y, size: 11, weight: 700 })
    // Narrow columns: the species names shrink so they never run into each other.
    PRIMATES.forEach((p, j) => b.texts.push({ text: p, x: bx + nameW + colW * (j + 0.5), y, size: colW < 64 ? 9.5 : 11, weight: 700, align: 'center' }))
    y += 6
    b.strokes.push({ pts: [[bx, y, bx + blockW, y]], pen: 2, color: INK, layer: 'schedule-rules' })
    let lastClass = ''
    for (let i = k * perBlock; i < Math.min(groups.length, (k + 1) * perBlock); i++) {
      const g = groups[i]!, cy = y + rowH / 2
      // A rule where the class changes, as a schedule separates its sections.
      if (g.cls !== lastClass && i > k * perBlock) b.strokes.push({ pts: [[bx, y, bx + blockW, y]], pen: 0, color: RULE, layer: 'schedule-rules' })
      lastClass = g.cls
      const spiny = isSpiny(g.subclass)
      b.texts.push({ text: g.group, x: bx, y: cy, size, weight: spiny ? 600 : 400 })
      PRIMATES.forEach((p, j) => {
        const s = shares[i]![j]!, cx = bx + nameW + colW * (j + 0.5)
        const r = dotRadius(s, maxShare, rMax)
        if (r > 0) b.dots!.push({ x: cx, y: cy, r, color: spiny ? ACCENT : DOT, layer: `${p.toLowerCase()}-shares` })
        else b.strokes.push({ pts: [[cx - 3, cy, cx + 3, cy]], pen: 1, color: SUB, layer: `${p.toLowerCase()}-absent` })
      })
      y += rowH
    }
    b.strokes.push({ pts: [[bx, y, bx + blockW, y]], pen: 1, color: INK, layer: 'schedule-rules' })
    rowsEnd = Math.max(rowsEnd, y)
  }
  // Key: dot areas for round shares, and what a dash means.
  const keyHead = wrap('Dot area is the group’s share of that species’ cells in these groups:', Math.max(30, Math.floor((W - 24) / 6.2)))
  // At the foot of the frame, or under the last row where the schedule is taller than the frame.
  const ky = Math.max(H - keyH + 18, rowsEnd + 18 + (keyHead.length - 1) * 14)
  keyHead.forEach((l, i) => b.texts.push({ text: l, x: 12, y: ky - (keyHead.length - 1 - i) * 14, size: 11, color: INK }))
  // Key items flow left to right and wrap to a second row on narrow frames.
  let kx = 12, kRow = 0
  const place = (w: number) => { if (kx + w > W - 12 && kx > 12) { kx = 12; kRow++ } const at = { x: kx, y: ky + 20 + kRow * 20 }; kx += w; return at }
  for (const s of [0.01, 0.05, 0.1].filter(v => v <= maxShare * 1.2)) {
    const r = dotRadius(s, maxShare, rMax), at = place(2 * r + 48)
    b.dots!.push({ x: at.x + r, y: at.y, r, color: DOT, layer: 'key' })
    b.texts.push({ text: `${Math.round(s * 100)} %`, x: at.x + 2 * r + 6, y: at.y + 4, size: 11 })
  }
  const dash = place(96)
  b.strokes.push({ pts: [[dash.x, dash.y, dash.x + 6, dash.y]], pen: 1, color: SUB, layer: 'key' })
  b.texts.push({ text: 'none sampled', x: dash.x + 12, y: dash.y + 4, size: 11 })
  const spiny = place(156)
  b.dots!.push({ x: spiny.x + 4, y: spiny.y, r: 4, color: ACCENT, layer: 'key' })
  b.texts.push({ text: 'spiny projection neurons', x: spiny.x + 14, y: spiny.y + 4, size: 11 })
  keyNotes.forEach((l, i) => b.texts.push({ text: l, x: 12, y: ky + 48 + kRow * 20 + i * 15, size: 11, color: SUB }))
  const inAll = groups.filter(g => PRIMATES.every(p => g.counts[p] > 0)).length
  b.facts.push(`${inAll} of the ${groups.length} groups have cells from all three primates in these samples.`)
  b.alt = [`A schedule of ${groups.length} cell-type groups with a column for each of human, macaque and marmoset; a dot's area is the group's share of that species' cells in these groups. ${inAll} groups have cells from all three primates in these samples.`]
  return b
}

/** The order of the four-species line-up, largest brain first. */
export const LINEUP: AnySpecies[] = ['human', 'macaque', 'marmoset', 'mouse']
const SPECIES_NAME: Record<AnySpecies, string> = { human: 'Human', macaque: 'Macaque', marmoset: 'Marmoset', mouse: 'Mouse' }
/** Cells drawn per section at most: every section is thinned by its own even stride, so density reads true within each. */
export const MAX_DOTS = 6000

/** On a narrow frame, the widest section fills at least this share of the width. */
export const MIN_FILL = 0.7

/** Width of the striatum in a section, mm: the span of its striatal cells. */
export function striatumWidth(d: SectionData): number {
  let x0 = Infinity, x1 = -Infinity
  for (let i = 0; i < d.n; i++) if (d.striatal?.[i]) { const x = d.x[i]!; if (x < x0) x0 = x; if (x > x1) x1 = x }
  return x1 > x0 ? x1 - x0 : 0
}

/**
 * V-21: one section or plane of each species through the basal ganglia, side
 * by side at one scale, like plans of four buildings drawn to one scale.
 */
export function buildFourSpecies(secs: Partial<Record<AnySpecies, SectionData | null>>, W: number, H: number, o: { scale?: number } = {}): Built3D {
  const b = empty(W, H)
  const ds = LINEUP.map(sp => secs[sp]).filter((d): d is SectionData => !!d)
  if (!ds.length) return b
  const wide = W >= 700
  // Room above each pane for the species name and up to two lines of title.
  const head = 62, gap = 22
  const noteText = `All at one scale. Canonical D1 spiny neurons red dots, D2 red rings, other cells grey. Each section is thinned to at most ${MAX_DOTS.toLocaleString('en-US')} cells, so dot density compares only within a pane; blank areas inside a plane are gaps in the data.`
  const noteN = wrap(noteText, Math.max(40, Math.floor((W - 24) / 6.2))).length
  // The scale bar and the wrapped note under the panes.
  const foot = 46 + noteN * 15
  const dims = ds.map(d => ({ w: d.bbox[2] - d.bbox[0], h: d.bbox[3] - d.bbox[1] }))
  // One scale for all: in a row on wide frames, in a column on narrow ones.
  // Each pane is at least as wide as its title, so small sections never crowd their neighbours' labels.
  const titleLines = ds.map(d => wrap(d.title, 30))
  const titleW = ds.map((d, k) => Math.max(SPECIES_NAME[d.species].length * 7.4, ...titleLines[k]!.map(l => l.length * 5.9)) + 8)
  // px per mm; an export passes its own scale (px per µm). In a row, refit once for the title widths.
  const fitRow = (extra: number) => Math.min((W - 24 - gap * (ds.length - 1) - extra) / dims.reduce((a, q) => a + q.w, 0), (H - head - foot - 40) / Math.max(...dims.map(q => q.h)))
  let s = o.scale ? o.scale * 1000 : wide
    ? fitRow(0)
    // Never under 70 % of the width: a short frame grows instead (its content runs past the bottom), so the sections never shrink to specks.
    : Math.max(MIN_FILL * (W - 24) / Math.max(...dims.map(q => q.w)), Math.min((W - 24) / Math.max(...dims.map(q => q.w)), (H - foot - ds.length * (head + 16)) / dims.reduce((a, q) => a + q.h, 0)))
  // Refit until the scale settles: shrinking the panes can make more of them as wide as their titles.
  if (wide && !o.scale) for (let it = 0; it < 8; it++) { const next = fitRow(dims.reduce((a, q, k) => a + Math.max(0, titleW[k]! - q.w * s), 0)); if (Math.abs(next - s) < 1e-6) break; s = next }
  let x = 12, y = head
  const facts: string[] = []
  const base = head + Math.max(...dims.map(q => q.h)) * s
  ds.forEach((d, k) => {
    const q = dims[k]!
    // Wide: panes share a ground line, like elevations; narrow: one under another.
    const ox = x, oy = wide ? base - q.h * s : y
    const X = (v: number) => ox + (v - d.bbox[0]) * s, Y = (v: number) => oy + (v - d.bbox[1]) * s
    for (const L of d.lines) {
      const pl: number[] = []
      for (let i = 0; i < L.pts.length; i += 2) pl.push(X(L.pts[i]!), Y(L.pts[i + 1]!))
      if (L.closed) pl.push(pl[0]!, pl[1]!)
      b.strokes.push({ pts: [pl], pen: L.cls === 'outline' ? 2 : 0, color: L.cls === 'outline' ? INK : '#8E8E93', layer: `${d.species}-section-lines` })
    }
    const stride = Math.max(1, Math.ceil(d.n / MAX_DOTS))
    for (let i = 0; i < d.n; i += stride) {
      const xx = d.x[i]!, yy = d.y[i]!
      if (!Number.isFinite(xx) || !Number.isFinite(yy)) continue
      if (d.species !== 'mouse' && d.conf[i]! < 50) continue
      const g = d.group[i]!
      if (g === GROUP_INDEX.d1) b.dots!.push({ x: X(xx), y: Y(yy), r: 1.3, color: ACCENT, layer: `${d.species}-canonical-d1` })
      else if (g === GROUP_INDEX.d2) b.dots!.push({ x: X(xx), y: Y(yy), r: 1.3, color: ACCENT, ring: true, layer: `${d.species}-canonical-d2` })
      else b.dots!.push({ x: X(xx), y: Y(yy), r: 0.8, color: CONTEXT.neu, layer: `${d.species}-other-cells` })
    }
    const ty = (wide ? head : y) - 40
    b.texts.push({ text: SPECIES_NAME[d.species], x: ox, y: ty, size: 12.5, weight: 600 })
    titleLines[k]!.forEach((l, i) => b.texts.push({ text: l, x: ox, y: ty + 15 + i * 12, size: 10.5, color: SUB }))
    const sw = striatumWidth(d)
    // The primate planes are tissue blocks whose edges cut the striatum, so their widths are minimums.
    if (sw) facts.push(`${SPECIES_NAME[d.species].toLowerCase()} ${d.species === 'mouse' ? '' : 'at least '}${sw.toFixed(sw < 10 ? 1 : 0)} mm${d.species === 'mouse' ? ' (one hemisphere)' : ''}`)
    if (wide) x += Math.max(q.w * s, titleW[k]!) + gap
    else y += q.h * s + head + 16
  })
  b.scales.push({ x: 12, y: (wide ? base : y - head) + 28, pxPerUm: s / 1000 })
  const strokeOut = wide ? base + 52 : y - head + 52
  noteLines(b, noteText, 12, strokeOut, Math.max(40, Math.floor((W - 24) / 6.2)), 11, SUB)
  if (facts.length) b.facts.push(`Width where each section cuts the striatum: ${facts.join(', ')}; the primate planes are blocks whose edges cut it.`)
  b.alt = [`Four sections through the basal ganglia at one scale, ${ds.map(d => `${SPECIES_NAME[d.species].toLowerCase()} (${d.title})`).join(', ')}. ${b.facts[0] ?? ''}`]
  return b
}
