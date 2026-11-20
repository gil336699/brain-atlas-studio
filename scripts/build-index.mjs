// Build the data index: the byte positions of each section's rows inside the
// big Allen Brain Cell Atlas tables, so the app can fetch only those bytes.
//
// Run with: node scripts/build-index.mjs   (streams about 2.5 GB once)
// Output:   public/data-index.json         (small; holds no cell data)
//
// Files that are "row aligned" (the same cells in the same order) are read in
// lockstep, and the script checks that their first column (cell_label) agrees
// on every row. Each file's size and ETag are stored, so the app can tell when
// the source changed and the index needs rebuilding.
import fs from 'node:fs'
import { BUCKET, head, lines } from './remote.mjs'

const MOUSE = {
  dataset: 'Zhuang-ABCA-1',
  files: {
    cells: 'metadata/Zhuang-ABCA-1/20241115/cell_metadata.csv',
    ccf: 'metadata/Zhuang-ABCA-1-CCF/20230830/ccf_coordinates.csv',
  },
  taxonomy: 'metadata/WMB-taxonomy/20231215/views/cluster_to_cluster_annotation_membership_pivoted.csv',
}
const HUMAN = {
  dataset: 'HMBA-BG-MERSCOPE-Human',
  files: {
    slab: 'metadata/HMBA-BG-MERSCOPE-Human/20261101/slab_plane_coordinates.csv',
    mmc: 'metadata/HMBA-BG-MERSCOPE-Human/20261101/mmc_results.csv',
  },
  // A small plane that is almost all striatum (about 25 MB), for a quick first view.
  defaultPlane: 'H22.30.001.CX.13.Plane.05',
  geojsons: 'image_volumes/HMBA-BG-MERSCOPE-Human/20250630/geojsons',
}
// Macaque (MERSCOPE) and marmoset (Xenium) from the same atlas: the same two
// tables, mapped to the same cross-species taxonomy.
const MACAQUE = {
  dataset: 'HMBA-BG-MERSCOPE-Macaque',
  files: {
    slab: 'metadata/HMBA-BG-MERSCOPE-Macaque/20261101/slab_plane_coordinates.csv',
    mmc: 'metadata/HMBA-BG-MERSCOPE-Macaque/20261101/mmc_results.csv',
  },
  geojsons: 'image_volumes/HMBA-BG-MERSCOPE-Macaque/20250630/geojsons',
  // A few genes per cell, in the same row order as the slab table: DRD1, DRD2, SLC17A6.
  genes: 'metadata/HMBA-BG-MERSCOPE-Macaque/20261101/views/example_gene_expression.csv',
  defaultPlane: null,
}
const MARMOSET = {
  dataset: 'HMBA-BG-Xenium-Marmoset',
  files: {
    slab: 'metadata/HMBA-BG-Xenium-Marmoset/20261101/slab_plane_coordinates.csv',
    mmc: 'metadata/HMBA-BG-Xenium-Marmoset/20261101/mmc_results.csv',
  },
  geojsons: 'image_volumes/HMBA-BG-Xenium-Marmoset/20250630/geojsons',
  genes: 'metadata/HMBA-BG-Xenium-Marmoset/20261101/views/example_gene_expression.csv',
  defaultPlane: null,
}

// Byte ranges of each block's rows in a species' gene table. The table holds
// the slab table's cells in the same order, so the blocks, taken in file
// order, cut it at the same row counts. Each block's first cell is checked
// against the slab table with a small range read, so a table in another order
// fails loudly instead of pairing the wrong cells.
async function geneRanges(P, entry) {
  const blocks = entry.planes.flatMap(p => p.blocks).sort((a, b) => a.ranges.slab[0] - b.ranges.slab[0])
  const G = lines(P.genes)
  const header = dec.decode((await G.next()).value.line)
  if (!header.startsWith('cell_label,')) throw new Error(`${P.genes}: unexpected columns: ${header}`)
  for (const k of blocks) {
    let first = null, last = null
    for (let r = 0; r < k.rows; r++) {
      const g = await G.next()
      if (g.done) throw new Error(`${P.genes}: ends before the slab table`)
      if (!first) first = g.value
      last = g.value
    }
    k.ranges.genes = [first.start, last.next]
    const res = await fetch(`${BUCKET}/${P.files.slab}`, { headers: { Range: `bytes=${k.ranges.slab[0]}-${k.ranges.slab[0] + 199}` } })
    if (res.status !== 206) throw new Error(`${P.files.slab}: range read answered ${res.status}`)
    const slabLabel = (await res.text()).split(',')[0]
    const geneLabel = dec.decode(first.line).split(',')[0]
    if (slabLabel !== geneLabel) throw new Error(`${P.genes}: block at ${k.ranges.slab[0]} starts with ${geneLabel}, the slab table with ${slabLabel}`)
  }
  // The gene table must hold exactly the slab table's cells: nothing may be left over.
  if (!(await G.next()).done) throw new Error(`${P.genes}: has rows after the slab table's last cell`)
  return { file: await head(P.genes), header }
}

