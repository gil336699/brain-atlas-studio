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
  species: 'mouse' | 'human'
  release: string
  license: LicenseKind
  licenseLabel: string
  /** One plain sentence on what the license allows. */
  licenseNote: string
  credit: string
  citation: string
  source: string
}

export type DatasetId =
  | 'zhuang-abca-1'
  | 'zhuang-abca-1-ccf'
  | 'wmb-taxonomy'
  | 'allen-ccf-2020'
  | 'hmba-bg-merscope-human'
  | 'hmba-bg-taxonomy'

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
    title: 'Allen Mouse Brain Common Coordinate Framework (region names)',
    short: 'Mouse region names',
    species: 'mouse',
    release: '2023-06-30',
    license: 'allen-terms',
    credit: 'Allen Institute for Brain Science',
    citation: 'Wang Q, Ding SL, Li Y, et al. The Allen Mouse Brain Common Coordinate Framework: A 3D Reference Atlas. Cell 181, 936–953.e20 (2020).',
    source: 'https://alleninstitute.github.io/abc_atlas_access/descriptions/Allen-CCF-2020.html',
  }),
  'hmba-bg-merscope-human': entry('hmba-bg-merscope-human', {
    title: 'Human basal ganglia MERSCOPE (BICAN Human and Mammalian Brain Atlas)',
    short: 'Human cells and outlines',
    species: 'human',
    // Cell tables and region outlines come from two releases of the dataset.
    release: '2026-11-01 (cells), 2025-06-30 (outlines)',
    license: 'cc-by-nc',
    credit: 'Allen Institute for Brain Science, BICAN Human and Mammalian Brain Atlas',
    citation: HEWITT_2026,
    source: 'https://alleninstitute.github.io/abc_atlas_access/descriptions/HMBA-Spatial-BG.html',
  }),
  'hmba-bg-taxonomy': entry('hmba-bg-taxonomy', {
    title: 'Basal ganglia cross-species taxonomy (cell-type names)',
    short: 'Human cell-type names',
    species: 'human',
    release: '2026-10-31',
    license: 'cc-by-nc',
    credit: 'Allen Institute for Brain Science, BICAN Human and Mammalian Brain Atlas',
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
