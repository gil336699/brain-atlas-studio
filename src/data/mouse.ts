// Load one mouse section: fetch only its rows from the Zhuang-ABCA-1 cell table
// and the matching rows of its region table, name each cell's type from the
// whole mouse brain taxonomy, and trace region lines from the cells' regions.
import { traceLabels } from '../geom/trace'
import { closeMask, deepestCell, fillGaps, modeFilter, splat } from '../geom/grid'
import { num, parseBlock, str } from './csv'
import { mouseBytes, type DataIndex } from './dataIndex'
import { GROUPS, mouseGroup } from './groups'
import { SECTION_DATASETS } from './licenses'
import { checkCancelled, yieldToEvents, type Net } from './net'
import { mouseTitle } from './titles'
import type { SectionData, SectionLine, SectionTag } from './types'

export const CCF_TABLES = {
  terms: 'metadata/Allen-CCF-2020/20230630/views/parcellation_to_parcellation_term_membership_acronym.csv',
  names: 'metadata/Allen-CCF-2020/20230630/views/parcellation_to_parcellation_term_membership_name.csv',
}
export type Progress = (loaded: number, total: number, stage: string) => void

/** A small whole-file CSV as rows of text, quotes handled. */
export function smallTable(text: string): { header: string[]; rows: string[][] } {
  const nl = text.indexOf('\n')
  const header = text.slice(0, nl).trim().split(',')
  const block = parseBlock(new TextEncoder().encode(text.slice(nl + 1)), header, header.map(name => ({ name, kind: 'str' as const })))
  const cols = header.map(h => str(block, h))
  const rows: string[][] = []
  for (let r = 0; r < block.rows; r++) rows.push(cols.map(c => c[r]!))
  return { header, rows }
}

// Labels worth tagging, in order of preference. Most are atlas structures;
// the lateral ventricle, thalamus and hypothalamus are divisions in the CCF
// five-level hierarchy, so they are matched at that level.
const DIVISION_TAGS = new Set(['VL', 'TH', 'HY'])
const TAG_ORDER = ['CP', 'ACB', 'OT', 'LSr', 'cc', 'MOp', 'SSp-ul', 'PIR', 'VL', 'TH', 'CA1', 'DG', 'SNr', 'SNc', 'VTA', 'GPe', 'HY', 'ACAd', 'PL', 'SCm', 'PAG', 'MRN', 'AId', 'BLA', 'CEA']
/**
 * A region's atlas name for a label: the full name, so "Substantia nigra,
 * reticular part" and "…, compact part" stay distinct, without asides in
 * brackets, starting with a capital.
 */
export const regionName = (s: string) => { const t = s.replace(/\s*\([^)]*\)/g, '').replace(/\s+/g, ' ').trim(); return t.charAt(0).toUpperCase() + t.slice(1) }

