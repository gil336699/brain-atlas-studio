// The summaries over time: cell-type counts per sample for the aging mouse
// striatum and per donor for the developing mouse visual cortex, built by
// scripts/build-time.mjs. They hold counts, no cells.
import type { FileRef } from './dataIndex'
import { APP_FILES, reach } from './net'

export interface AgingSample {
  donor: string
  /** "STR - STRd" or "STR - STRv". */
  region: string
  /** "all": a library that sampled every cell; "neurons": one sorted for neurons. */
  sampling: 'all' | 'neurons'
  age: string
  ageGroup: string
  sex: string
  n: number
  /** Cells per subclass, in the order of `subclasses`. */
  counts: number[]
}
export interface DevDonor {
  donor: string
  age: string
  ageBin: string
  /** Days from conception. */
  days: number
  /** The regions its unsorted libraries were dissected from, as the library table names them. */
  dissection?: string
  n: number
  counts: number[]
}
export interface TimeSummary {
  schema: 'brain-atlas-studio/time-summary'
  version: 1
  built: string
  aging: { dataset: string; files: FileRef[]; subclasses: string[]; samples: AgingSample[] }
  development: { dataset: string; files: FileRef[]; subclasses: { class: string; subclass: string }[]; donors: DevDonor[] }
}

export function checkTime(raw: unknown): TimeSummary {
  const d = raw as Partial<TimeSummary> | null
  if (!d || d.schema !== 'brain-atlas-studio/time-summary') throw new Error('The time summary file is not recognised.')
  if (d.version !== 1) throw new Error(`The time summary is version ${String(d.version)}; this app reads version 1.`)
  if (!d.aging?.samples?.length || !d.development?.donors?.length) throw new Error('The time summary lists no samples.')
  return d as TimeSummary
}

export async function loadTime(signal?: AbortSignal): Promise<TimeSummary> {
  const r = await reach('./time-summary.json', { signal }, APP_FILES)
  if (!r.ok) throw new Error(`The time summary could not be read (${r.status}).`)
  return checkTime(await r.json())
}
