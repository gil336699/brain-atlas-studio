// Drawing tokens for the Line and accent style. Line weights follow the
// ISO 128 pen ladder (each about √2 times the last), so screen and export
// match: 0.5 px on screen is the 0.13 mm pen on paper, and so on.
import type { GroupKey } from '../data/groups'
import type { LineClass } from '../data/types'

export const LW = [0.5, 0.71, 1.0, 1.41, 2.0, 2.83] as const
export const ISO_MM = [0.13, 0.18, 0.25, 0.35, 0.5, 0.7] as const

export const INK = '#1D1D1F'
export const SUB = '#5E5E63'
export const ACCENT = '#B3241B'
export const PAPER = '#FFFFFF'
export const FONT = '-apple-system, BlinkMacSystemFont, "SF Pro Text", "Helvetica Neue", Arial, sans-serif'

/** Pen index (into LW and ISO_MM) and colour for each kind of region line. */
export const LINE_STYLE: Record<LineClass, { pen: number; color: string }> = {
  outline: { pen: 4, color: INK },
  ventricle: { pen: 3, color: INK },
  division: { pen: 2, color: '#3A3A3F' },
  structure: { pen: 1, color: '#77777C' },
  region: { pen: 2, color: '#3A3A3F' },
}
export const LINE_ORDER: LineClass[] = ['structure', 'division', 'region', 'ventricle', 'outline']

/** The selected groups: a filled dot, then a ring, both in the accent. */
export const FOCUS = [
  { shape: 'dot', r: 1.2, color: ACCENT, lw: 0 },
  { shape: 'ring', r: 1.55, color: ACCENT, lw: 0.75 },
] as const
/** All other cells: small grey squares, lighter for glia. */
export const CONTEXT: Record<GroupKey, string> = {
  d1: '#AEAEB2', d2: '#AEAEB2', neu: '#98989D', astro: '#B8B8BD',
  oligo: '#BEBEC3', vasc: '#C7C7CC', dopa: '#98989D', other: '#D1D1D6',
}
export const CONF = { hi: '#3A3A3F', lo: '#E5E5EA', flag: ACCENT }
/** Confidence bands, surest first: [lowest score in the band, grey]. Cells
 *  below the last band get the accent flag instead. One list for the screen,
 *  the SVG, the PNG and the key, so they can never disagree. */
export const CONF_BANDS = [[95, '#3A3A3F'], [90, '#5C5C61'], [80, '#7E7E83'], [70, '#A1A1A6']] as const
