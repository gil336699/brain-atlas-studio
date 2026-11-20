// Build the summaries over time: cell-type counts per donor for the aging
// mouse striatum (Zeng aging mouse, CC BY-NC 4.0) and for the developing
// mouse visual cortex (CC BY-NC 4.0), from tables too large for a browser.
// The output holds counts only, no cells.
//
// Run with: node scripts/build-time.mjs   (streams about 200 MB once)
// Output:   public/time-summary.json      (a few tens of KB)
//
// Some libraries were sorted for neurons (Snap25-positive or RFP-positive),
// which sets the share of neurons by design. Development counts only the
// libraries that sampled every cell. Aging keeps the two kinds apart: the
// sorted libraries give the mix within neurons, the unsorted ones the mix of
// the other cells (whole-cell dissociation recovers few neurons from old
// brains, so the unsorted libraries cannot give the share of neurons). A
// cell's label ends with its barcoded sample, which library.csv maps to the
// library's region, sampling and donor.
import fs from 'node:fs'
import { head, lines, table } from './remote.mjs'

const AGING = {
  dataset: 'Zeng-Aging-Mouse-10Xv3',
  library: 'metadata/Zeng-Aging-Mouse-10Xv3/20250131/library.csv',
  donors: 'metadata/Zeng-Aging-Mouse-10Xv3/20250131/donor.csv',
  cells: 'metadata/Zeng-Aging-Mouse-WMB-taxonomy/20241130/cell_cluster_mapping_annotations.csv',
}
const DEV = {
  dataset: 'Developing-Mouse-Vis-Cortex-10X',
  library: 'metadata/Developing-Mouse-Vis-Cortex-10X/20260131/library.csv',
  donors: 'metadata/Developing-Mouse-Vis-Cortex-10X/20260131/donor.csv',
  cells: 'metadata/Developing-Mouse-Vis-Cortex-taxonomy/20260331/cell_to_cluster_membership.csv',
  terms: 'metadata/Developing-Mouse-Vis-Cortex-taxonomy/20260331/cluster_to_cluster_annotation_membership.csv',
}

const dec = new TextDecoder()
const t0 = Date.now()
const seconds = () => ((Date.now() - t0) / 1000).toFixed(0)
const tally = (rows, key) => rows.reduce((o, r) => ((o[r[key]] = (o[r[key]] ?? 0) + 1), o), {})

async function aging() {
  const libs = await table(AGING.library)
  console.log('Aging libraries by sampling:', JSON.stringify(tally(libs, 'population_sampling')))
  // Striatum (dorsal and ventral), every cell sampled.
  const keep = new Map()
  for (const l of libs) if (/^STR - STR[dv]$/.test(l.region_of_interest_label) && (l.population_sampling === 'unbiased' || l.population_sampling === 'Snap25+ neurons')) keep.set(l.barcoded_cell_sample_label, { donor: l.donor_label, region: l.region_of_interest_label, sampling: l.population_sampling === 'unbiased' ? 'all' : 'neurons' })
  const donors = new Map((await table(AGING.donors)).map(d => [d.donor_label, d]))
  const subclasses = [], idx = new Map(), counts = new Map()
  let rows = 0, kept = 0, cols = null
  for await (const { line } of lines(AGING.cells)) {
    const text = dec.decode(line)
    if (!cols) { cols = text.split(','); if (cols[0] !== 'cell_label' || cols[7] !== 'subclass_name') throw new Error(`Unexpected columns in ${AGING.cells}: ${cols}`); continue }
    rows++
    const f = text.split(',')
    const lib = keep.get(f[0].slice(f[0].indexOf('-') + 1))
    if (!lib) continue
    kept++
    let k = idx.get(f[7])
    if (k === undefined) { k = subclasses.length; subclasses.push(f[7]); idx.set(f[7], k) }
    const key = `${lib.donor}|${lib.region}|${lib.sampling}`
    const c = counts.get(key) ?? counts.set(key, []).get(key)
    c[k] = (c[k] ?? 0) + 1
  }
  const out = [...counts].map(([key, c]) => {
    const [donor, region, sampling] = key.split('|'), d = donors.get(donor) ?? {}
    return { donor, region, sampling, age: d.donor_age ?? '', ageGroup: d.donor_age_category ?? '', sex: d.donor_sex ?? '', n: c.reduce((a, v) => a + (v ?? 0), 0), counts: subclasses.map((_, k) => c[k] ?? 0) }
  }).sort((a, b) => a.sampling.localeCompare(b.sampling) || a.ageGroup.localeCompare(b.ageGroup) || a.donor.localeCompare(b.donor) || a.region.localeCompare(b.region))
  console.log(`Aging: ${rows.toLocaleString()} mapped cells, ${kept.toLocaleString()} in striatum libraries, ${out.length} donor-region-sampling samples (${seconds()} s)`)
  return { dataset: AGING.dataset, files: await Promise.all([AGING.library, AGING.donors, AGING.cells].map(head)), subclasses, samples: out }
}