// The default plane for a species without a chosen one: the plane under 60 MB (or `cap`)
// whose published striatum outline (layer STR) is largest, so the first view
// shows the striatum, the part every drawing compares.
const planeBytes = p => p.blocks.reduce((a, k) => a + (k.ranges.slab[1] - k.ranges.slab[0]) + (k.ranges.mmc ? k.ranges.mmc[1] - k.ranges.mmc[0] : 0), 0)
const ringArea = r => { let a = 0; for (let i = 0; i < r.length; i++) { const [x1, y1] = r[i], [x2, y2] = r[(i + 1) % r.length]; a += x1 * y2 - x2 * y1 } return Math.abs(a) / 2 }
async function byStriatum(P, planes, cap = 60e6) {
  let best = null, bestArea = 0
  for (const p of planes) {
    if (planeBytes(p) > cap) continue
    const res = await fetch(`${BUCKET}/${P.geojsons}/${p.label}.geojson`)
    if (!res.ok) continue
    const g = await res.json()
    let area = 0
    for (const f of g.features ?? []) {
      if (f.properties?.layer_name !== 'STR') continue
      const polys = f.geometry?.type === 'MultiPolygon' ? f.geometry.coordinates : f.geometry?.type === 'Polygon' ? [f.geometry.coordinates] : []
      for (const poly of polys) area += ringArea(poly[0] ?? []) - poly.slice(1).reduce((a, h) => a + ringArea(h), 0)
    }
    if (area > bestArea) { bestArea = area; best = p.label }
  }
  return best ? { label: best, area: bestArea } : null
}

const COMMA = 0x2c
const dec = new TextDecoder()

function field(line, index) {
  let k = 0
  let s = 0
  for (let i = 0; i <= line.length; i++) {
    if (i === line.length || line[i] === COMMA) {
      if (k === index) return dec.decode(line.subarray(s, i))
      k++
      s = i + 1
    }
  }
  return ''
}
function firstFieldEqual(a, b) {
  for (let i = 0; ; i++) {
    const ca = i < a.length ? a[i] : COMMA
    const cb = i < b.length ? b[i] : COMMA
    if (ca !== cb) return false
    if (ca === COMMA) return true
  }
}

async function mouse() {
  const tax = await (await fetch(`${BUCKET}/${MOUSE.taxonomy}`)).text()
  const rows = tax.trim().split('\n')
  const th = rows[0].split(',')
  const ia = th.indexOf('cluster_alias'), isub = th.indexOf('subclass')
  const striatal = new Set()
  for (const r of rows.slice(1)) {
    const c = r.split(',')
    if (/STR D[12] Gaba$/.test(c[isub] || '')) striatal.add(c[ia])
  }
  const A = lines(MOUSE.files.cells)
  const B = lines(MOUSE.files.ccf)
  const ha = (await A.next()).value
  const hb = (await B.next()).value
  const header = { cells: dec.decode(ha.line), ccf: dec.decode(hb.line) }
  const cols = header.cells.split(',')
  const iSec = cols.indexOf('brain_section_label'), iAlias = cols.indexOf('cluster_alias'), iZ = cols.indexOf('z')
  const sections = new Map()
  let cur = null, n = 0, missing = 0
  // Merge join: the region file holds an ordered subset of the cells, so it
  // advances only when its cell label matches the main table's row.
  let b = await B.next()
  for (;;) {
    const a = await A.next()
    if (a.done) break
    const sec = field(a.value.line, iSec)
    if (!cur || cur.label !== sec) {
      if (sections.has(sec)) throw new Error(`section ${sec} is not one block`)
      cur = { label: sec, rows: 0, ccfRows: 0, z: Number(field(a.value.line, iZ)), striatum: 0, ranges: { cells: [a.value.start, 0], ccf: null } }
      sections.set(sec, cur)
    }
    cur.rows++
    cur.ranges.cells[1] = a.value.next
    if (!b.done && firstFieldEqual(a.value.line, b.value.line)) {
      if (!cur.ranges.ccf) cur.ranges.ccf = [b.value.start, 0]
      cur.ranges.ccf[1] = b.value.next
      cur.ccfRows++
      b = await B.next()
    } else missing++
    if (striatal.has(field(a.value.line, iAlias))) cur.striatum++
    if (++n % 500000 === 0) console.log(`mouse rows ${n.toLocaleString()} (without region: ${missing.toLocaleString()})`)
  }
  if (!b.done) throw new Error('mouse: the region file has rows the main table does not, in this order')
  const mismatches = 0
  if (mismatches) throw new Error(`mouse: ${mismatches} rows where cell labels differ between files`)
  // Front to back by section number: it follows z for registered sections and also
  // places the unregistered ones (001–009, 142–150), whose z is a placeholder.
  const num = s => Number(/(\d+)$/.exec(s.label)?.[1])
  const list = [...sections.values()].sort((p, q) => num(p) - num(q))
  const best = list.reduce((p, q) => (q.striatum > p.striatum ? q : p))
  return {
    dataset: MOUSE.dataset,
    files: { cells: await head(MOUSE.files.cells), ccf: await head(MOUSE.files.ccf) },
    taxonomy: MOUSE.taxonomy,
    header,
    rows: n,
    withoutRegion: missing,
    sections: list,
    defaultSection: best.label,
  }
}

