// Messages between the page and the data worker.
import type { DataIndex } from '../data/dataIndex'
import type { AnySpecies, SectionData } from '../data/types'
import type { Mesh } from '../geom/surface'

export type WorkerRequest =
  | { type: 'load'; id: number; species: AnySpecies; label: string; index: DataIndex; genes?: boolean }
  | { type: 'meshes'; id: number; index: DataIndex }
  | { type: 'cancel'; id: number }
  | { type: 'clear-cache'; id: number }

export type WorkerResponse =
  | { type: 'progress'; id: number; loaded: number; total: number; stage: string }
  | { type: 'loaded'; id: number; data: SectionData }
  | { type: 'meshes-loaded'; id: number; meshes: Mesh[]; bytes: number; ms: number }
  | { type: 'error'; id: number; message: string }
  | { type: 'cleared'; id: number }

/** Buffers that move to the page instead of being copied. */
export function transferablesOf(d: SectionData): ArrayBuffer[] {
  const out = new Set<ArrayBuffer>()
  for (const a of [d.x, d.y, d.group, d.conf, d.subclassIndex, ...(d.striatal ? [d.striatal] : []), ...(d.tubercle ? [d.tubercle] : []), ...(d.tagOf ? [d.tagOf] : [])]) out.add(a.buffer as ArrayBuffer)
  for (const l of d.lines) out.add(l.pts.buffer as ArrayBuffer)
  for (const v of d.genes?.values ?? []) out.add(v.buffer as ArrayBuffer)
  return [...out]
}
