import { afterEach, describe, expect, it, vi } from 'vitest'
import { alignNodes, chainTree, dendriteBox, loadNeuron, parseSWC } from './neurons'

// A small cell: soma (1), an apical trunk up (4) that branches, a basal branch (3), an axon (2).
const SWC = `# comment
1 1 10 10 0 5 -1
2 4 10 20 0 1 1
3 4 10 30 0 3 2
4 4 5 40 0 0.8 3
5 4 15 40 0 0.8 3
6 3 0 5 0 0.5 1
7 2 10 0 0 0.3 1
8 2 10 -20 0 0.3 7
`

describe('neuron reconstructions', () => {
  it('parses SWC lines and skips comments and broken lines', () => {
    const n = parseSWC(SWC + '9 3 x 1 1 1 1\n')
    expect(n).toHaveLength(8)
    expect(n[0]).toEqual({ id: 1, type: 1, x: 10, y: 10, z: 0, r: 5, parent: -1 })
  })
  it('chains the tree into unbranched runs with the soma at 0,0, each with its mean radius', () => {
    const { chains, somaR } = chainTree(parseSWC(SWC))
    expect(somaR).toBe(5)
    // Apical trunk to the branch point, its two branches, one basal run, one axon run.
    expect(chains.filter(c => c.type === 4)).toHaveLength(3)
    expect(chains.filter(c => c.type === 3)).toHaveLength(1)
    expect(chains.filter(c => c.type === 2)).toHaveLength(1)
    const trunk = chains.find(c => c.type === 4 && c.pts.length === 6)!
    expect(trunk.pts).toEqual([0, 0, 0, 10, 0, 20])
    // The trunk's two nodes have radii 1 and 3: the run is drawn with their mean.
    expect(trunk.r).toBe(2)
    // Dendrites span 5 µm below the soma to 30 µm above it.
    expect(dendriteBox(chains)).toEqual([-10, -5, 5, 30])
  })
  it('applies the alignment matrix by rows, then the translation', () => {
    // A quarter turn about z (x' = -y, y' = x), then a shift: read by columns it would give x' = +20.
    const [p] = alignNodes([{ id: 1, type: 1, x: 10, y: 20, z: 0, r: 1, parent: -1 }], [0, -1, 0, 1, 0, 0, 0, 0, 1, 5, 6, 7])
    expect(p).toMatchObject({ x: -15, y: 16, z: 7 })
  })
  it('turns a cell over with a half turn', () => {
    // A half turn about z: the apical tree that pointed up now points down.
    const turned = alignNodes(parseSWC(SWC), [-1, 0, 0, 0, -1, 0, 0, 0, 1, 0, 0, 0])
    const { chains } = chainTree(turned)
    const apical = chains.filter(c => c.type === 4).flatMap(c => c.pts.filter((_, i) => i % 2 === 1))
    expect(Math.min(...apical)).toBe(-30)
    expect(Math.max(...apical)).toBe(0)
  })
})

describe('loading a reconstruction', () => {
  afterEach(() => { vi.unstubAllGlobals() })
  const specimen = { msg: [{ id: 7, name: 'Test cell', structure: { name: 'Test cortex' }, donor: { organism: { name: 'Mus musculus' } }, alignment3d: null, neuron_reconstructions: [{ well_known_files: [{ download_link: '/api/v2/well_known_file_download/1', path: '/x/7_marker_m.swc' }, { download_link: '/api/v2/well_known_file_download/2', path: '/x/7_m.swc' }] }] }] }
  const stub = (swcBody: string) => {
    const calls: string[] = []
    vi.stubGlobal('fetch', vi.fn(async (url: string) => {
      calls.push(url)
      return url.includes('query.json') ? new Response(JSON.stringify(specimen)) : new Response(swcBody)
    }))
    return calls
  }
  it('reads the reconstruction file, not the marker file', async () => {
    const calls = stub(SWC)
    const n = await loadNeuron(7)
    expect(calls[1]).toMatch(/download\/2$/)
    expect(n.species).toBe('mouse')
    expect(n.heightUm).toBe(35)
  })
  it('refuses a body that holds no traced cell', async () => {
    stub('<html>Service unavailable</html>')
    await expect(loadNeuron(7)).rejects.toThrow(/holds no traced cell/)
  })
  it('refuses a cell with no dendrites to draw', async () => {
    stub('1 1 0 0 0 5 -1\n2 2 0 -10 0 1 1\n')
    await expect(loadNeuron(7)).rejects.toThrow(/no dendrites/)
  })
})
