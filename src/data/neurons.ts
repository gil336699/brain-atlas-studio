// Neuron reconstructions from the Allen Cell Types Database, read live from
// its open API (it allows browser requests from any site): the specimen, its
// reconstruction file (SWC) and its alignment, which turns the cell upright
// with the pia at the top. The tree is chained into unbranched polylines by
// type (axon, basal dendrite, apical dendrite) for drawing.

import { CELL_TYPES, online, reach } from './net'

export const CELL_TYPES_API = 'https://api.brain-map.org'

export interface SwcNode { id: number; type: number; x: number; y: number; z: number; r: number; parent: number }
/** An unbranched run of one type: 2 axon, 3 basal dendrite, 4 apical dendrite. Points in µm, soma at 0,0, pia up (+y). */
export interface NeuronChain { type: number; r: number; pts: number[] }
export interface Neuron {
  specimenId: number
  name: string
  species: 'human' | 'mouse'
  /** Where the cell was recorded, as the database names it. */
  area: string
  chains: NeuronChain[]
  somaR: number
  /** Dendrites only (no axon): extent in µm, with y up. */
  bbox: [number, number, number, number]
  heightUm: number
  widthUm: number
  source: string
}

/** Parse SWC text: id, type, x, y, z, radius, parent per line; # lines are comments. */
export function parseSWC(text: string): SwcNode[] {
  const out: SwcNode[] = []
  for (const line of text.split('\n')) {
    const t = line.trim()
    if (!t || t.startsWith('#')) continue
    const f = t.split(/\s+/).map(Number)
    if (f.length < 7 || f.some(v => !Number.isFinite(v))) continue
    out.push({ id: f[0]!, type: f[1]!, x: f[2]!, y: f[3]!, z: f[4]!, r: f[5]!, parent: f[6]! })
  }
  return out
}

/** Apply an Allen alignment (tvr_00..tvr_11: a 3 x 3 matrix by rows, then a translation). */
export function alignNodes(nodes: SwcNode[], tvr: number[] | null): SwcNode[] {
  if (!tvr || tvr.length < 12) return nodes
  return nodes.map(n => ({
    ...n,
    x: tvr[0]! * n.x + tvr[1]! * n.y + tvr[2]! * n.z + tvr[9]!,
    y: tvr[3]! * n.x + tvr[4]! * n.y + tvr[5]! * n.z + tvr[10]!,
    z: tvr[6]! * n.x + tvr[7]! * n.y + tvr[8]! * n.z + tvr[11]!,
  }))
}

/**
 * Chain a tree into unbranched polylines: each run starts at a branch point (or
 * the soma, or a change of type) and ends at the next one. Coordinates are
 * moved so the soma sits at 0,0.
 */
export function chainTree(nodes: SwcNode[]): { chains: NeuronChain[]; somaR: number } {
  const byId = new Map(nodes.map(n => [n.id, n]))
  const kids = new Map<number, SwcNode[]>()
  for (const n of nodes) { const l = kids.get(n.parent) ?? []; l.push(n); kids.set(n.parent, l) }
  const soma = nodes.find(n => n.type === 1 && n.parent === -1) ?? nodes.find(n => n.parent === -1)
  if (!soma) return { chains: [], somaR: 0 }
  const ox = soma.x, oy = soma.y
  const chains: NeuronChain[] = []
  const stack: [SwcNode, SwcNode][] = (kids.get(soma.id) ?? []).map(k => [soma, k])
  while (stack.length) {
    const [from, first] = stack.pop()!
    const pts = [from.x - ox, from.y - oy]
    let rs = 0, n = 0, cur = first
    for (;;) {
      pts.push(cur.x - ox, cur.y - oy); rs += cur.r; n++
      const next = kids.get(cur.id) ?? []
      if (next.length !== 1 || next[0]!.type !== cur.type) { for (const k of next) stack.push([cur, k]); break }
      cur = next[0]!
    }
    chains.push({ type: first.type === 1 ? 3 : first.type, r: n ? rs / n : 0, pts })
  }
  void byId
  return { chains, somaR: soma.r }
}

