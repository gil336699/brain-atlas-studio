// Where the two panes and their drawings go on the stage, in CSS px. Pure, so
// it can be tested: the drawing must never run under a pane's heading or the
// key, at any window size.
import type { Species } from '../data/types'
import type { Rect } from './section'

/** Below this stage width the panes stack, one above the other. */
export const STACK_W = 620
/** Below this pane width there is no room for labels, and the key gets its own row. */
export const ROOMY_W = 520
/** Room under each drawing for its scale bar. */
export const SCALE_BAND = 46

export interface PaneGeom { species: Species; rect: Rect; draw: Rect; labelX: number | null }

/** Pane rectangles and drawing areas for a W x H stage, clear of the measured headings and key. */
export function stageLayout(W: number, H: number, heads: Record<Species, number>, keyH: number): PaneGeom[] {
  const gap = 18
  const stacked = W < STACK_W
  const pw = stacked ? W - 24 : (W - 24 - gap) / 2
  const reserve = stacked || pw < ROOMY_W ? keyH + 12 : 0
  const ph = stacked ? (H - reserve - gap) / 2 : H - reserve
  return (['human', 'mouse'] as Species[]).map((species, k) => {
    const rect = stacked ? { x: 12, y: k * (ph + gap), w: pw, h: ph } : { x: 12 + k * (pw + gap), y: 0, w: pw, h: ph }
    // The heading sits 10 px from the pane top; keep 10 px clear below it.
    const top = Math.max(44, heads[species] + 20)
    const labelW = rect.w > ROOMY_W ? Math.round(Math.min(200, rect.w * 0.3)) : 0
    return {
      species, rect,
      draw: { x: rect.x + 8, y: rect.y + top, w: rect.w - 16 - labelW, h: Math.max(24, rect.h - top - SCALE_BAND) },
      labelX: labelW ? rect.x + rect.w - labelW + 10 : null,
    }
  })
}

/** Stacked panes need height: about 1.7 times the stage width, plus headings and scale bars. */
export const stackedMinHeight = (W: number) => Math.round(W * 1.7 + 240)
