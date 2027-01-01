// What a loaded section looks like, for either species. Everything here is
// plain data (typed arrays and numbers) so it can move from the worker to the
// page without copying.
import type { DatasetId } from './licenses'

export type Species = 'mouse' | 'human'
/** Every species a section can come from: the two of the paired views, and two more primates. */
export type AnySpecies = Species | 'macaque' | 'marmoset'
export type LineClass = 'outline' | 'division' | 'structure' | 'ventricle' | 'region'

export interface SectionLine { cls: LineClass; pts: Float32Array; closed: boolean }
export interface SectionTag { text: string; x: number; y: number }

export interface SectionData {
  species: AnySpecies
  /** Expression of a few genes per cell, in cell order, when the plane was loaded with them. */
  genes?: { names: string[]; values: Float32Array[] }
  label: string
  /** A short human title, such as "Section 59 of 147, 5.2 mm". */
  title: string
  n: number
  /** Cell positions in mm, y pointing down. */
  x: Float32Array
  y: Float32Array
  /** Index into GROUPS. */
  group: Uint8Array
  /** Mapping confidence, 0 to 100. */
  conf: Uint8Array
  subclassIndex: Uint16Array
  subclasses: string[]
  bbox: [number, number, number, number]
  lines: SectionLine[]
  tags: SectionTag[]
  midline: number | null
  /** Cells per group inside the striatum, for the cell-mix numbers. */
  composition: number[]
  /** 1 for each cell in the striatum (mouse: caudoputamen and accumbens; human: the published striatum outline). */
  striatal?: Uint8Array
  /** Mouse: for each cell, 1 + the index in `tags` of the labelled region it lies in; 0 for none. */
  tagOf?: Uint8Array
  /** Mouse: 1 for each cell in the olfactory tubercle. */
  tubercle?: Uint8Array
  datasets: DatasetId[]
  bytes: number
  fromCache: boolean
  ms: number
}
