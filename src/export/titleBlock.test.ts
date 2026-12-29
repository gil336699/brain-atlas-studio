import { describe, expect, it } from 'vitest'
import { ALL_DRAWINGS } from '../views/drawings'
import { drawTitleBlockPNG } from './png'
import { datasetRows, SHEET, titleBlockSVG } from './sheet'

// Character widths in the PNG's font (San Francisco, wider than the SVG's Helvetica), in type sizes, as Chrome measures them.
const WIDTHS: Record<string, string> = {
  0.27: 'ij', 0.28: 'l', 0.29: 'I', 0.31: ' ', 0.32: ',.:;’', 0.33: '/', 0.39: 'ft', 0.41: '()[]', 0.42: 'r', 0.49: '1', 0.5: '-', 0.54: 's', 0.55: 'x', 0.56: 'J',
  0.57: 'kvyz', 0.58: 'a', 0.59: 'Lc', 0.6: 'Fe', 0.61: '7hnu–', 0.62: 'Eo', 0.63: '2', 0.64: '5bdgpqµ', 0.65: '3', 0.66: '069PST', 0.67: '48', 0.68: 'BRY', 0.69: 'KZ',
  0.7: 'AV', 0.71: 'X', 0.74: 'C', 0.75: 'D', 0.76: 'U', 0.77: 'GHN', 0.8: 'OQw', 0.9: 'Mm', 0.95: '%', 0.99: 'W',
}
const wide = new Map(Object.entries(WIDTHS).flatMap(([w, chars]) => [...chars].map(c => [c, Number(w)] as const)))
const width = (s: string) => [...s].reduce((sum, c) => sum + (wide.get(c) ?? 1), 0)

interface Line { text: string; x: number; y: number; size: number }
const block = { right: SHEET.w - SHEET.margin, top: SHEET.h - SHEET.margin - SHEET.titleH, bottom: SHEET.h - SHEET.margin }
const plain = (s: string) => s.replace(/&lt;/g, '<').replace(/&amp;/g, '&')

/** The title block's lines in sheet mm, as each format sets them. */
const formats: Record<string, (rows: [string, string][]) => Line[]> = {
  SVG: rows => [...titleBlockSVG(rows).matchAll(/<text x="([\d.]+)" y="([\d.]+)" font-size="([\d.]+)"[^>]*>([^<]*)<\/text>/g)].map(m => ({ text: plain(m[4]!), x: Number(m[1]), y: Number(m[2]), size: Number(m[3]) })),
  PNG: rows => {
    const lines: Line[] = [], k = 96 / 25.4
    const ctx = new Proxy({ font: '' }, {
      get: (_, key) => (key === 'fillText' ? (text: string, x: number, y: number) => lines.push({ text, x: x / k, y: y / k, size: parseFloat(/([\d.]+)px/.exec(_.font)![1]!) / k }) : () => undefined),
      set: (t, key, v) => { if (key === 'font') t.font = v as string; return true },
    })
    drawTitleBlockPNG(ctx as unknown as CanvasRenderingContext2D, rows, k)
    return lines
  },
}

// The longest method line: on its own sheet, the Parkinson's lens, and on the sheet with the most datasets as a worst case.
const METHOD = 'The classic rate model, simplified, beside nigra samples after quality control, mapped to the whole human brain taxonomy by MapMyCells and counted per sample by scripts/build-disease.mjs (built 2026-11-20). Kamath T, et al. Nat Neurosci 25, 588–595 (2022), doi:10.1038/s41593-022-01061-1.'
const rowsOf = (id: string): [string, string][] => {
  const d = ALL_DRAWINGS.find(x => x.id === id)!
  return [['Project', 'Brain Atlas Studio'], ['Drawing', `${d.id} ${d.name}`], ['Scale', 'Not to scale (a diagram)'], ['Date', '2026-12-27'], ...datasetRows(d.datasets), ['Method', id === 'V-12' || id === 'V-21' ? METHOD : 'Drawn from the data above.']]
}

/** Every row whole, inside the block, clear of the rows round it, with its license key beside its first line. */
function check(rows: [string, string][], lines: Line[]) {
  const credits = lines.filter(l => l.x > 170), keys = lines.filter(l => l.x > 140 && l.x < 170)
  // Nothing is left out: the lines, read in order, are the rows' texts.
  expect(credits.map(l => l.text).join(' ')).toBe(rows.slice(4).map(r => r[1]).join(' '))
  for (const l of credits) {
    expect(l.x + width(l.text) * l.size, l.text).toBeLessThanOrEqual(block.right)
    expect(l.size).toBeGreaterThan(1.58)
    expect(l.y).toBeGreaterThan(block.top)
    expect(l.y).toBeLessThanOrEqual(block.bottom - 1.5)
  }
  credits.forEach((l, i) => { if (i) expect(l.y - credits[i - 1]!.y, l.text).toBeGreaterThan(l.size * 1.15) })
  expect(keys.map(l => l.text)).toEqual(rows.slice(4).map(r => r[0]))
  for (const key of keys) expect(credits.some(l => Math.abs(l.y - key.y) < 0.02)).toBe(true)
}

describe.each(Object.keys(formats))('the title block in the %s', name => {
  it.each(ALL_DRAWINGS.filter(d => d.datasets.length).map(d => d.id))('keeps every license and credit of %s whole and on the sheet', id => {
    const rows = rowsOf(id)
    check(rows, formats[name]!(rows))
  })
  it('moves the rows after a long credit down, also on the sheet with the most datasets', () => {
    const rows = rowsOf('V-21'), long = rows.pop()!
    rows.splice(4, 0, long)
    check(rows, formats[name]!(rows))
  })
})
