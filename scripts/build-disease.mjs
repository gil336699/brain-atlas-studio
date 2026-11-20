// Build the disease summaries: cell-type counts per sample (Parkinson's) and
// per donor (Alzheimer's), from two Allen Brain Cell Atlas tables too large for
// a browser to read (1.1 GB and 42 MB). The output holds counts only, no cells.
//
// Run with: node scripts/build-disease.mjs   (streams about 1.7 GB once)
// Output:   public/disease-summary.json      (a few tens of KB)
//
// Parkinson's (ASAP-PMDBS, CC BY 4.0): about 3 million nuclei from 9 regions,
// mapped by MapMyCells to the whole human brain taxonomy (Siletti et al. 2023).
// Kept: samples from the substantia nigra and the putamen. Dopamine neurons are
// the cells mapped to the taxonomy's dopaminergic subclusters (Splat_395, whose
// neurotransmitter annotation is "DA VGLUT2"); their aliases are read from the
// taxonomy, not typed in.
//
// Alzheimer's (SEA-AD caudate, CC BY-NC 4.0): about 886,000 nuclei from the head
// of the caudate of 41 donors, with each donor's neuropathology (ADNC, Braak,
// Thal) and continuous pseudo-progression score (CPS). A cell's label ends with
// its barcoded sample, which library.csv maps to the donor.
//
// Each source file's size and ETag are stored, as in the data index.
import fs from 'node:fs'
import { head, lines, splitCSV, table } from './remote.mjs'

const PD = {
  dataset: 'ASAP-PMDBS-10X',
  donors: 'metadata/ASAP-PMDBS-10X/20250331/donor.csv',
  samples: 'metadata/ASAP-PMDBS-10X/20250331/sample.csv',
  // The harmonized cells that passed quality control (2.8 million). The mapping
  // file below also maps the barcodes that did not (6.0 million rows in all), so
  // only mapped cells that are listed here are counted.
  cells: 'metadata/ASAP-PMDBS-10X/20250331/cell_metadata.csv',
  mmc: 'metadata/ASAP-PMDBS-taxonomy/20250331/mmc_results_siletti_whb.csv',
  taxonomy: 'metadata/WHB-taxonomy/20240330/cluster_to_cluster_annotation_membership.csv',
  regions: ['substantia nigra', 'putamen'],
}
// The taxonomy's Miscellaneous supercluster holds four immune clusters (B, T and
// NK cells, monocytes) among its neurons; they are counted apart, as immune cells.
const IMMUNE = /^(Bcell|Tcell|Nkcell|Mono)_\d+$/
const IMMUNE_SUPER = 'Immune cells (lymphocytes, monocytes)'
const AD = {
  dataset: 'SEA-AD-CaH-10X',
  library: 'metadata/SEA-AD-CaH-10X/20260801/library.csv',
  donors: 'metadata/SEA-AD-CaH-10X/20260801/donor.csv',
  disease: 'metadata/SEA-AD-CaH-10X/20260801/disease.csv',
  cells: 'metadata/SEA-AD-CaH-taxonomy/20260711/cell_to_cluster_membership.csv',
  terms: 'metadata/SEA-AD-CaH-taxonomy/20260711/cluster_to_cluster_annotation_membership.csv',
}

const dec = new TextDecoder()
const t0 = Date.now()
const seconds = () => ((Date.now() - t0) / 1000).toFixed(0)

