// Load one human basal ganglia slab plane: fetch only its rows from the slab
// coordinate table and the matching rows of the cell-type table (MapMyCells
// results), then add the published region outlines for that plane.
import { traceLabels } from '../geom/trace'
import { closeMask, deepestCell, splat } from '../geom/grid'
import { cat, num, parseBlock, str } from './csv'
import { humanBytes, type DataIndex } from './dataIndex'
import { geometryRings, HUMAN_REGION_NAMES, ringsMask, TISSUE_LAYER, type Feature } from './geojson'
import { GROUP_INDEX, GROUPS, humanGroup } from './groups'
import { SECTION_DATASETS } from './licenses'
import { checkCancelled, pool, yieldToEvents, type Net } from './net'
import type { Progress } from './mouse'
import type { SectionData, SectionLine, SectionTag } from './types'

export const GEOJSON_BASE = 'image_volumes/HMBA-BG-MERSCOPE-Human/20250630/geojsons'

export async function loadHumanPlane(index: DataIndex, label: string, net: Net, progress: Progress): Promise<SectionData> {
  const t0 = performance.now()
  const h = index.human
  const order = h.planes.findIndex(p => p.label === label)
  const plane = h.planes[order]
  if (!plane) throw new Error(`Human plane ${label} is not in the data index.`)
  const total = humanBytes(plane)
  let loaded = 0
  const onBytes = (n: number) => { loaded += n; progress(Math.min(loaded, total), total, 'Downloading cells') }
  const slabHeader = h.header.slab.split(','), mmcHeader = h.header.mmc.split(',')

  const geoPromise = net.text(`${GEOJSON_BASE}/${label}.geojson`).then(t => JSON.parse(t) as { features?: Feature[] }).catch(() => null)
  const blocks = await pool(plane.blocks, 4, async b => {
    const [slab, mmc] = await Promise.all([
      net.range(h.files.slab, b.ranges.slab[0], b.ranges.slab[1], onBytes),
      b.ranges.mmc ? net.range(h.files.mmc, b.ranges.mmc[0], b.ranges.mmc[1], onBytes) : Promise.resolve(null),
    ])
    return { slab, mmc }
  })
  progress(total, total, 'Reading cells')

  const xs: number[] = [], ys: number[] = [], groups: number[] = [], confs: number[] = [], subs: number[] = []
  const subclasses: string[] = [], subIdx = new Map<string, number>()
  for (const b of blocks) {
    // Between blocks, let a cancel through: a big cached plane takes seconds to read.
    await yieldToEvents()
    checkCancelled(net)
    const s = parseBlock(b.slab, slabHeader, [{ name: 'cell_label', kind: 'str' }, { name: 'x_slab_mm', kind: 'num' }, { name: 'y_slab_mm', kind: 'num' }])
    const sl = str(s, 'cell_label'), sx = num(s, 'x_slab_mm'), sy = num(s, 'y_slab_mm')
    type Cat = { codes: Uint16Array; dict: string[] }
    const none: Cat = { codes: new Uint16Array(0), dict: [] }
    let ml: string[] = [], nb: Cat = none, cl: Cat = none, sc: Cat = none, prob: Float32Array = new Float32Array(0), rows = 0
    if (b.mmc) {
      const m = parseBlock(b.mmc, mmcHeader, [
        { name: 'cell_label', kind: 'str' }, { name: 'Neighborhood', kind: 'cat' }, { name: 'Class', kind: 'cat' },
        { name: 'Subclass', kind: 'cat' }, { name: 'Subclass_bootstrapping_probability', kind: 'num' },
      ])
      ml = str(m, 'cell_label'); nb = cat(m, 'Neighborhood'); cl = cat(m, 'Class'); sc = cat(m, 'Subclass'); prob = num(m, 'Subclass_bootstrapping_probability'); rows = m.rows
    }
    for (let r = 0, k = 0; r < s.rows; r++) {
      let g = GROUP_INDEX.other, c = 0, sub = 'Untyped'
      if (k < rows && sl[r] === ml[k]) {
        sub = sc.dict[sc.codes[k]!]!
        g = humanGroup(nb.dict[nb.codes[k]!]!, cl.dict[cl.codes[k]!]!, sub)
        c = Number.isFinite(prob[k]) ? Math.round(prob[k]! * 100) : 0
        k++
      }
      let si = subIdx.get(sub)
      if (si === undefined) { si = subclasses.length; subclasses.push(sub); subIdx.set(sub, si) }
      xs.push(sx[r]!); ys.push(sy[r]!); groups.push(g); confs.push(c); subs.push(si)
    }
  }
  const n = xs.length
  const x = Float32Array.from(xs), y = Float32Array.from(ys)
  // Bounding box of real positions only: one bad coordinate must not blank the pane.
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity
  for (let i = 0; i < n; i++) if (Number.isFinite(x[i]) && Number.isFinite(y[i])) { x0 = Math.min(x0, x[i]!); x1 = Math.max(x1, x[i]!); y0 = Math.min(y0, y[i]!); y1 = Math.max(y1, y[i]!) }
  if (!(x1 >= x0 && y1 >= y0)) throw new Error(`Human plane ${label} has no cells with positions.`)

  // Published outlines for this plane, and region membership for tags and the cell mix.
  progress(total, total, 'Tracing regions')
  const lines: SectionLine[] = []
  const geo = await geoPromise
  const regions: { layer: string; inside: (px: number, py: number) => boolean }[] = []
  let hasTissue = false
  for (const f of geo?.features ?? []) {
    const layer = f.properties?.layer_name ?? ''
    const rings = geometryRings(f.geometry)
    if (!rings.length) continue
    // The published "basal ganglia and adjacent" outline is the tissue edge
    // (a cut line); the structures inside it are region lines.
    const isTissue = layer === TISSUE_LAYER
    hasTissue ||= isTissue
    for (const flat of rings) {
      lines.push({ cls: isTissue ? 'outline' : 'region', pts: Float32Array.from(flat), closed: true })
      for (let k = 0; k < flat.length; k += 2) { x0 = Math.min(x0, flat[k]!); x1 = Math.max(x1, flat[k]!); y0 = Math.min(y0, flat[k + 1]!); y1 = Math.max(y1, flat[k + 1]!) }
    }
    if (!isTissue && HUMAN_REGION_NAMES[layer]) regions.push({ layer, inside: ringsMask(rings) })
  }
  // Without a published outline, trace the tissue edge from the cells.
  if (!hasTissue) {
    const L = splat(x, y, new Uint8Array(n).fill(1), [x0, y0, x1, y1], 0.2)
    const tissue = closeMask(L.occ, L.w, L.h, 2)
    for (const t of traceLabels(tissue, L.w, L.h, () => 'outline', L.cell, L.x0, L.y0, { minLen: 12, eps: 0.7 })) {
      lines.push({ cls: 'outline', pts: Float32Array.from(t.pts), closed: t.closed })
    }
  }

  // Tags: each published region that holds cells, anchored at the point
  // deepest inside its outline (on a 0.1 mm grid), so a curved or two-part
  // region is labelled on its thickest part. The cell mix counts cells inside
  // the striatum.
  const composition = new Array<number>(GROUPS.length).fill(0)
  const tags: SectionTag[] = []
  const tagOrder = Object.keys(HUMAN_REGION_NAMES)
  regions.sort((a, b) => tagOrder.indexOf(a.layer) - tagOrder.indexOf(b.layer))
  const cell = 0.1, gw = Math.ceil((x1 - x0) / cell) + 1, gh = Math.ceil((y1 - y0) / cell) + 1
  const inStriatum = new Uint8Array(n)
  for (const r of regions) {
    let sn = 0
    for (let i = 0; i < n; i++) {
      if (confs[i]! < 50 || !r.inside(x[i]!, y[i]!)) continue
      sn++
      if (r.layer === 'STR') { composition[groups[i]!]!++; inStriatum[i] = 1 }
    }
    if (!sn) continue
    const mask = new Uint8Array(gw * gh)
    for (let j = 0; j < gh; j++) for (let i = 0; i < gw; i++) if (r.inside(x0 + (i + 0.5) * cell, y0 + (j + 0.5) * cell)) mask[j * gw + i] = 1
    const best = deepestCell(mask, gw, gh)
    if (best >= 0) tags.push({ text: HUMAN_REGION_NAMES[r.layer]!, x: x0 + ((best % gw) + 0.5) * cell, y: y0 + (Math.floor(best / gw) + 0.5) * cell })
  }

  return {
    species: 'human', label, title: `Plane ${label.replace('H22.30.001.', '')}`, n, x, y,
    group: Uint8Array.from(groups), conf: Uint8Array.from(confs), subclassIndex: Uint16Array.from(subs), subclasses,
    bbox: [x0, y0, x1, y1], lines, tags, midline: null, composition, striatal: inStriatum,
    datasets: SECTION_DATASETS.human, bytes: net.stats.bytes, fromCache: net.stats.bytes === 0 && net.stats.cached > 0, ms: Math.round(performance.now() - t0),
  }
}
