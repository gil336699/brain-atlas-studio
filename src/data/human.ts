// Load one primate basal ganglia slab plane (human, macaque or marmoset): fetch
// only its rows from the slab coordinate table and the matching rows of the
// cell-type table (MapMyCells results), then add the published region outlines
// for that plane. The three species share the table layout and the taxonomy.
import { traceLabels } from '../geom/trace'
import { closeMask, deepestCell, splat } from '../geom/grid'
import { cat, num, parseBlock, str } from './csv'
import { humanBytes, type DataIndex } from './dataIndex'
import { geometryRings, HUMAN_REGION_NAMES, ringsMask, TISSUE_LAYER, type Feature } from './geojson'
import { GROUP_INDEX, GROUPS, humanGroup } from './groups'
import { SECTION_DATASETS, type DatasetId } from './licenses'
import { checkCancelled, pool, yieldToEvents, type Net } from './net'
import type { Progress } from './mouse'
import type { SectionData, SectionLine, SectionTag } from './types'

export type PrimateSpecies = 'human' | 'macaque' | 'marmoset'
/** Each species: its published outlines, its donor prefix (left off titles) and its datasets. */
export const PRIMATE: Record<PrimateSpecies, { name: string; geojsons: string; donor: string; datasets: DatasetId[] }> = {
  human: { name: 'Human', geojsons: 'image_volumes/HMBA-BG-MERSCOPE-Human/20250630/geojsons', donor: 'H22.30.001.', datasets: SECTION_DATASETS.human },
  macaque: { name: 'Macaque', geojsons: 'image_volumes/HMBA-BG-MERSCOPE-Macaque/20250630/geojsons', donor: 'QM23.50.001.', datasets: ['hmba-bg-merscope-macaque', 'hmba-bg-taxonomy'] },
  marmoset: { name: 'Marmoset', geojsons: 'image_volumes/HMBA-BG-Xenium-Marmoset/20250630/geojsons', donor: 'CJ23.56.004.', datasets: ['hmba-bg-xenium-marmoset', 'hmba-bg-taxonomy'] },
}
export const GEOJSON_BASE = PRIMATE.human.geojsons

export const loadHumanPlane = (index: DataIndex, label: string, net: Net, progress: Progress) => loadPrimatePlane('human', index, label, net, progress)

/** With `genes`, also read the plane's rows of the species' gene table (macaque and marmoset). */
export async function loadPrimatePlane(species: PrimateSpecies, index: DataIndex, label: string, net: Net, progress: Progress, opts: { genes?: boolean } = {}): Promise<SectionData> {
  const t0 = performance.now()
  const P = PRIMATE[species]
  const h = species === 'human' ? index.human : index[species]
  if (!h) throw new Error(`The data index has no ${P.name.toLowerCase()} planes; it needs rebuilding.`)
  const order = h.planes.findIndex(p => p.label === label)
  const plane = h.planes[order]
  if (!plane) throw new Error(`${P.name} plane ${label} is not in the data index.`)
  const G = opts.genes ? h.genes : undefined
  if (opts.genes && !G) throw new Error(`The data index has no gene table for ${P.name.toLowerCase()} planes.`)
  const geneBytes = G ? plane.blocks.reduce((a, b) => a + (b.ranges.genes ? b.ranges.genes[1] - b.ranges.genes[0] : 0), 0) : 0
  const total = humanBytes(plane) + geneBytes
  let loaded = 0
  const onBytes = (n: number) => { loaded += n; progress(Math.min(loaded, total), total, 'Downloading cells') }
  const slabHeader = h.header.slab.split(','), mmcHeader = h.header.mmc.split(',')

  const geoPromise = net.text(`${P.geojsons}/${label}.geojson`).then(t => JSON.parse(t) as { features?: Feature[] }).catch(() => null)
  const blocks = await pool(plane.blocks, 4, async b => {
    const [slab, mmc, genes] = await Promise.all([
      net.range(h.files.slab, b.ranges.slab[0], b.ranges.slab[1], onBytes),
      b.ranges.mmc ? net.range(h.files.mmc, b.ranges.mmc[0], b.ranges.mmc[1], onBytes) : Promise.resolve(null),
      G && b.ranges.genes ? net.range(G.file, b.ranges.genes[0], b.ranges.genes[1], onBytes) : Promise.resolve(null),
    ])
    return { slab, mmc, genes }
  })
  progress(total, total, 'Reading cells')

  const xs: number[] = [], ys: number[] = [], groups: number[] = [], confs: number[] = [], subs: number[] = []
  const subclasses: string[] = [], subIdx = new Map<string, number>()
  const geneHeader = G ? G.header.split(',') : [], geneNames = geneHeader.slice(1)
  const geneVals: number[][] = geneNames.map(() => [])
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
    // Gene rows pair with slab rows one to one; the block's first and last cells must agree.
    if (G) {
      if (!b.genes) throw new Error(`${P.name} plane ${label} has a block without gene rows.`)
      const g = parseBlock(b.genes, geneHeader, [{ name: 'cell_label', kind: 'str' }, ...geneNames.map(n => ({ name: n, kind: 'num' as const }))])
      const gl = str(g, 'cell_label')
      if (g.rows !== s.rows || gl[0] !== sl[0] || gl[g.rows - 1] !== sl[s.rows - 1]) throw new Error(`The gene rows of ${label} do not match its cells.`)
      geneNames.forEach((n, j) => { const v = num(g, n); for (let r = 0; r < g.rows; r++) geneVals[j]!.push(v[r]!) })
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
  if (!(x1 >= x0 && y1 >= y0)) throw new Error(`${P.name} plane ${label} has no cells with positions.`)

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
    species, label, title: `Plane ${label.replace(P.donor, '')}`, n, x, y,
    group: Uint8Array.from(groups), conf: Uint8Array.from(confs), subclassIndex: Uint16Array.from(subs), subclasses,
    bbox: [x0, y0, x1, y1], lines, tags, midline: null, composition, striatal: inStriatum,
    ...(G ? { genes: { names: geneNames, values: geneVals.map(v => Float32Array.from(v)) } } : {}),
    datasets: P.datasets, bytes: net.stats.bytes, fromCache: net.stats.bytes === 0 && net.stats.cached > 0, ms: Math.round(performance.now() - t0),
  }
}
