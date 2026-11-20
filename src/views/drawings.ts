// The drawing index: every drawing in the set, grouped as on an architect's
// sheet list. The picker, the keyboard and the address (#V-05) all read it.
import type { DatasetId } from '../data/licenses'

export type DrawingId = 'V-01' | 'V-02' | 'V-03' | 'V-04' | 'V-05' | 'V-06' | 'V-07' | 'V-08' | 'V-09' | 'V-10' | 'V-11' | 'V-13' | 'V-14' | 'V-17'
export type DrawingGroup = 'Sections' | 'Atlas in 3D' | 'Details' | 'Diagrams' | 'Learning'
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
  { id: 'V-17', name: 'Learning path', group: 'Learning', about: 'A guided route through the drawings', datasets: [] },
]
export const GROUP_ORDER: DrawingGroup[] = ['Sections', 'Atlas in 3D', 'Details', 'Diagrams', 'Learning']
export const drawingById = (id: string): Drawing | undefined => DRAWINGS.find(d => d.id === id)
/** The drawing after (or before) this one, in index order, wrapping around. */
export function stepDrawing(id: DrawingId, d: number): DrawingId {
  const i = DRAWINGS.findIndex(x => x.id === id)
  return DRAWINGS[(i + d + DRAWINGS.length) % DRAWINGS.length]!.id
}