async function development() {
  const libs = await table(DEV.library)
  console.log('Development libraries by enrichment:', JSON.stringify(tally(libs, 'enrichment_population')))
  const keep = new Map(), dissected = new Map() // donor -> region names of its unsorted libraries
  for (const l of libs) if (l.enrichment_population === 'No FACS') {
    keep.set(l.barcoded_cell_sample_label, l.donor_label)
    const r = dissected.get(l.donor_label) ?? dissected.set(l.donor_label, new Set()).get(l.donor_label)
    r.add(l.region_of_interest_name || l.region_of_interest_label)
  }
  const donors = new Map((await table(DEV.donors)).map(d => [d.donor_label, d]))
  const terms = await table(DEV.terms)
  const typeOf = new Map() // alias -> { class, subclass }
  for (const t of terms) {
    const e = typeOf.get(t.cluster_alias) ?? typeOf.set(t.cluster_alias, {}).get(t.cluster_alias)
    e[t.cluster_annotation_term_set_name] = t.cluster_annotation_term_name.trim()
  }
  const subclasses = [], idx = new Map(), counts = new Map()
  let rows = 0, kept = 0, cols = null
  for await (const { line } of lines(DEV.cells)) {
    const text = dec.decode(line)
    if (!cols) { cols = text.split(','); if (cols[0] !== 'cell_label' || cols[1] !== 'cluster_alias') throw new Error(`Unexpected columns in ${DEV.cells}: ${cols}`); continue }
    rows++
    const [cell, alias] = text.split(',')
    const donor = keep.get(cell.slice(cell.indexOf('-') + 1))
    if (!donor) continue
    const t = typeOf.get(alias)
    if (!t?.subclass) continue
    kept++
    const name = `${t.class}|${t.subclass}`
    let k = idx.get(name)
    if (k === undefined) { k = subclasses.length; subclasses.push({ class: t.class, subclass: t.subclass }); idx.set(name, k) }
    const c = counts.get(donor) ?? counts.set(donor, []).get(donor)
    c[k] = (c[k] ?? 0) + 1
  }
  const out = [...counts].map(([donor, c]) => {
    const d = donors.get(donor) ?? {}
    // Days from conception, so embryonic and postnatal ages sort on one axis (mouse gestation about 19 days).
    const v = Number(d.donor_age_value), fromConception = d.donor_age_reference_point === 'conception' ? v : v + 19
    return { donor, age: d.donor_age ?? '', ageBin: d.age_bin ?? '', days: fromConception, dissection: [...(dissected.get(donor) ?? [])].sort().join(' and '), n: c.reduce((a, x) => a + (x ?? 0), 0), counts: subclasses.map((_, k) => c[k] ?? 0) }
  }).sort((a, b) => a.days - b.days || a.donor.localeCompare(b.donor))
  console.log(`Development: ${rows.toLocaleString()} cells, ${kept.toLocaleString()} in unsorted libraries, ${out.length} donors (${seconds()} s)`)
  return { dataset: DEV.dataset, files: await Promise.all([DEV.library, DEV.donors, DEV.cells, DEV.terms].map(head)), subclasses, donors: out }
}

const OUT = 'public/time-summary.json'
const [a, d] = [await aging(), await development()]
fs.writeFileSync(OUT, JSON.stringify({ schema: 'brain-atlas-studio/time-summary', version: 1, built: new Date().toISOString().slice(0, 10), aging: a, development: d }))
console.log(`Wrote ${OUT}: ${(fs.statSync(OUT).size / 1024).toFixed(1)} KB in ${seconds()} s`)