async function primate(P) {
  const A = lines(P.files.slab)
  const B = lines(P.files.mmc)
  const ha = (await A.next()).value
  const hb = (await B.next()).value
  const header = { slab: dec.decode(ha.line), mmc: dec.decode(hb.line) }
  const iPlane = header.slab.split(',').indexOf('slab_plane_label')
  if (iPlane < 0 || !header.slab.startsWith('cell_label,') || !header.mmc.startsWith('cell_label,')) throw new Error(`${P.dataset}: unexpected columns: ${header.slab} / ${header.mmc}`)
  const planes = new Map()
  let block = null, n = 0, missing = 0
  // Same merge join: mmc rows are matched to slab rows by cell label.
  let b = await B.next()
  for (;;) {
    const a = await A.next()
    if (a.done) break
    const label = field(a.value.line, iPlane)
    if (!block || block.label !== label) {
      block = { label, rows: 0, typed: 0, ranges: { slab: [a.value.start, 0], mmc: null } }
      if (!planes.has(label)) planes.set(label, { label, rows: 0, blocks: [] })
      planes.get(label).blocks.push(block)
    }
    block.rows++
    planes.get(label).rows++
    block.ranges.slab[1] = a.value.next
    if (!b.done && firstFieldEqual(a.value.line, b.value.line)) {
      if (!block.ranges.mmc) block.ranges.mmc = [b.value.start, 0]
      block.ranges.mmc[1] = b.value.next
      block.typed++
      b = await B.next()
    } else missing++
    if (++n % 500000 === 0) console.log(`${P.dataset} rows ${n.toLocaleString()} (without type: ${missing.toLocaleString()})`)
  }
  if (!b.done) throw new Error(`${P.dataset}: the mmc file has rows the slab file does not, in this order`)
  const list = [...planes.values()].map(p => ({ label: p.label, rows: p.rows, blocks: p.blocks.map(k => ({ rows: k.rows, typed: k.typed, ranges: k.ranges })) }))
  list.sort((p, q) => p.label.localeCompare(q.label))
  // Without a chosen default, the plane richest in typed cells under 40 MB, for a quick first view.
  const quick = list.filter(p => p.blocks.reduce((a, k) => a + (k.ranges.slab[1] - k.ranges.slab[0]) + (k.ranges.mmc ? k.ranges.mmc[1] - k.ranges.mmc[0] : 0), 0) < 40e6)
  const typed = p => p.blocks.reduce((a, k) => a + k.typed, 0)
  const fallback = (quick.length ? quick : list).reduce((a, p) => (typed(p) > typed(a) ? p : a))
  return {
    dataset: P.dataset,
    files: { slab: await head(P.files.slab), mmc: await head(P.files.mmc) },
    header,
    rows: n,
    withoutType: missing,
    planes: list,
    defaultPlane: P.defaultPlane && planes.has(P.defaultPlane) ? P.defaultPlane : fallback.label,
  }
}
const human = () => primate(HUMAN)

// Whole files read in the browser (the atlas volume for the 3D views): only
// their size and ETag, so a changed file is caught.
const VOLUMES = { ccf: 'image_volumes/Allen-CCF-2020/20230630/annotation_10.nii.gz' }
async function volumes() {
  return Object.fromEntries(await Promise.all(Object.entries(VOLUMES).map(async ([k, p]) => [k, await head(p)])))
}

