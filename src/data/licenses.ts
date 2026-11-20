// The license registry. Every dataset the app can show is described here with
// its license, credit, citation, release and source. The type makes each field
// required, and a test checks that every dataset a view uses is listed, so no
// data can appear without its license and credit (Gil's rule). Each license
// was checked against the dataset's own page on 2026-11-19.

export type LicenseKind = 'cc-by' | 'cc-by-nc' | 'allen-terms' | 'not-confirmed'

export interface DatasetInfo {
  id: DatasetId
  title: string
  /** A few words for badges, such as "Mouse cells". */
  short: string
  species: 'mouse' | 'human' | 'macaque' | 'marmoset'
  release: string
  license: LicenseKind
  licenseLabel: string
  /** One plain sentence on what the license allows. */
  licenseNote: string
  credit: string
  citation: string
  /** A short citation with its DOI, for title blocks. */
  cite: string
  source: string
}

export type DatasetId =
  | 'zhuang-abca-1'
  | 'zhuang-abca-1-ccf'
  | 'wmb-taxonomy'
  | 'allen-ccf-2020'
  | 'allen-ccf-2020-volume'
  | 'allen-cell-types-human'
  | 'allen-cell-types-mouse'
  | 'hmba-bg-merscope-human'
  | 'hmba-bg-taxonomy'
  | 'asap-pmdbs'
  | 'whb-taxonomy'
  | 'seaad-cah'
  | 'zeng-aging-mouse'
  | 'dev-mouse-vis-cortex'
  | 'hmba-bg-merscope-macaque'
  | 'hmba-bg-xenium-marmoset'

const NOTE: Record<LicenseKind, string> = {
  'cc-by': 'Free to reuse, also commercially, with credit.',
  'cc-by-nc': 'Free to reuse with credit, for non-commercial use only.',
  'allen-terms': 'Free for research and other non-commercial use, with citation (Allen Institute terms of use).',
  'not-confirmed': 'License not confirmed. Check the source before reuse.',
}
const LABEL: Record<LicenseKind, string> = {
  'cc-by': 'CC BY 4.0',
  'cc-by-nc': 'CC BY-NC 4.0',
  'allen-terms': 'Allen terms of use',
  'not-confirmed': 'License not confirmed',
}

function entry(id: DatasetId, e: Omit<DatasetInfo, 'id' | 'licenseLabel' | 'licenseNote'>): DatasetInfo {
  return { id, ...e, licenseLabel: LABEL[e.license], licenseNote: NOTE[e.license] }
}

const ZHANG_2023 = 'Zhang M, Pan X, Jung W, et al. Molecularly defined and spatially resolved cell atlas of the whole mouse brain. Nature 624, 343–354 (2023).'
const HEWITT_2026 = 'Hewitt MN, Turner MA, Johansen N, et al. Spatial transcriptomics reveals molecular organization of human and nonhuman primate basal ganglia. Cell 189, 7330–7349.e9 (2026). doi:10.1016/j.cell.2026.10.023'
const JOHANSEN_2026 = 'Johansen NJ, Fu Y, Schmitz M, et al. Cross-species multiomic atlas of the primate basal ganglia. Cell 189, 7309–7329.e13 (2026). doi:10.1016/j.cell.2026.10.012'

