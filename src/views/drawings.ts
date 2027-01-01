// The drawing index: every drawing in the set, grouped as on an architect's
// sheet list. The picker, the keyboard and the address (#V-05) all read it.
import type { DatasetId } from '../data/licenses'

export type DrawingId = 'V-01' | 'V-02' | 'V-03' | 'V-04' | 'V-05' | 'V-06' | 'V-07' | 'V-08' | 'V-09' | 'V-10' | 'V-11' | 'V-12' | 'V-13' | 'V-14' | 'V-15' | 'V-17' | 'V-18' | 'V-19' | 'V-20' | 'V-21' | 'V-22' | 'X-01' | 'X-02'
export type DrawingGroup = 'Sections' | 'Atlas in 3D' | 'Details' | 'Diagrams' | 'Disease lens' | 'Species' | 'Time' | 'Learning' | 'Experiments'
export interface Drawing {
  id: DrawingId
  name: string
  group: DrawingGroup
  /** One line for the picker and the tooltip. */
  about: string
  /** The datasets the drawing shows, for its badges and title block. */
  datasets: DatasetId[]
}

const SECTIONS: DatasetId[] = ['hmba-bg-merscope-human', 'hmba-bg-taxonomy', 'zhuang-abca-1', 'zhuang-abca-1-ccf', 'wmb-taxonomy', 'allen-ccf-2020']
const ATLAS3D: DatasetId[] = ['allen-ccf-2020-volume', 'allen-ccf-2020']

export const DRAWINGS: Drawing[] = [
  { id: 'V-01', name: 'Human and mouse, side by side', group: 'Sections', about: 'Each section fitted to its pane', datasets: SECTIONS },
  { id: 'V-02', name: 'Human and mouse at one scale', group: 'Sections', about: 'Both sections at the same scale, to compare sizes', datasets: SECTIONS },
  { id: 'V-22', name: 'Gene lens: the dopamine receptors', group: 'Sections', about: 'Where DRD1 and DRD2 are switched on in one macaque plane through the striatum', datasets: ['hmba-bg-merscope-macaque', 'hmba-bg-taxonomy'] },
  { id: 'V-04', name: 'Mapping confidence', group: 'Sections', about: 'Each cell shaded by its cell-type score', datasets: SECTIONS },
  { id: 'V-03', name: 'Key plan with section marks', group: 'Atlas in 3D', about: 'Where the mouse section sits in the brain; drag to pick another', datasets: [...ATLAS3D, 'zhuang-abca-1', 'zhuang-abca-1-ccf', 'wmb-taxonomy'] },
  { id: 'V-05', name: 'Exploded axonometric of the basal ganglia', group: 'Atlas in 3D', about: 'The parts taken apart, numbered, with a key', datasets: ATLAS3D },
  { id: 'V-06', name: 'Plan, elevations and hidden parts', group: 'Atlas in 3D', about: 'Three views at one scale; the striatum hidden inside is dashed', datasets: ATLAS3D },
  { id: 'V-07', name: 'See-through view', group: 'Atlas in 3D', about: 'The basal ganglia and thalamus inside a see-through brain', datasets: ATLAS3D },
  { id: 'V-08', name: 'Neurons at one scale', group: 'Details', about: 'A human and a mouse pyramidal neuron on one ground line, with their heights', datasets: ['allen-cell-types-human', 'allen-cell-types-mouse'] },
  { id: 'V-09', name: 'Detail callout', group: 'Details', about: 'The same 0.3 mm window in the human and mouse striatum, cells at true size', datasets: SECTIONS },
  { id: 'V-10', name: 'Scale ladder', group: 'Details', about: 'From the whole brain to one neuron, in four steps', datasets: [...ATLAS3D, 'zhuang-abca-1', 'zhuang-abca-1-ccf', 'wmb-taxonomy', 'allen-cell-types-mouse'] },
  { id: 'V-11', name: 'Circuit diagram: the basal ganglia loop', group: 'Diagrams', about: 'The direct, indirect and hyperdirect paths, as the classic model draws them', datasets: [] },
  { id: 'V-13', name: 'Cell mix by species', group: 'Diagrams', about: 'The striatum’s cell types in human and mouse, each square 1 %', datasets: SECTIONS },
  { id: 'V-14', name: 'Taxonomy schedule', group: 'Diagrams', about: 'Every cell type in the striatum, with counts and shares', datasets: SECTIONS },
  { id: 'V-12', name: 'Parkinson’s lens', group: 'Disease lens', about: 'The loop when dopamine cells are lost, beside substantia nigra samples from the ASAP collection', datasets: ['asap-pmdbs', 'whb-taxonomy'] },
  { id: 'V-18', name: 'Alzheimer’s lens', group: 'Disease lens', about: 'The caudate’s cells, donor by donor, along the course of Alzheimer’s disease (SEA-AD)', datasets: ['seaad-cah'] },
  { id: 'V-15', name: 'Matching cell types across species', group: 'Species', about: 'The basal ganglia’s cell types in human, macaque and marmoset, from one cross-species taxonomy', datasets: ['hmba-bg-taxonomy'] },
  { id: 'V-21', name: 'Four species at one scale', group: 'Species', about: 'Each primate’s plane with the most striatum (within a download limit), and the mouse section, side by side at one scale', datasets: [...SECTIONS, 'hmba-bg-merscope-macaque', 'hmba-bg-xenium-marmoset'] },
  { id: 'V-19', name: 'The striatum in old age', group: 'Time', about: 'Six cell types of the mouse striatum at about 2 and about 18 months', datasets: ['zeng-aging-mouse', 'wmb-taxonomy'] },
  { id: 'V-20', name: 'The cortex from embryo to adult', group: 'Time', about: 'The developing mouse cortex’s cell classes, one bar per mouse from embryonic day 11.5 to adult', datasets: ['dev-mouse-vis-cortex'] },
  { id: 'V-17', name: 'Learning path', group: 'Learning', about: 'A guided route through the drawings', datasets: [] },
]
/**
 * New ways to meet the brain, at the end of the picker and apart from the set:
 * the help list and the [ and ] keys leave them out.
 */
