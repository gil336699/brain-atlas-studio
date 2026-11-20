// Cell groups shared by both species, so human and mouse sections use one
// legend. Rules map each species' own taxonomy names onto these groups.

// D1 and D2 are the canonical spiny projection neuron types only. Eccentric
// spiny neurons (mouse 063 STR D1 Sema5a Gaba, human STR Eccentric SPN), a few
// percent of spiny neurons that often carry both D1 and D2 markers, fall in
// "Other neurons", so the names say "canonical".
export const GROUPS = [
  { key: 'd1', name: 'Canonical D1 spiny projection neurons', short: 'Canonical D1 spiny neurons' },
  { key: 'd2', name: 'Canonical D2 spiny projection neurons', short: 'Canonical D2 spiny neurons' },
  { key: 'neu', name: 'Other neurons', short: 'Other neurons' },
  { key: 'astro', name: 'Astrocytes', short: 'Astrocytes' },
  { key: 'oligo', name: 'Oligodendrocytes and OPCs', short: 'Oligodendrocytes, OPCs' },
  { key: 'vasc', name: 'Blood vessel and immune cells', short: 'Vessels, immune' },
  { key: 'dopa', name: 'Dopamine neurons', short: 'Dopamine neurons' },
  { key: 'other', name: 'Other or unassigned', short: 'Other' },
] as const

export type GroupKey = (typeof GROUPS)[number]['key']
export const GROUP_INDEX = Object.fromEntries(GROUPS.map((g, i) => [g.key, i])) as Record<GroupKey, number>

/** Mouse: whole mouse brain taxonomy class, subclass and the cluster's neurotransmitter. */
export function mouseGroup(cls: string, subclass: string, nt: string): number {
  if (/STR D1 Gaba$/.test(subclass)) return GROUP_INDEX.d1
  if (/STR D2 Gaba$/.test(subclass)) return GROUP_INDEX.d2
  // The cluster-level neurotransmitter only: subclass names such as
  // "044 OB Dopa-Gaba" also hold clusters that are not dopaminergic. This
  // includes dopamine cells outside the midbrain (hypothalamus, zona incerta,
  // periaqueductal grey); the human rule covers the midbrain class only.
  if (nt === 'Dopa') return GROUP_INDEX.dopa
  if (cls.includes('Astro-Epen')) return GROUP_INDEX.astro
  if (cls.includes('OPC-Oligo')) return GROUP_INDEX.oligo
  if (cls.includes('Vascular') || cls.includes('Immune')) return GROUP_INDEX.vasc
  if (cls === '' || cls.endsWith(' NN') || cls.includes('OEC')) return GROUP_INDEX.other
  return GROUP_INDEX.neu
}

/** Human: basal ganglia taxonomy neighborhood, class and subclass. */
export function humanGroup(neighborhood: string, cls: string, subclass: string): number {
  if (subclass === 'STR D1 SPN') return GROUP_INDEX.d1
  if (subclass === 'STR D2 SPN') return GROUP_INDEX.d2
  if (cls === 'M Dopa') return GROUP_INDEX.dopa
  if (cls === 'Astro-Epen') return GROUP_INDEX.astro
  if (cls === 'OPC-Oligo') return GROUP_INDEX.oligo
  if (cls === 'Vascular' || cls === 'Immune') return GROUP_INDEX.vasc
  if (cls === 'Adjacent' || cls === '') return GROUP_INDEX.other
  if (neighborhood !== 'Nonneuron') return GROUP_INDEX.neu
  return GROUP_INDEX.other
}
