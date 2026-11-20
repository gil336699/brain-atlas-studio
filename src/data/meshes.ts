// The basal ganglia, the thalamus and the brain shell as 3D surfaces, built
// in the data worker from the atlas label grid, and kept in the browser so the
// next visit draws at once. One hemisphere (the left), in CCF micrometres.
import { finishMesh, structureMesh, type Mesh } from '../geom/surface'
import type { DataIndex } from './dataIndex'
import { CCF_TABLES, smallTable, type Progress } from './mouse'
import { cacheGetBytes, cachePutBytes, checkCancelled, yieldToEvents, type Net } from './net'
import { CCF_HALF, CCF_VOLUME_STRIDE, loadCcfHemisphere } from './volume'

export interface AtlasPart {
  key: string
  name: string
  /** How the label grid names it: a CCF structure, a division, or every labelled voxel. */
  level: 'structure' | 'division' | 'shell'
  /** Block size over the 40 µm grid: 1 = 40 µm, 2 = 80 µm, 4 = 160 µm. */
  sub: number
}
/** The parts drawn in 3D, in drawing order. Block sizes keep each surface to a few thousand faces. */
export const ATLAS_PARTS: AtlasPart[] = [
  { key: 'root', name: 'Brain, left hemisphere', level: 'shell', sub: 4 },
  { key: 'TH', name: 'Thalamus', level: 'division', sub: 2 },
  { key: 'CP', name: 'Caudoputamen (dorsal striatum)', level: 'structure', sub: 2 },
  { key: 'ACB', name: 'Nucleus accumbens', level: 'structure', sub: 2 },
  { key: 'GPe', name: 'Globus pallidus, external segment', level: 'structure', sub: 2 },
  { key: 'GPi', name: 'Globus pallidus, internal segment (entopeduncular nucleus)', level: 'structure', sub: 1 },
  { key: 'STN', name: 'Subthalamic nucleus', level: 'structure', sub: 1 },
  { key: 'SNr', name: 'Substantia nigra, reticular part', level: 'structure', sub: 2 },
  { key: 'SNc', name: 'Substantia nigra, compact part', level: 'structure', sub: 1 },
]
// Version 2 adds the atlas volume; older cached meshes are not read back.
const MESH_VERSION = 2

/** Pack a mesh into one buffer for the browser store: header, then P, F and nb. */
export function packMesh(m: Mesh): ArrayBuffer {
  const head = 32, buf = new ArrayBuffer(head + m.P.byteLength + m.F.byteLength + m.nb.byteLength)
  const v = new DataView(buf)
  v.setUint32(0, m.nv, true); v.setUint32(4, m.nf, true)
  v.setFloat64(8, m.mm3, true); v.setFloat32(16, m.c[0], true); v.setFloat32(20, m.c[1], true); v.setFloat32(24, m.c[2], true); v.setFloat32(28, m.atlasMm3 ?? m.mm3, true)
  let o = head
  new Float32Array(buf, o, m.P.length).set(m.P); o += m.P.byteLength
  new Uint32Array(buf, o, m.F.length).set(m.F); o += m.F.byteLength
  new Int32Array(buf, o, m.nb.length).set(m.nb)
  return buf
}
export function unpackMesh(key: string, buf: ArrayBuffer): Mesh {
  const v = new DataView(buf), nv = v.getUint32(0, true), nf = v.getUint32(4, true)
  let o = 32
  const P = new Float32Array(buf.slice(o, o + nv * 12)); o += nv * 12
  const F = new Uint32Array(buf.slice(o, o + nf * 12)); o += nf * 12
  const nb = new Int32Array(buf.slice(o, o + nf * 12))
  return { key, P, F, nb, nv, nf, mm3: v.getFloat64(8, true), atlasMm3: v.getFloat32(28, true), c: [v.getFloat32(16, true), v.getFloat32(20, true), v.getFloat32(24, true)] }
}

/** Build (or read back) every atlas part's surface. */
export async function loadAtlasMeshes(index: DataIndex, net: Net, progress: Progress): Promise<Mesh[]> {
  const file = index.volumes?.ccf
  if (!file) throw new Error('This data index has no atlas volume. The app needs a new data index.')
  // Every setting that shapes a mesh is in its key, so a changed setting never reads an old mesh.
  const key = (p: AtlasPart) => `mesh|v${MESH_VERSION}|${file.etag}|${p.key}|${p.level}|s${p.sub}|g${CCF_VOLUME_STRIDE}|k${CCF_HALF}`
  const cached = await Promise.all(ATLAS_PARTS.map(p => cacheGetBytes(key(p))))
  if (cached.every(Boolean)) {
    for (const c of cached) net.stats.cached += c!.byteLength
    return ATLAS_PARTS.map((p, i) => unpackMesh(p.key, cached[i]!))
  }
  const [vol, termText] = await Promise.all([loadCcfHemisphere(file, index.bucket, net, progress), net.text(CCF_TABLES.terms)])
  // Parcellation index → structure and division acronyms.
  const terms = smallTable(termText)
  const ip = terms.header.indexOf('parcellation_index'), is = terms.header.indexOf('structure'), idv = terms.header.indexOf('division')
  const structOf = new Map<number, string>(), divOf = new Map<number, string>()
  for (const r of terms.rows) { structOf.set(Number(r[ip]), r[is]!); divOf.set(Number(r[ip]), r[idv]!) }
  const out: Mesh[] = []
  for (const [i, p] of ATLAS_PARTS.entries()) {
    progress(i, ATLAS_PARTS.length, `Building surfaces: ${p.name.toLowerCase()}`)
    await yieldToEvents()
    checkCancelled(net)
    const member = p.level === 'shell' ? (v: number) => v !== 0 : p.level === 'division' ? (v: number) => divOf.get(v) === p.key : (v: number) => structOf.get(v) === p.key
    const m = structureMesh(vol, p.key, member, { sub: p.sub, shell: p.level === 'shell' })
    // An absent structure still gets an (empty) entry, so views can say so.
    const mesh = m ?? finishMesh(p.key, new Float32Array(0), new Uint32Array(0))
    out.push(mesh)
    // An absent structure is not kept, so a fixed lookup can find it next time.
    if (mesh.nf) void cachePutBytes(key(p), packMesh(mesh))
  }
  return out
}

/** Buffers that move to the page instead of being copied. */
export const meshTransferables = (ms: Mesh[]): ArrayBuffer[] => ms.flatMap(m => [m.P.buffer as ArrayBuffer, m.F.buffer as ArrayBuffer, m.nb.buffer as ArrayBuffer])
