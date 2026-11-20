// The key to the marks, shared by the screen, the SVG and the PNG, so all
// three always explain the same marks in the same words.
import { GROUPS, GROUP_INDEX, type GroupKey } from '../data/groups'
import { CONF_BANDS } from './tokens'

export type KeyMark = 'dot' | 'ring' | 'square' | 'ramp' | 'flag'
export interface KeyItem { mark: KeyMark; text: string; quiet: boolean }

/** Selected groups first (a dot, then a ring), then everything else. */
export function legendItems(confidence: boolean, focus: GroupKey[]): KeyItem[] {
  // Scores, not "percent sure": neither score is a calibrated probability.
  if (confidence) return [
    { mark: 'ramp', text: 'Darker is a higher score', quiet: true },
    { mark: 'flag', text: 'Score below 0.70', quiet: false },
  ]
  const marks: KeyMark[] = ['dot', 'ring']
  return [
    ...focus.slice(0, 2).map((k, i) => ({ mark: marks[i]!, text: GROUPS[GROUP_INDEX[k]]!.short, quiet: false })),
    { mark: 'square', text: 'All other cells', quiet: true },
  ]
}

export interface KeySlot { item: KeyItem; gx: number; gw: number; tx: number }
/**
 * One right-aligned row of key items ending at `right`. `u` is the glyph
 * size in output units (px or mm); text widths come from `measure`.
 */
export function keyRow(items: KeyItem[], right: number, measure: (s: string) => number, u: number): KeySlot[] {
  const out: KeySlot[] = []
  let x = right
  for (let i = items.length - 1; i >= 0; i--) {
    const item = items[i]!
    const gw = item.mark === 'ramp' ? u * 1.1 * CONF_BANDS.length : u
    const tx = x - measure(item.text)
    const gx = tx - u * 0.7 - gw
    out.unshift({ item, gx, gw, tx })
    x = gx - u * 2.2
  }
  return out
}
