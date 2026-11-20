// The basal ganglia cross-species taxonomy (HMBA-BG, Johansen et al. 2026):
// its clusters belong to one primate each (aliases such as "Human-143"), and
// its 61 groups are shared across human, macaque and marmoset. Three small
// files (under 1 MB) give each group's cell count per species, read live.
import type { Net } from './net'

export const PRIMATES = ['Human', 'Macaque', 'Marmoset'] as const
export type Primate = (typeof PRIMATES)[number]
export const TAXONOMY_DIR = 'metadata/HMBA-BG-taxonomy/20261031'

export interface CrossGroup {
  group: string
  subclass: string
  cls: string
  neighborhood: string
  /** The taxonomy's own order of groups. */
  order: number
  counts: Record<Primate, number>
}
export interface CrossSpecies { groups: CrossGroup[]; totals: Record<Primate, number> }

const rows = (text: string) => text.replace(/\r/g, '').trim().split('\n').map(l => l.split(','))
const zero = (): Record<Primate, number> => ({ Human: 0, Macaque: 0, Marmoset: 0 })

/** Builds the table from the three files' text. */
export function parseCrossSpecies(clusterCsv: string, termCsv: string, membershipCsv: string): CrossSpecies {
  const cl = rows(clusterCsv), terms = rows(termCsv), mem = rows(membershipCsv)
  const col = (r: string[][], name: string) => { const i = r[0]!.indexOf(name); if (i < 0) throw new Error(`The taxonomy file has no ${name} column.`); return i }
  const cAlias = col(cl, 'cluster_alias'), cN = col(cl, 'number_of_cells')
  const cells = new Map(cl.slice(1).map(r => [r[cAlias]!, Number(r[cN])]))
  const tName = col(terms, 'name'), tSet = col(terms, 'cluster_annotation_term_set_name'), tOrder = col(terms, 'term_order')
  const order = new Map(terms.slice(1).filter(r => r[tSet] === 'Group').map(r => [r[tName]!, Number(r[tOrder])]))
  const mSet = col(mem, 'cluster_annotation_term_set_name'), mName = col(mem, 'cluster_annotation_term_name'), mAlias = col(mem, 'cluster_alias')
  // Each cluster's name at every level.
  const levels = new Map<string, Record<string, string>>()
  for (const r of mem.slice(1)) {
    const a = r[mAlias]!
    const e = levels.get(a) ?? levels.set(a, {}).get(a)!
    e[r[mSet]!] = r[mName]!
  }
  const groups = new Map<string, CrossGroup>(), totals = zero()
  for (const [alias, L] of levels) {
    const sp = alias.split('-')[0] as Primate
    if (!PRIMATES.includes(sp) || !L.Group) continue
    const n = cells.get(alias) ?? 0
    const g = groups.get(L.Group) ?? groups.set(L.Group, { group: L.Group, subclass: L.Subclass ?? '', cls: L.Class ?? '', neighborhood: L.Neighborhood ?? '', order: order.get(L.Group) ?? 999, counts: zero() }).get(L.Group)!
    g.counts[sp] += n
    totals[sp] += n
  }
  return { groups: [...groups.values()].sort((a, b) => a.order - b.order || a.group.localeCompare(b.group)), totals }
}

export async function loadCrossSpecies(net: Net): Promise<CrossSpecies> {
  const [a, b, c] = await Promise.all(['cluster.csv', 'cluster_annotation_term.csv', 'cluster_to_cluster_annotation_membership.csv'].map(f => net.text(`${TAXONOMY_DIR}/${f}`)))
  return parseCrossSpecies(a!, b!, c!)
}
