import { describe, expect, it } from 'vitest'
import { GROUP_INDEX, humanGroup, mouseGroup } from './groups'

describe('cell groups', () => {
  it('maps mouse taxonomy names', () => {
    expect(mouseGroup('09 CNU-LGE GABA', '061 STR D1 Gaba', 'GABA')).toBe(GROUP_INDEX.d1)
    expect(mouseGroup('09 CNU-LGE GABA', '062 STR D2 Gaba', 'GABA')).toBe(GROUP_INDEX.d2)
    expect(mouseGroup('09 CNU-LGE GABA', '063 STR D1 Sema5a Gaba', 'GABA')).toBe(GROUP_INDEX.neu)
    expect(mouseGroup('21 MB Dopa', '215 SNc-VTA-RAmb Foxa1 Dopa', 'Dopa')).toBe(GROUP_INDEX.dopa)
    // Dopamine comes from the cluster's neurotransmitter, not the subclass name:
    // GABA clusters inside "Dopa" subclasses are not dopamine neurons.
    expect(mouseGroup('05 OB-IMN GABA', '044 OB Dopa-Gaba', 'GABA')).toBe(GROUP_INDEX.neu)
    expect(mouseGroup('21 MB Dopa', '215 SNc-VTA-RAmb Foxa1 Dopa', 'Glut')).toBe(GROUP_INDEX.neu)
    expect(mouseGroup('30 Astro-Epen', '319 Astro-TE NN', '')).toBe(GROUP_INDEX.astro)
    expect(mouseGroup('31 OPC-Oligo', '327 Oligo NN', '')).toBe(GROUP_INDEX.oligo)
    expect(mouseGroup('33 Vascular', '333 Endo NN', '')).toBe(GROUP_INDEX.vasc)
    expect(mouseGroup('', '', '')).toBe(GROUP_INDEX.other)
  })
  it('maps human taxonomy names', () => {
    expect(humanGroup('Subpallium GABA', 'CN LGE GABA', 'STR D1 SPN')).toBe(GROUP_INDEX.d1)
    expect(humanGroup('Subpallium GABA', 'CN LGE GABA', 'STR D2 SPN')).toBe(GROUP_INDEX.d2)
    expect(humanGroup('Subpallium GABA', 'CN LGE GABA', 'STR Eccentric SPN')).toBe(GROUP_INDEX.neu)
    expect(humanGroup('Nonneuron', 'OPC-Oligo', 'Oligodendrocyte')).toBe(GROUP_INDEX.oligo)
    expect(humanGroup('Nonneuron', 'Immune', 'Microglia')).toBe(GROUP_INDEX.vasc)
    expect(humanGroup('Adjacent', 'Adjacent', 'Adjacent')).toBe(GROUP_INDEX.other)
  })
})
