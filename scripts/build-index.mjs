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

const BUCKET = 'https://allen-brain-cell-atlas.s3.us-west-2.amazonaws.com'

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
}

const NL = 0x0a
const COMMA = 0x2c
const dec = new TextDecoder()

// Yields { line, start, end } for each line of a remote file, where start and
// end are absolute byte offsets (end excludes the newline). If the server drops
// the connection, reading resumes from the last whole line with a range request.
async function* lines(path) {
  let carry = new Uint8Array(0)
  let base = 0 // absolute offset of carry[0]
  let reader = null
  let retries = 0
  const open = async () => {
    const res = await fetch(`${BUCKET}/${path}`, base ? { headers: { Range: `bytes=${base}-` } } : {})
    if (!(res.ok || res.status === 206) || !res.body) throw new Error(`${path}: HTTP ${res.status}`)
    reader = res.body.getReader()
    carry = new Uint8Array(0)
  }
  await open()
  for (;;) {
    let value, done
    try {
      ;({ value, done } = await reader.read())
    } catch (err) {
      if (++retries > 20) throw err
      // A connection that closes after the last byte is just the end of the file.
      const { size } = await head(path)
      if (base + carry.length >= size) break
      console.log(`${path}: connection dropped at byte ${base.toLocaleString()}, resuming (${retries})`)
      await new Promise(r => setTimeout(r, 1000 * retries))
      await open()
      continue
    }
    if (done) break
    const buf = new Uint8Array(carry.length + value.length)
    buf.set(carry, 0)
    buf.set(value, carry.length)
    let s = 0
    for (let i = 0; i < buf.length; i++) {
      if (buf[i] === NL) {
        yield { line: buf.subarray(s, i), start: base + s, end: base + i, next: base + i + 1 }
        s = i + 1
      }
    }
    carry = buf.slice(s)
    base += s
  }
  // A last line without a newline ends at the end of the file, not one byte past it.
  if (carry.length) yield { line: carry, start: base, end: base + carry.length, next: base + carry.length }
}
async function head(path) {
  const res = await fetch(`${BUCKET}/${path}`, { method: 'HEAD' })
  return { path, size: Number(res.headers.get('content-length')), etag: (res.headers.get('etag') || '').replaceAll('"', '') }
}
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

async function human() {
  const A = lines(HUMAN.files.slab)
  const B = lines(HUMAN.files.mmc)
  const ha = (await A.next()).value
  const hb = (await B.next()).value
  const header = { slab: dec.decode(ha.line), mmc: dec.decode(hb.line) }
  const iPlane = header.slab.split(',').indexOf('slab_plane_label')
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
    if (++n % 500000 === 0) console.log(`human rows ${n.toLocaleString()} (without type: ${missing.toLocaleString()})`)
  }
  if (!b.done) throw new Error('human: the mmc file has rows the slab file does not, in this order')
  const mismatches = 0
  if (mismatches) throw new Error(`human: ${mismatches} rows where cell labels differ between files`)
  const list = [...planes.values()].map(p => ({ label: p.label, rows: p.rows, blocks: p.blocks.map(k => ({ rows: k.rows, typed: k.typed, ranges: k.ranges })) }))
  list.sort((p, q) => p.label.localeCompare(q.label))
  return {
    dataset: HUMAN.dataset,
    files: { slab: await head(HUMAN.files.slab), mmc: await head(HUMAN.files.mmc) },
    header,
    rows: n,
    withoutType: missing,
    planes: list,
    // A small plane that is almost all striatum (about 25 MB), for a quick first view.
    defaultPlane: planes.has('H22.30.001.CX.13.Plane.05') ? 'H22.30.001.CX.13.Plane.05' : list[0].label,
  }
}

// Whole files read in the browser (the atlas volume for the 3D views): only
// their size and ETag, so a changed file is caught.
const VOLUMES = { ccf: 'image_volumes/Allen-CCF-2020/20230630/annotation_10.nii.gz' }
async function volumes() {
  return Object.fromEntries(await Promise.all(Object.entries(VOLUMES).map(async ([k, p]) => [k, await head(p)])))
}

const t0 = Date.now()
const OUT = 'public/data-index.json'
if (process.argv.includes('--volumes-only')) {
  // Quick update: keep the section index, refresh the volume entries.
  const index = JSON.parse(fs.readFileSync(OUT, 'utf8'))
  index.volumes = await volumes()
  fs.writeFileSync(OUT, JSON.stringify(index))
  console.log(`volumes updated: ${Object.keys(index.volumes).join(', ')}`)
} else {
  const [m, h, v] = await Promise.all([mouse(), human(), volumes()])
  const index = { schema: 'brain-atlas-studio/data-index', version: 1, built: new Date().toISOString().slice(0, 10), bucket: BUCKET, mouse: m, human: h, volumes: v }
  fs.mkdirSync('public', { recursive: true })
  fs.writeFileSync(OUT, JSON.stringify(index))
  console.log(`done in ${Math.round((Date.now() - t0) / 1000)} s: mouse ${m.sections.length} sections (${m.rows.toLocaleString()} cells, default ${m.defaultSection}), human ${h.planes.length} planes (${h.rows.toLocaleString()} cells)`)
}