export async function loadMouseSection(index: DataIndex, label: string, net: Net, progress: Progress): Promise<SectionData> {
  const t0 = performance.now()
  const m = index.mouse
  const order = m.sections.findIndex(s => s.label === label)
  const e = m.sections[order]
  if (!e) throw new Error(`Mouse section ${label} is not in the data index.`)
  const total = mouseBytes(e)
  let loaded = 0
  const onBytes = (n: number) => { loaded += n; progress(Math.min(loaded, total), total, 'Downloading cells') }
  const [cellBytes, ccfBytes, taxText, termText, nameText] = await Promise.all([
    net.range(m.files.cells, e.ranges.cells[0], e.ranges.cells[1], onBytes),
    e.ranges.ccf ? net.range(m.files.ccf, e.ranges.ccf[0], e.ranges.ccf[1], onBytes) : Promise.resolve(null),
    net.text(m.taxonomy), net.text(CCF_TABLES.terms), net.text(CCF_TABLES.names),
  ])
  progress(total, total, 'Reading cells')
  await yieldToEvents()
  checkCancelled(net)

  const cells = parseBlock(cellBytes, m.header.cells.split(','), [
    { name: 'cell_label', kind: 'str' }, { name: 'cluster_alias', kind: 'num' },
    { name: 'x', kind: 'num' }, { name: 'y', kind: 'num' }, { name: 'subclass_confidence_score', kind: 'num' },
  ])
  const n = cells.rows
  const labels = str(cells, 'cell_label'), alias = num(cells, 'cluster_alias'), xs = num(cells, 'x'), ys = num(cells, 'y'), cs = num(cells, 'subclass_confidence_score')

  // Cell types from the taxonomy, by cluster alias.
  const tax = smallTable(taxText)
  const ia = tax.header.indexOf('cluster_alias'), ic = tax.header.indexOf('class'), isc = tax.header.indexOf('subclass'), int = tax.header.indexOf('neurotransmitter')
  const byAlias = new Map<number, { g: number; sub: string }>()
  for (const r of tax.rows) byAlias.set(Number(r[ia]), { g: mouseGroup(r[ic]!, r[isc]!, r[int]!), sub: r[isc]! })
  const group = new Uint8Array(n), conf = new Uint8Array(n), subclassIndex = new Uint16Array(n)
  const subclasses: string[] = [], subIdx = new Map<string, number>()
  for (let i = 0; i < n; i++) {
    const t = byAlias.get(alias[i]!)
    group[i] = t ? t.g : GROUPS.length - 1
    const sub = t ? t.sub : 'Unassigned'
    let k = subIdx.get(sub)
    if (k === undefined) { k = subclasses.length; subclasses.push(sub); subIdx.set(sub, k) }
    subclassIndex[i] = k
    conf[i] = Number.isFinite(cs[i]) ? Math.round(Math.max(0, Math.min(1, cs[i]!)) * 100) : 0
  }

  // Region of each cell: the region table holds an ordered subset of the cells.
  const parcel = new Int32Array(n)
  const ml = new Float32Array(n).fill(NaN) // left-right position in the atlas, mm
  if (ccfBytes) {
    const ccf = parseBlock(ccfBytes, m.header.ccf.split(','), [{ name: 'cell_label', kind: 'str' }, { name: 'parcellation_index', kind: 'num' }, { name: 'z', kind: 'num' }])
    const cl = str(ccf, 'cell_label'), pi = num(ccf, 'parcellation_index'), cz = num(ccf, 'z')
    for (let r = 0, k = 0; r < n && k < ccf.rows; r++) if (labels[r] === cl[k]) { parcel[r] = pi[k]!; ml[r] = cz[k]!; k++ }
  }
  const terms = smallTable(termText), names = smallTable(nameText)
  const it = terms.header.indexOf('parcellation_index'), icat = terms.header.indexOf('category'), idiv = terms.header.indexOf('division'), ist = terms.header.indexOf('structure')
  // Names joined to acronyms on the parcellation index, not on row order.
  const nameRow = new Map(names.rows.map(r => [r[names.header.indexOf('parcellation_index')]!, r]))
  const nameOf = new Map<string, string>()
  for (const r of terms.rows) {
    const nr = nameRow.get(r[it]!)
    if (!nr) continue
    if (r[ist] && !nameOf.has(r[ist]!)) nameOf.set(r[ist]!, nr[names.header.indexOf('structure')]!)
    if (r[idiv] && DIVISION_TAGS.has(r[idiv]!) && !nameOf.has(r[idiv]!)) nameOf.set(r[idiv]!, nr[names.header.indexOf('division')]!)
  }
  const structOfParcel = new Map<number, number>()
  const structs: { acr: string; division: string; category: string }[] = [{ acr: '', division: '', category: '' }]
  const structIdx = new Map<string, number>()
  for (const r of terms.rows) {
    const acr = r[ist]!
    if (!acr || acr === 'unassigned') continue
    let k = structIdx.get(acr)
    if (k === undefined) { k = structs.length; structs.push({ acr, division: r[idiv]!, category: r[icat]! }); structIdx.set(acr, k) }
    structOfParcel.set(Number(r[it]), k)
  }
  const sid = new Uint16Array(n)
  for (let i = 0; i < n; i++) sid[i] = structOfParcel.get(parcel[i]!) ?? 0
  // Divisions used for tags (lateral ventricle, thalamus, hypothalamus): one id per division.
  const divIdx = new Map<string, number>()
  const divOfStruct = new Uint16Array(structs.length)
  structs.forEach((s, k) => { if (DIVISION_TAGS.has(s.division)) { if (!divIdx.has(s.division)) divIdx.set(s.division, divIdx.size + 1); divOfStruct[k] = divIdx.get(s.division)! } })

  // Bounding box of real positions only: one bad coordinate must not blank the pane.
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity
  for (let i = 0; i < n; i++) if (Number.isFinite(xs[i]) && Number.isFinite(ys[i])) { x0 = Math.min(x0, xs[i]!); x1 = Math.max(x1, xs[i]!); y0 = Math.min(y0, ys[i]!); y1 = Math.max(y1, ys[i]!) }
  if (!(x1 >= x0 && y1 >= y0)) throw new Error(`Mouse section ${label} has no cells with positions.`)
  const bbox: [number, number, number, number] = [x0, y0, x1, y1]

  // Region lines: splat regions on a 25 um grid, fill gaps, calm speckle, trace.
  progress(total, total, 'Tracing regions')
  const L = splat(xs, ys, sid, bbox, 0.025)
  fillGaps(L, 3, 3)
  modeFilter(L)
  const tissue = closeMask(L.occ, L.w, L.h, 2)
  for (let k = 0; k < L.grid.length; k++) if (!tissue[k]) L.grid[k] = 0; else if (!L.grid[k]) L.grid[k] = 65535
  const classify = (a: number, b: number): string | null => {
    if (!a || !b) return 'outline'
    if (a === 65535 || b === 65535) return null
    const A = structs[a]!, B = structs[b]!
    if (A.category === 'VS' || B.category === 'VS') return 'ventricle'
    if (A.division !== B.division) return 'division'
    return 'structure'
  }
  const lines: SectionLine[] = traceLabels(L.grid, L.w, L.h, classify, L.cell, L.x0, L.y0, { minLen: 6, eps: 0.9 })
    .map(t => ({ cls: t.cls as SectionLine['cls'], pts: Float32Array.from(t.pts), closed: t.closed }))

  // Midline: where cells sit at the atlas midline (5.7 mm left-right), so it
  // is right even when a section shows mostly one side. None if too few cells.
  const near: number[] = []
  for (let i = 0; i < n; i++) if (Math.abs(ml[i]! - 5.7) < 0.12) near.push(xs[i]!)
  near.sort((a, b) => a - b)
  const midline = near.length >= 30 ? near[Math.floor(near.length / 2)]! : null
  // Tags: each named region on the side where most of it lies, anchored at
  // the point deepest inside that part of the region map.
  const side = (i: number) => (midline === null ? 0 : xs[i]! < midline ? 0 : 1)
  // Cell counts per side for each structure (key k) and each tagged division (key -d).
  const acc = new Map<number, { n: number }[]>()
  const add = (key: number, i: number) => {
    let a = acc.get(key)
    if (!a) { a = [{ n: 0 }, { n: 0 }]; acc.set(key, a) }
    a[side(i)]!.n++
  }
  for (let i = 0; i < n; i++) {
    if (!sid[i] || !Number.isFinite(xs[i]) || !Number.isFinite(ys[i])) continue
    add(sid[i]!, i)
    if (divOfStruct[sid[i]!]) add(-divOfStruct[sid[i]!]!, i)
  }
  const tags: SectionTag[] = [], tagOf = new Uint8Array(n)
  for (const acr of TAG_ORDER) {
    if (tags.length >= 8) break
    const isDiv = DIVISION_TAGS.has(acr)
    const key = isDiv ? (divIdx.has(acr) ? -divIdx.get(acr)! : undefined) : structIdx.get(acr)
    const sides = key !== undefined ? acc.get(key) : undefined
    if (!sides) continue
    const sIdx = sides[1]!.n > sides[0]!.n ? 1 : 0, a = sides[sIdx]!
    if (a.n < 150) continue
    // Anchor at the point deepest inside the cleaned region map on that side.
    // Not the cell nearest the centroid: a thin, curved region's centroid can
    // lie outside it, where the nearest "member" is a stray, mis-registered cell.
    const mask = new Uint8Array(L.w * L.h)
    for (let k = 0; k < mask.length; k++) {
      const g = L.grid[k]!
      if (!g || g === 65535 || (isDiv ? -(divOfStruct[g] ?? 0) !== key : g !== key)) continue
      if (midline !== null && (L.x0 + ((k % L.w) + 0.5) * L.cell < midline ? 0 : 1) !== sIdx) continue
      mask[k] = 1
    }
    const best = deepestCell(mask, L.w, L.h)
    if (best < 0) continue
    tags.push({ text: regionName(nameOf.get(acr) ?? acr), x: L.x0 + ((best % L.w) + 0.5) * L.cell, y: L.y0 + (Math.floor(best / L.w) + 0.5) * L.cell })
    for (let i = 0; i < n; i++) if (!tagOf[i] && sid[i] && side(i) === sIdx && (isDiv ? -divOfStruct[sid[i]!]! === key : sid[i] === key)) tagOf[i] = tags.length
  }

  // Cell mix inside the striatum (caudoputamen and nucleus accumbens).
  const composition = new Array<number>(GROUPS.length).fill(0)
  const striatal = new Set([structIdx.get('CP'), structIdx.get('ACB')])
  const inStriatum = new Uint8Array(n)
  for (let i = 0; i < n; i++) if (striatal.has(sid[i])) { composition[group[i]!]!++; inStriatum[i] = 1 }
  const ot = structIdx.get('OT'), inTubercle = new Uint8Array(n)
  if (ot) for (let i = 0; i < n; i++) if (sid[i] === ot) inTubercle[i] = 1

  return {
    species: 'mouse', label, title: mouseTitle(order, m.sections.length, e), n,
    x: xs, y: ys, group, conf, subclassIndex, subclasses, bbox, lines, tags, midline, composition, striatal: inStriatum, tubercle: inTubercle, tagOf,
    datasets: SECTION_DATASETS.mouse, bytes: net.stats.bytes, fromCache: net.stats.bytes === 0 && net.stats.cached > 0, ms: Math.round(performance.now() - t0),
  }
}