export const EXPERIMENTS: Drawing[] = [
  { id: 'X-01', name: 'Find the striatum by ear', group: 'Experiments', about: 'Lower a needle through hidden tissue, and listen to the cells it passes', datasets: ['zhuang-abca-1', 'zhuang-abca-1-ccf', 'wmb-taxonomy', 'allen-ccf-2020'] },
  { id: 'X-02', name: 'Draw it before you see it', group: 'Experiments', about: 'Draw the striatum from memory on a blank section, and the atlas draws its own line in answer', datasets: ['zhuang-abca-1', 'zhuang-abca-1-ccf', 'wmb-taxonomy', 'allen-ccf-2020'] },
]
export const ALL_DRAWINGS: Drawing[] = [...DRAWINGS, ...EXPERIMENTS]
export const GROUP_ORDER: DrawingGroup[] = ['Sections', 'Atlas in 3D', 'Details', 'Diagrams', 'Disease lens', 'Species', 'Time', 'Learning', 'Experiments']
export const drawingById = (id: string): Drawing | undefined => ALL_DRAWINGS.find(d => d.id === id)
/** The drawing after (or before) this one, in index order, wrapping around. */
export function stepDrawing(id: DrawingId, d: number): DrawingId {
  const i = DRAWINGS.findIndex(x => x.id === id)
  // From an experiment, the set starts at its first drawing, or its last.
  if (i < 0) return DRAWINGS[d > 0 ? 0 : DRAWINGS.length - 1]!.id
  return DRAWINGS[(i + d + DRAWINGS.length) % DRAWINGS.length]!.id
}
