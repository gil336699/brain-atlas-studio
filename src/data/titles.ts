// Titles and notes shared by the screen and the export sheet, worded after
// the content expert review (QA round 1, 2026-11-19).
import type { MouseSectionEntry } from './dataIndex'
import type { Species } from './types'

/**
 * Bregma's front-to-back position in the Allen CCF, in mm: the International
 * Brain Laboratory's estimate (iblatlas, bregma at AP 5400 µm). The CCF is
 * not scaled like a stereotaxic atlas, so bregma positions are "about".
 */
export const BREGMA_AP_CCF = 5.4

/** Sections 001–009 and 142–150 have no atlas registration; their z is a placeholder. */
export const isRegistered = (e: MouseSectionEntry) => e.ccfRows > 0

export function mouseTitle(order: number, count: number, e: MouseSectionEntry): string {
  const head = `Section ${order + 1} of ${count}`
  if (!isRegistered(e)) return `${head}, not registered to the atlas`
  const b = Math.round((BREGMA_AP_CCF - e.z) * 10) / 10
  const bregma = b === 0 ? 'at about bregma' : `about bregma ${b > 0 ? '+' : '−'}${Math.abs(b).toFixed(1)} mm`
  return `${head}, CCF AP ${e.z.toFixed(1)} mm (${bregma})`
}

/** What each species' score is. The two come from different methods. */
export const SCORE_NOTE: Record<Species, string> = {
  human: 'Score: MapMyCells bootstrapping probability for the subclass. Not comparable with the mouse score.',
  mouse: 'Score: share of the 100 nearest reference cells that agree on the subclass (Zhang et al. 2023). Not comparable with the human score.',
}

/** Score threshold below which a cell is flagged in the confidence view. */
export const FLAG_BELOW = 0.7
/** The mouse release kept only cells scoring at least this (Zhang et al. 2023). */
export const MOUSE_RELEASE_MIN = 0.8

/** One line on the scores in a section, honest about the mouse release filter. */
export function scoreLine(species: Species, stats: { share: number; min: number }): string {
  if (species === 'mouse' && stats.min >= MOUSE_RELEASE_MIN) return `Lowest score ${stats.min.toFixed(2)}: the release leaves out cells that scored under ${MOUSE_RELEASE_MIN.toFixed(2)}`
  return `${(stats.share * 100).toFixed(1)} % score below ${FLAG_BELOW.toFixed(2)}`
}