export const DATASETS: Record<DatasetId, DatasetInfo> = {
  'zhuang-abca-1': entry('zhuang-abca-1', {
    cite: 'Zhang et al., Nature 2023, doi:10.1038/s41586-023-06808-9',
    title: 'Whole mouse brain MERFISH, animal 1 (Zhuang lab)',
    short: 'Mouse cells',
    species: 'mouse',
    release: '2024-11-15',
    license: 'cc-by',
    credit: 'Zhuang lab (Harvard University) and the Allen Institute for Brain Science',
    citation: ZHANG_2023,
    source: 'https://alleninstitute.github.io/abc_atlas_access/descriptions/Zhuang-ABCA-1.html',
  }),
  'zhuang-abca-1-ccf': entry('zhuang-abca-1-ccf', {
    cite: 'Zhang et al., Nature 2023, doi:10.1038/s41586-023-06808-9',
    // Listed on the Zhuang-ABCA-1 page, under its CC BY 4.0 statement.
    title: 'Atlas region of each mouse cell (registration to the Allen CCF)',
    short: 'Mouse cell regions',
    species: 'mouse',
    release: '2023-08-30',
    license: 'cc-by',
    credit: 'Zhuang lab (Harvard University) and the Allen Institute for Brain Science',
    citation: ZHANG_2023,
    source: 'https://alleninstitute.github.io/abc_atlas_access/descriptions/Zhuang-ABCA-1.html',
  }),
  'wmb-taxonomy': entry('wmb-taxonomy', {
    cite: 'Yao et al., Nature 2023, doi:10.1038/s41586-023-06812-z',
    title: 'Whole mouse brain taxonomy (cell-type names)',
    short: 'Mouse cell-type names',
    species: 'mouse',
    release: '2023-12-15',
    license: 'cc-by-nc',
    credit: 'Allen Institute for Brain Science',
    citation: 'Yao Z, van Velthoven CTJ, Kunst M, et al. A high-resolution transcriptomic and spatial atlas of cell types in the whole mouse brain. Nature 624, 317–332 (2023).',
    source: 'https://alleninstitute.github.io/abc_atlas_access/descriptions/WMB-taxonomy.html',
  }),
  'allen-ccf-2020': entry('allen-ccf-2020', {
    cite: 'Wang et al., Cell 2020, doi:10.1016/j.cell.2020.04.007',
    title: 'Allen Mouse Brain Common Coordinate Framework (region names)',
    short: 'Mouse region names',
    species: 'mouse',
    release: '2023-06-30',
    license: 'allen-terms',
    credit: 'Allen Institute for Brain Science',
    citation: 'Wang Q, Ding SL, Li Y, et al. The Allen Mouse Brain Common Coordinate Framework: A 3D Reference Atlas. Cell 181, 936–953.e20 (2020).',
    source: 'https://alleninstitute.github.io/abc_atlas_access/descriptions/Allen-CCF-2020.html',
  }),
  'allen-ccf-2020-volume': entry('allen-ccf-2020-volume', {
    cite: 'Wang et al., Cell 2020, doi:10.1016/j.cell.2020.04.007',
    // The same dataset page and terms as the region names.
    title: 'Allen Mouse Brain Common Coordinate Framework (annotation volume, 10 µm)',
    short: 'Mouse atlas shapes',
    species: 'mouse',
    release: '2023-06-30',
    license: 'allen-terms',
    credit: 'Allen Institute for Brain Science',
    citation: 'Wang Q, Ding SL, Li Y, et al. The Allen Mouse Brain Common Coordinate Framework: A 3D Reference Atlas. Cell 181, 936–953.e20 (2020).',
    source: 'https://alleninstitute.github.io/abc_atlas_access/descriptions/Allen-CCF-2020.html',
  }),
  // The Allen citation policy asks for the database as a dataset, plus the paper
  // that describes the data where there is one (Gouwens 2019 for mouse visual
  // cortex; no paper is confirmed for this 2016 human specimen).
  'allen-cell-types-human': entry('allen-cell-types-human', {
    cite: 'Allen Cell Types Database [dataset], celltypes.brain-map.org',
    title: 'Allen Cell Types Database, human neuron reconstruction',
    short: 'Human neuron shape',
    species: 'human',
    release: 'live from the API, checked 2026-11-20',
    license: 'allen-terms',
    credit: 'Allen Institute for Brain Science',
    citation: 'Allen Institute for Brain Science (2015). Allen Cell Types Database [dataset]. Available from celltypes.brain-map.org.',
    source: 'https://celltypes.brain-map.org/',
  }),
  'allen-cell-types-mouse': entry('allen-cell-types-mouse', {
    cite: 'Allen Cell Types Database [dataset]; Gouwens et al., Nat Neurosci 2019, doi:10.1038/s41593-019-0417-0',
    title: 'Allen Cell Types Database, mouse neuron reconstruction',
    short: 'Mouse neuron shape',
    species: 'mouse',
    release: 'live from the API, checked 2026-11-20',
    license: 'allen-terms',
    credit: 'Allen Institute for Brain Science',
    citation: 'Allen Institute for Brain Science (2015). Allen Cell Types Database [dataset]. Available from celltypes.brain-map.org. Gouwens NW, Sorensen SA, Berg J, et al. Classification of electrophysiological and morphological neuron types in the mouse visual cortex. Nature Neuroscience 22, 1182–1195 (2019).',
    source: 'https://celltypes.brain-map.org/',
  }),
  'asap-pmdbs': entry('asap-pmdbs', {
    cite: 'ASAP CRN Cloud PMDBS scRNAseq Collection v2.0.0, 2024, doi:10.5281/zenodo.14373048',
    title: 'ASAP human postmortem brain sequencing collection (Parkinson’s)',
    short: 'Parkinson’s samples',
    species: 'human',
    release: '2025-03-31 (counted 2026-11-20)',
    license: 'cc-by',
    credit: 'Aligning Science Across Parkinson’s (ASAP) Collaborative Research Network (the nigra samples drawn are from Team Lee), with The Michael J. Fox Foundation and the Allen Institute for Brain Science',
    citation: 'Hafler D, Zhang L, Lee M, et al. ASAP CRN Cloud PMDBS scRNAseq Collection v2.0.0 (2024). doi:10.5281/zenodo.14373048. Part of ASAP CRN Cloud Release v2.0.0, doi:10.5281/zenodo.14270014. Mapped to the whole human brain taxonomy with MapMyCells by the Allen Institute for Brain Science.',
    source: 'https://alleninstitute.github.io/abc_atlas_access/descriptions/ASAP-PMDBS_dataset.html',
  }),
  'whb-taxonomy': entry('whb-taxonomy', {
    cite: 'Siletti et al., Science 2023, doi:10.1126/science.add7046',
    title: 'Whole human brain taxonomy (cell-type names for the Parkinson’s samples)',
    short: 'Human cell-type names',
    species: 'human',
    release: '2024-03-30',
    license: 'cc-by-nc',
    credit: 'Siletti et al. and the Allen Institute for Brain Science',
    citation: 'Siletti K, Hodge R, Mossi Albiach A, et al. Transcriptomic diversity of cell types across the adult human brain. Science 382, eadd7046 (2023).',
    source: 'https://alleninstitute.github.io/abc_atlas_access/descriptions/WHB-taxonomy.html',
  }),
  'seaad-cah': entry('seaad-cah', {
    cite: 'SEA-AD Caudate Nucleus [dataset], 2026; method: Gabitto et al., Nat Neurosci 2024, doi:10.1038/s41593-024-01774-5',
    title: 'SEA-AD caudate nucleus, single nuclei and neuropathology (Alzheimer’s)',
    short: 'Alzheimer’s donors',
    species: 'human',
    release: '2026-08-01 (donors, libraries, pathology), 2026-07-11 (cell types), counted 2026-11-20',
    license: 'cc-by-nc',
    credit: 'Seattle Alzheimer’s Disease Brain Cell Atlas (SEA-AD) consortium: Allen Institute for Brain Science, University of Washington and Kaiser Permanente Washington Health Research Institute',
    citation: 'Allen Institute for Brain Science (2026). SEA-AD Caudate Nucleus [dataset]. Available from brain-map.org/consortia/sea-ad. Pseudo-progression score after Gabitto MI, Travaglini KJ, Rachleff VM, et al. Integrated multimodal cell atlas of Alzheimer’s disease. Nature Neuroscience 27, 2366–2383 (2024).',
    source: 'https://alleninstitute.github.io/abc_atlas_access/descriptions/SEA-AD-CaH-10X.html',
  }),
  'zeng-aging-mouse': entry('zeng-aging-mouse', {
    cite: 'Jin et al., Nature 2025, doi:10.1038/s41586-024-08350-8',
    title: 'Aging mouse brain, single cells from young adult and old mice (Zeng lab)',
    short: 'Aging mouse cells',
    species: 'mouse',
    release: '2025-01-31 (libraries and donors), 2024-11-30 (cell types), counted 2026-11-20',
    license: 'cc-by-nc',
    credit: 'Allen Institute for Brain Science (Hongkui Zeng)',
    citation: 'Jin K, Yao Z, van Velthoven CTJ, et al. Brain-wide cell-type-specific transcriptomic signatures of healthy ageing in mice. Nature 638, 182–196 (2025).',
    source: 'https://alleninstitute.github.io/abc_atlas_access/descriptions/Zeng_Aging_Mouse_dataset.html',
  }),
  'dev-mouse-vis-cortex': entry('dev-mouse-vis-cortex', {
    cite: 'Gao et al., Nature 2025, doi:10.1038/s41586-025-09644-1',
    title: 'Developing mouse visual cortex, single cells from embryo to adult, with its taxonomy',
    short: 'Developing mouse cells',
    species: 'mouse',
    release: '2026-01-31 (libraries and donors), 2026-03-31 (cell types), counted 2026-11-20',
    license: 'cc-by-nc',
    credit: 'Allen Institute for Brain Science',
    citation: 'Gao Y, van Velthoven CTJ, Lee C, et al. Nature 647, 127–142 (2025). doi:10.1038/s41586-025-09644-1. Allen Institute for Brain Science (2026). Developing Mouse Visual Cortex [dataset], Allen Brain Cell Atlas.',
    source: 'https://alleninstitute.github.io/abc_atlas_access/descriptions/Dev-Mouse-Vis-Cortex-dataset.html',
  }),
  'hmba-bg-merscope-macaque': entry('hmba-bg-merscope-macaque', {
    cite: 'Hewitt et al., Cell 2026, doi:10.1016/j.cell.2026.10.023',
    title: 'Macaque basal ganglia MERSCOPE (BICAN Human and Mammalian Brain Atlas)',
    short: 'Macaque cells and outlines',
    species: 'macaque',
    release: '2026-11-01 (cells), 2025-06-30 (outlines)',
    license: 'cc-by-nc',
    credit: 'Allen Institute for Brain Science',
    citation: HEWITT_2026,
    source: 'https://alleninstitute.github.io/abc_atlas_access/descriptions/HMBA-Spatial-BG.html',
  }),
  'hmba-bg-xenium-marmoset': entry('hmba-bg-xenium-marmoset', {
    cite: 'Hewitt et al., Cell 2026, doi:10.1016/j.cell.2026.10.023',
    title: 'Marmoset basal ganglia Xenium (BICAN Human and Mammalian Brain Atlas)',
    short: 'Marmoset cells and outlines',
    species: 'marmoset',
    release: '2026-11-01 (cells), 2025-06-30 (outlines)',
    license: 'cc-by-nc',
    credit: 'Allen Institute for Brain Science',
    citation: HEWITT_2026,
    source: 'https://alleninstitute.github.io/abc_atlas_access/descriptions/HMBA-Spatial-BG.html',
  }),
  'hmba-bg-merscope-human': entry('hmba-bg-merscope-human', {
    cite: 'Hewitt et al., Cell 2026, doi:10.1016/j.cell.2026.10.023',
    title: 'Human basal ganglia MERSCOPE (BICAN Human and Mammalian Brain Atlas)',
    short: 'Human cells and outlines',
    species: 'human',
    // Cell tables and region outlines come from two releases of the dataset.
    release: '2026-11-01 (cells), 2025-06-30 (outlines)',
    license: 'cc-by-nc',
    credit: 'Allen Institute for Brain Science',
    citation: HEWITT_2026,
    source: 'https://alleninstitute.github.io/abc_atlas_access/descriptions/HMBA-Spatial-BG.html',
  }),
  'hmba-bg-taxonomy': entry('hmba-bg-taxonomy', {
    cite: 'Johansen et al., Cell 2026, doi:10.1016/j.cell.2026.10.012',
    title: 'Basal ganglia cross-species taxonomy (cell-type names)',
    short: 'Cross-species cell-type names',
    species: 'human',
    release: '2026-10-31',
    license: 'cc-by-nc',
    credit: 'Allen Institute for Brain Science',
    citation: JOHANSEN_2026,
    source: 'https://alleninstitute.github.io/abc_atlas_access/descriptions/HMBA-BG-taxonomy.html',
  }),
}

/** The datasets each species' section view draws from. */
export const SECTION_DATASETS: Record<'mouse' | 'human', DatasetId[]> = {
  mouse: ['zhuang-abca-1', 'zhuang-abca-1-ccf', 'wmb-taxonomy', 'allen-ccf-2020'],
  human: ['hmba-bg-merscope-human', 'hmba-bg-taxonomy'],
}

/** Strictest first: unknown terms, then custom non-commercial terms, then CC. */
const RANK: LicenseKind[] = ['not-confirmed', 'allen-terms', 'cc-by-nc', 'cc-by']
/** The strictest license among datasets, for the short badge on a pane. */
export function strictest(ids: DatasetId[]): LicenseKind {
  const kinds = new Set(ids.map(id => DATASETS[id].license))
  return RANK.find(k => kinds.has(k)) ?? 'cc-by'
}
export { LABEL as LICENSE_LABEL, NOTE as LICENSE_NOTE }