async function parkinsons() {
  const donors = new Map((await table(PD.donors)).map(d => [d.donor_label, d]))
  const samples = new Map()
  for (const s of await table(PD.samples)) if (PD.regions.includes(s.region_of_interest_label)) samples.set(s.sample_label, s)

  // The dopaminergic subclusters, from the taxonomy's neurotransmitter terms.
  const terms = await table(PD.taxonomy)
  const daAliases = new Set(terms.filter(t => t.cluster_annotation_term_set_name === 'neurotransmitter' && /^DA\b/.test(t.cluster_annotation_term_name)).map(t => Number(t.cluster_alias)))
  if (!daAliases.size) throw new Error('No dopaminergic clusters found in the taxonomy')

  // The two tables spell a cell's replicate differently ("_1", "_Rep1",
  // "_rep1"), so cells are matched on barcode, sample and replicate number.
  const keyOf = label => {
    const m = /^([ACGT]+-\d+)_(ASAP_PMBDS_\d+_s\d+)_?(.*)$/.exec(label)
    return m ? { sample: m[2], key: `${m[1]}|${m[2]}|${m[3].replace(/\D/g, '')}` } : null
  }
  const passed = new Set()
  let first = true, qcRows = 0
  for await (const { line } of lines(PD.cells)) {
    const text = dec.decode(line)
    const label = text.slice(0, text.indexOf(','))
    if (first) { first = false; if (label !== 'cell_label') throw new Error(`Unexpected columns in ${PD.cells}`); continue }
    qcRows++
    const k = keyOf(label)
    if (k && samples.has(k.sample)) passed.add(k.key)
  }
  console.log(`Parkinson's: ${qcRows.toLocaleString()} cells passed quality control, ${passed.size.toLocaleString()} in the kept samples (${seconds()} s)`)

  const supers = [], superIndex = new Map()
  const counts = new Map() // sample -> { n, da, daSure, sup: number[] }
  let rows = 0, unmatched = 0, failedQC = 0
  let cols = null
  for await (const { line } of lines(PD.mmc)) {
    const text = dec.decode(line)
    if (!cols) {
      cols = splitCSV(text)
      if (cols[0] !== 'cell_label' || cols[2] !== 'supercluster_name' || cols[7] !== 'cluster_name' || cols[8] !== 'cluster_bootstrapping_probability' || cols[13] !== 'cluster_alias') throw new Error(`Unexpected columns in ${PD.mmc}: ${cols}`)
      continue
    }
    rows++
    const r = splitCSV(text)
    const k = keyOf(r[0])
    if (!k) { unmatched++; continue }
    const s = k.sample
    if (!samples.has(s)) continue
    if (!passed.has(k.key)) { failedQC++; continue }
    let c = counts.get(s)
    if (!c) counts.set(s, (c = { n: 0, da: 0, daSure: 0, sup: [] }))
    c.n++
    const sup = IMMUNE.test(r[7]) ? IMMUNE_SUPER : r[2]
    let j = superIndex.get(sup)
    if (j === undefined) { j = supers.length; supers.push(sup); superIndex.set(sup, j) }
    c.sup[j] = (c.sup[j] ?? 0) + 1
    if (daAliases.has(Number(r[13]))) {
      c.da++
      // The same cells with a cluster call that held in at least half the bootstrap runs.
      if (Number(r[8]) >= 0.5) c.daSure++
    }
    if (rows % 500000 === 0) console.log(`Parkinson's: ${rows.toLocaleString()} cells read (${seconds()} s)`)
  }

  const out = []
  for (const [id, s] of samples) {
    const c = counts.get(id)
    if (!c) continue
    const d = donors.get(s.donor_label)
    out.push({
      id, donor: s.donor_label, region: s.region_of_interest_label, team: s.source_dataset_label,
      dx: d?.primary_diagnosis ?? 'Unknown', lewy: d?.lewy_body_disease_pathology ?? '', age: d?.age_at_death ?? '', sex: d?.donor_sex ?? '',
      n: c.n, da: c.da, daSure: c.daSure, sup: supers.map((_, k) => c.sup[k] ?? 0),
    })
  }
  out.sort((a, b) => a.region.localeCompare(b.region) || a.id.localeCompare(b.id))
  const counted = out.reduce((a, x) => a + x.n, 0)
  console.log(`Parkinson's: ${rows.toLocaleString()} mapped rows; in the kept samples ${counted.toLocaleString()} QC'd cells counted, ${failedQC.toLocaleString()} rows that failed QC left out; ${unmatched} labels without a sample (${seconds()} s)`)
  if (counted !== passed.size) throw new Error(`${passed.size - counted} QC'd cells have no mapping`)
  return {
    dataset: PD.dataset,
    files: await Promise.all([PD.donors, PD.samples, PD.cells, PD.mmc, PD.taxonomy].map(head)),
    dopamineAliases: [...daAliases].sort((a, b) => a - b),
    superclusters: supers,
    samples: out,
  }
}