/** Dendrite extent (types 3 and 4), µm. */
export function dendriteBox(chains: NeuronChain[]): [number, number, number, number] {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity
  for (const c of chains) {
    if (c.type === 2) continue
    for (let k = 0; k < c.pts.length; k += 2) { const x = c.pts[k]!, y = c.pts[k + 1]!; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y }
  }
  return x1 >= x0 ? [x0, y0, x1, y1] : [0, 0, 0, 0]
}

interface SpecimenRow {
  id: number
  name: string
  structure?: { acronym?: string; name?: string }
  donor?: { organism?: { name?: string } }
  alignment3d?: Record<string, string | number> | null
  neuron_reconstructions?: { well_known_files?: { download_link: string; path?: string }[] }[]
}

/** Load one specimen's upright reconstruction from the Allen Cell Types API. */
export async function loadNeuron(specimenId: number, signal?: AbortSignal): Promise<Neuron> {
  const q = `model::Specimen,rma::criteria,[id$eq${specimenId}],rma::include,neuron_reconstructions(well_known_files),structure,donor(organism),alignment3d`
  const res = await reach(`${CELL_TYPES_API}/api/v2/data/query.json?criteria=${encodeURIComponent(q)}`, { signal }, CELL_TYPES)
  if (!res.ok) throw new Error(`The Allen Cell Types Database answered ${res.status} for specimen ${specimenId}.`)
  const sp = (await online(res.json(), CELL_TYPES, signal) as { msg?: SpecimenRow[] }).msg?.[0]
  if (!sp) throw new Error(`Specimen ${specimenId} is not in the Allen Cell Types Database.`)
  // The reconstruction itself, not its marker file or summary picture.
  const file = sp.neuron_reconstructions?.flatMap(r => r.well_known_files ?? []).find(w => /_m\.swc$/.test(w.path ?? '') && !/marker/.test(w.path ?? ''))
  if (!file) throw new Error(`Specimen ${specimenId} has no reconstruction file.`)
  const swc = await reach(`${CELL_TYPES_API}${file.download_link}`, { signal }, CELL_TYPES)
  if (!swc.ok) throw new Error(`The reconstruction of specimen ${specimenId} could not be read (${swc.status}).`)
  const a = sp.alignment3d
  const tvr = a ? Array.from({ length: 12 }, (_, i) => Number(a[`tvr_${String(i).padStart(2, '0')}`])) : null
  const nodes = alignNodes(parseSWC(await online(swc.text(), CELL_TYPES, signal)), tvr && tvr.every(Number.isFinite) ? tvr : null)
  // A body that parses to nothing (an error page sent with status 200, say) must not be drawn as a cell.
  if (!nodes.some(n => n.parent === -1)) throw new Error(`The reconstruction of specimen ${specimenId} holds no traced cell.`)
  const { chains, somaR } = chainTree(nodes)
  const bbox = dendriteBox(chains)
  if (!bbox.every(Number.isFinite) || !(bbox[3] - bbox[1] > 0)) throw new Error(`The reconstruction of specimen ${specimenId} has no dendrites to draw.`)
  const organism = sp.donor?.organism?.name ?? ''
  return {
    specimenId, name: sp.name, species: /homo/i.test(organism) ? 'human' : 'mouse',
    area: sp.structure?.name ?? sp.structure?.acronym ?? '', chains, somaR, bbox,
    heightUm: bbox[3] - bbox[1], widthUm: bbox[2] - bbox[0],
    source: `https://celltypes.brain-map.org/experiment/morphology/${specimenId}`,
  }
}

/**
 * The pair drawn in V-08: an upper-layer pyramidal neuron from each species,
 * both full reconstructions. Human: middle temporal gyrus, layer 3, from
 * neurosurgical tissue. Mouse: primary visual cortex, layer 2/3.
 */
export const NEURON_PAIR = { human: 520454345, mouse: 502269786 } as const
