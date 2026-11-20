// The data index: byte positions of each section's rows in the big tables,
// built by scripts/build-index.mjs. It holds no cell data. The app fetches
// only the bytes a view needs, straight from the Allen Brain Cell Atlas.

export interface FileRef { path: string; size: number; etag: string }
export type Range = [number, number]

export interface MouseSectionEntry {
  label: string
  rows: number
  ccfRows: number
  z: number
  striatum: number
  ranges: { cells: Range; ccf: Range | null }
}
export interface HumanBlock { rows: number; typed: number; ranges: { slab: Range; mmc: Range | null; genes?: Range } }
export interface HumanPlaneEntry { label: string; rows: number; blocks: HumanBlock[] }

export interface PrimateIndex {
  dataset: string
  files: { slab: FileRef; mmc: FileRef }
  header: { slab: string; mmc: string }
  rows: number
  withoutType: number
  planes: HumanPlaneEntry[]
  defaultPlane: string
  /** A few genes per cell (macaque and marmoset), in the slab table's row order; each block has its range. */
  genes?: { file: FileRef; header: string }
  /** The plane with the most striatum under 115 MB, for the four-species line-up (human only; the others' default is that plane). */
  lineupPlane?: string
}

export interface DataIndex {
  schema: 'brain-atlas-studio/data-index'
  version: 1
  built: string
  bucket: string
  mouse: {
    dataset: string
    files: { cells: FileRef; ccf: FileRef }
    taxonomy: string
    header: { cells: string; ccf: string }
    rows: number
    withoutRegion: number
    sections: MouseSectionEntry[]
    defaultSection: string
  }
  human: PrimateIndex
  /** Macaque (MERSCOPE) and marmoset (Xenium) planes, in the same form. */
  macaque?: PrimateIndex
  marmoset?: PrimateIndex
  /** Whole files read in the browser: the atlas annotation volume for the 3D views. */
  volumes?: { ccf: FileRef }
}

/** A section's number from its label, such as 54 for "Zhuang-ABCA-1.054". */
export const sectionNumber = (label: string) => Number(/(\d+)$/.exec(label)?.[1] ?? NaN)

export function checkIndex(raw: unknown): DataIndex {
  const d = raw as Partial<DataIndex> | null
  if (!d || d.schema !== 'brain-atlas-studio/data-index') throw new Error('The data index file is not recognised.')
  if (d.version !== 1) throw new Error(`The data index is version ${String(d.version)}; this app reads version 1.`)
  if (!d.mouse?.sections?.length || !d.human?.planes?.length) throw new Error('The data index lists no sections.')
  // Front to back by section number: it follows the atlas position for every
  // registered section, and also places the unregistered ones (001–009 and
  // 142–150), whose z is only a placeholder.
  if (d.mouse.sections.every(s => Number.isFinite(sectionNumber(s.label)))) d.mouse.sections.sort((a, b) => sectionNumber(a.label) - sectionNumber(b.label))
  return d as DataIndex
}

export function mouseBytes(e: MouseSectionEntry): number {
  return e.ranges.cells[1] - e.ranges.cells[0] + (e.ranges.ccf ? e.ranges.ccf[1] - e.ranges.ccf[0] : 0)
}
export function humanBytes(p: HumanPlaneEntry): number {
  return p.blocks.reduce((a, b) => a + b.ranges.slab[1] - b.ranges.slab[0] + (b.ranges.mmc ? b.ranges.mmc[1] - b.ranges.mmc[0] : 0), 0)
}