async function alzheimers() {
  const lib = await table(AD.library)
  const sampleDonor = new Map()
  for (const l of lib) {
    const was = sampleDonor.get(l.barcoded_cell_sample_label)
    if (was && was !== l.donor_label) throw new Error(`Sample ${l.barcoded_cell_sample_label} maps to two donors`)
    sampleDonor.set(l.barcoded_cell_sample_label, l.donor_label)
  }
  const donorInfo = new Map((await table(AD.donors)).map(d => [d.donor_label, d]))
  const disease = new Map((await table(AD.disease)).map(d => [d.donor_label, d]))

  // Supertype (cluster) -> subclass and neighborhood.
  const terms = await table(AD.terms)
  const types = new Map() // alias -> { supertype, subclass, neighborhood }
  for (const t of terms) {
    const a = Number(t.cluster_alias)
    const e = types.get(a) ?? types.set(a, {}).get(a)
    if (t.cluster_annotation_term_set_name === 'Supertype') e.supertype = t.cluster_annotation_term_name.trim()
    if (t.cluster_annotation_term_set_name === 'Subclass') e.subclass = t.cluster_annotation_term_name.trim()
    if (t.cluster_annotation_term_set_name === 'Neighborhood') e.neighborhood = t.cluster_annotation_term_name.trim()
  }
  const aliases = [...types.keys()].sort((a, b) => a - b)
  const col = new Map(aliases.map((a, i) => [a, i]))

  const counts = new Map() // donor -> number[] by supertype
  let rows = 0, noDonor = 0, noType = 0
  let cols = null
  for await (const { line } of lines(AD.cells)) {
    const text = dec.decode(line)
    if (!cols) {
      cols = text.split(',')
      if (cols[0] !== 'cell_label' || cols[1] !== 'cluster_alias') throw new Error(`Unexpected columns in ${AD.cells}: ${cols}`)
      continue
    }
    rows++
    const [cell, alias] = text.split(',')
    const donor = sampleDonor.get(cell.slice(cell.indexOf('-') + 1))
    if (!donor) { noDonor++; continue }
    const k = col.get(Number(alias))
    if (k === undefined) { noType++; continue }
    const c = counts.get(donor) ?? counts.set(donor, new Array(aliases.length).fill(0)).get(donor)
    c[k]++
  }

  const donors = [...counts].map(([id, c]) => {
    const p = disease.get(id) ?? {}, d = donorInfo.get(id) ?? {}
    return {
      id, adnc: p['Overall AD neuropathological Change'] ?? '', braak: p.Braak ?? '', thal: p.Thal ?? '',
      cps: p.CPS === '' || p.CPS === undefined ? null : Number(p.CPS), cognition: p['Cognitive Status'] ?? '',
      age: d.donor_age ?? '', sex: d.donor_sex ?? '', n: c.reduce((a, v) => a + v, 0), counts: c,
    }
  }).sort((a, b) => (a.cps ?? -1) - (b.cps ?? -1) || a.id.localeCompare(b.id))
  console.log(`Alzheimer's: ${rows.toLocaleString()} cells, ${donors.length} donors, ${noDonor} without a donor, ${noType} without a type (${seconds()} s)`)
  return {
    dataset: AD.dataset,
    files: await Promise.all([AD.library, AD.donors, AD.disease, AD.cells, AD.terms].map(head)),
    // Every type carries all three names, empty where the taxonomy has none.
    types: aliases.map(a => ({ supertype: '', subclass: '', neighborhood: '', ...types.get(a) })),
    donors,
  }
}

const OUT = 'public/disease-summary.json'
const [ad, pd] = [await alzheimers(), await parkinsons()]
const summary = { schema: 'brain-atlas-studio/disease-summary', version: 1, built: new Date().toISOString().slice(0, 10), parkinsons: pd, alzheimers: ad }
fs.writeFileSync(OUT, JSON.stringify(summary))
console.log(`Wrote ${OUT}: ${(fs.statSync(OUT).size / 1024).toFixed(1)} KB in ${seconds()} s`)