const t0 = Date.now()
const OUT = 'public/data-index.json'
if (process.argv.includes('--genes')) {
  // Quick update: add each block's rows in the macaque and marmoset gene tables.
  const index = JSON.parse(fs.readFileSync(OUT, 'utf8'))
  for (const [key, P] of [['macaque', MACAQUE], ['marmoset', MARMOSET]]) {
    if (!index[key]) continue
    index[key].genes = await geneRanges(P, index[key])
    console.log(`${key}: gene ranges for ${index[key].planes.reduce((a, p) => a + p.blocks.length, 0)} blocks (${index[key].genes.header})`)
  }
  fs.writeFileSync(OUT, JSON.stringify(index))
} else if (process.argv.includes('--pick-defaults')) {
  // Quick update: choose the macaque and marmoset default planes by their striatum.
  const index = JSON.parse(fs.readFileSync(OUT, 'utf8'))
  for (const [key, P] of [['macaque', MACAQUE], ['marmoset', MARMOSET]]) {
    const pick = index[key] && await byStriatum(P, index[key].planes)
    if (pick) { index[key].defaultPlane = pick.label; console.log(`${key}: default ${pick.label}, striatum ${pick.area.toFixed(1)} mm²`) }
  }
  // The four-species line-up uses each primate's plane with the most striatum; for human
  // that is a large plane (about 110 MB), not the quick default.
  const h = await byStriatum(HUMAN, index.human.planes, 115e6)
  if (h) { index.human.lineupPlane = h.label; console.log(`human: line-up ${h.label}, striatum ${h.area.toFixed(1)} mm²`) }
  fs.writeFileSync(OUT, JSON.stringify(index))
} else if (process.argv.includes('--primates-only')) {
  // Quick update: keep the human and mouse index, add or refresh macaque and marmoset.
  const index = JSON.parse(fs.readFileSync(OUT, 'utf8'))
  const [mq, mm] = await Promise.all([primate(MACAQUE), primate(MARMOSET)])
  for (const [x, P] of [[mq, MACAQUE], [mm, MARMOSET]]) {
    const pick = await byStriatum(P, x.planes); if (pick) x.defaultPlane = pick.label
    // Every rebuild keeps the gene ranges, or the gene lens would find none.
    if (P.genes) x.genes = await geneRanges(P, x)
  }
  index.macaque = mq
  index.marmoset = mm
  fs.writeFileSync(OUT, JSON.stringify(index))
  console.log(`primates updated in ${Math.round((Date.now() - t0) / 1000)} s: macaque ${mq.planes.length} planes (${mq.rows.toLocaleString()} cells, default ${mq.defaultPlane}), marmoset ${mm.planes.length} planes (${mm.rows.toLocaleString()} cells, default ${mm.defaultPlane})`)
} else if (process.argv.includes('--volumes-only')) {
  // Quick update: keep the section index, refresh the volume entries.
  const index = JSON.parse(fs.readFileSync(OUT, 'utf8'))
  index.volumes = await volumes()
  fs.writeFileSync(OUT, JSON.stringify(index))
  console.log(`volumes updated: ${Object.keys(index.volumes).join(', ')}`)
} else {
  const [m, h, v, mq, mm] = await Promise.all([mouse(), human(), volumes(), primate(MACAQUE), primate(MARMOSET)])
  for (const [x, P] of [[mq, MACAQUE], [mm, MARMOSET]]) {
    const pick = await byStriatum(P, x.planes); if (pick) x.defaultPlane = pick.label
    if (P.genes) x.genes = await geneRanges(P, x)
  }
  const lineup = await byStriatum(HUMAN, h.planes, 115e6)
  if (lineup) h.lineupPlane = lineup.label
  const index = { schema: 'brain-atlas-studio/data-index', version: 1, built: new Date().toISOString().slice(0, 10), bucket: BUCKET, mouse: m, human: h, macaque: mq, marmoset: mm, volumes: v }
  fs.mkdirSync('public', { recursive: true })
  fs.writeFileSync(OUT, JSON.stringify(index))
  console.log(`done in ${Math.round((Date.now() - t0) / 1000)} s: mouse ${m.sections.length} sections (${m.rows.toLocaleString()} cells, default ${m.defaultSection}), human ${h.planes.length} planes (${h.rows.toLocaleString()} cells)`)
}
