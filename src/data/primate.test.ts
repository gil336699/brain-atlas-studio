import { describe, expect, it } from 'vitest'
import type { DataIndex, FileRef } from './dataIndex'
import { loadPrimatePlane } from './human'
import type { Net } from './net'

// Three tiny tables for one macaque plane of three cells, served by a fake network.
const SLAB = 'cell_label,x_slab_mm,y_slab_mm,slab_plane_label\nc1,1,1,P\nc2,2,1,P\nc3,3,2,P\n'
const MMC = 'cell_label,Neighborhood,Class,Subclass,Subclass_bootstrapping_probability\nc1,Subpallium GABA,CN LGE GABA,STR D1 SPN,0.9\nc2,Subpallium GABA,CN LGE GABA,STR D2 SPN,0.9\nc3,Nonneuron,Astro-Epen,Astrocyte,0.9\n'
const genesTable = (labels: string[]) => `cell_label,DRD1,DRD2\n${labels.map((l, i) => `${l},${i === 0 ? 3 : 0},${i === 1 ? 4 : 0}`).join('\n')}\n`
const enc = new TextEncoder()
const ref = (path: string, text: string): FileRef => ({ path, size: enc.encode(text).length, etag: 'x' })

function setup(genesText: string): { index: DataIndex; net: Net } {
  const files: Record<string, string> = { slab: SLAB, mmc: MMC, genes: genesText }
  const range = (t: string): [number, number] => { const h = enc.encode(t.slice(0, t.indexOf('\n') + 1)).length; return [h, enc.encode(t).length] }
  const macaque = {
    dataset: 'HMBA-BG-MERSCOPE-Macaque', files: { slab: ref('slab', SLAB), mmc: ref('mmc', MMC) },
    header: { slab: SLAB.split('\n')[0]!, mmc: MMC.split('\n')[0]! }, rows: 3, withoutType: 0,
    planes: [{ label: 'QM23.50.001.CX.1.Plane.1', rows: 3, blocks: [{ rows: 3, typed: 3, ranges: { slab: range(SLAB), mmc: range(MMC), genes: range(genesText) } }] }],
    defaultPlane: 'QM23.50.001.CX.1.Plane.1',
    genes: { file: ref('genes', genesText), header: genesText.split('\n')[0]! },
  }
  const index = { macaque } as unknown as DataIndex
  const net: Net = {
    stats: { bytes: 0, cached: 0 },
    async range(file, start, end) { return enc.encode(files[file.path]!).subarray(start, end) },
    async text() { throw new Error('no outline in the test') },
  }
  return { index, net }
}

describe('primate planes with their gene rows', () => {
  it('reads each cell’s genes in cell order', async () => {
    const { index, net } = setup(genesTable(['c1', 'c2', 'c3']))
    const d = await loadPrimatePlane('macaque', index, 'QM23.50.001.CX.1.Plane.1', net, () => {}, { genes: true })
    expect(d.species).toBe('macaque')
    expect(d.title).toBe('Plane CX.1.Plane.1')
    expect(d.genes!.names).toEqual(['DRD1', 'DRD2'])
    expect([...d.genes!.values[0]!]).toEqual([3, 0, 0])
    expect([...d.genes!.values[1]!]).toEqual([0, 4, 0])
  })
  it('refuses gene rows that do not pair with the plane’s cells', async () => {
    const { index, net } = setup(genesTable(['c2', 'c1', 'c3']))
    await expect(loadPrimatePlane('macaque', index, 'QM23.50.001.CX.1.Plane.1', net, () => {}, { genes: true })).rejects.toThrow(/do not match its cells/)
  })
})
