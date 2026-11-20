import { describe, expect, it } from 'vitest'
import { alignNodes, chainTree, dendriteBox, parseSWC } from './neurons'

// A small cell: soma (1), an apical trunk up (4) that branches, a basal branch (3), an axon (2).
const SWC = `# comment
1 1 10 10 0 5 -1
2 4 10 20 0 1 1
3 4 10 30 0 1 2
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
  it('chains the tree into unbranched runs with the soma at 0,0', () => {
    const { chains, somaR } = chainTree(parseSWC(SWC))
    expect(somaR).toBe(5)
    // Apical trunk to the branch point, its two branches, one basal run, one axon run.
    expect(chains.filter(c => c.type === 4)).toHaveLength(3)
    expect(chains.filter(c => c.type === 3)).toHaveLength(1)
    expect(chains.filter(c => c.type === 2)).toHaveLength(1)
    const trunk = chains.find(c => c.type === 4 && c.pts.length === 6)!
    expect(trunk.pts).toEqual([0, 0, 0, 10, 0, 20])
    // Dendrites span 5 µm below the soma to 30 µm above it.
    expect(dendriteBox(chains)).toEqual([-10, -5, 5, 30])
  })
  it('turns a cell upright with its alignment', () => {
    // A half turn about z: what pointed down now points up.
    const turned = alignNodes(parseSWC(SWC), [-1, 0, 0, 0, -1, 0, 0, 0, 1, 0, 0, 0])
    const { chains } = chainTree(turned)
    const apical = chains.filter(c => c.type === 4).flatMap(c => c.pts.filter((_, i) => i % 2 === 1))
    expect(Math.min(...apical)).toBeLessThanOrEqual(0)
    expect(Math.max(...apical)).toBe(0)
  })
})
