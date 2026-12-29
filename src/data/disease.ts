// The disease summaries: cell-type counts per sample (Parkinson's, ASAP) and
// per donor (Alzheimer's, SEA-AD caudate), built by scripts/build-disease.mjs
// from tables too large to read in a browser. They hold counts, no cells.
import type { FileRef } from './dataIndex'
import { APP_FILES, reach } from './net'

export interface PdSample {
  id: string
  donor: string
  region: string
  /** The ASAP team (study) that collected the sample. */
  team: string
  dx: string
  /** The donor's Lewy body pathology, as the donor table records it. */
  lewy?: string
  age: string
  sex: string
  /** Nuclei in the sample. */
  n: number
  /** Nuclei mapped to the dopamine-neuron types, and those whose call held in at least half the bootstrap runs. */
  da: number
  daSure: number
  /** Nuclei per supercluster, in the order of `superclusters`. */
  sup: number[]
}
export interface AdType { supertype: string; subclass: string; neighborhood: string }
export interface AdDonor {
  id: string
  adnc: string
  braak: string
  thal: string
  /** Continuous pseudo-progression score, 0 to 1. */
  cps: number | null
  cognition: string
  age: string
  sex: string
  n: number
  /** Nuclei per supertype, in the order of `types`. */
  counts: number[]
}
export interface DiseaseSummary {
  schema: 'brain-atlas-studio/disease-summary'
  version: 1
  built: string
  parkinsons: { dataset: string; files: FileRef[]; dopamineAliases: number[]; superclusters: string[]; samples: PdSample[] }
  alzheimers: { dataset: string; files: FileRef[]; types: AdType[]; donors: AdDonor[] }
}

export function checkDisease(raw: unknown): DiseaseSummary {
  const d = raw as Partial<DiseaseSummary> | null
  if (!d || d.schema !== 'brain-atlas-studio/disease-summary') throw new Error('The disease summary file is not recognised.')
  if (d.version !== 1) throw new Error(`The disease summary is version ${String(d.version)}; this app reads version 1.`)
  if (!d.parkinsons?.samples?.length || !d.alzheimers?.donors?.length) throw new Error('The disease summary lists no samples.')
  return d as DiseaseSummary
}

export async function loadDisease(signal?: AbortSignal): Promise<DiseaseSummary> {
  const r = await reach('./disease-summary.json', { signal }, APP_FILES)
  if (!r.ok) throw new Error(`The disease summary could not be read (${r.status}).`)
  return checkDisease(await r.json())
}

/** Diagnosis groups for the Parkinson's samples, in the order they are drawn. */
export type PdGroup = 'control' | 'prodromal' | 'pd'
export const PD_GROUPS: { key: PdGroup; label: string; dx: string[] }[] = [
  { key: 'control', label: 'No PD diagnosis', dx: ['Healthy Control', 'No PD nor other neurological disorder'] },
  { key: 'prodromal', label: 'Prodromal', dx: ['Prodromal motor Parkinson’s disease', "Prodromal motor Parkinson's disease"] },
  { key: 'pd', label: 'Parkinson’s', dx: ['Idiopathic Parkinson’s disease', "Idiopathic Parkinson's disease", 'Parkinson’s disease', "Parkinson's disease"] },
]
export const pdGroupOf = (dx: string): PdGroup | null => PD_GROUPS.find(g => g.dx.includes(dx))?.key ?? null
