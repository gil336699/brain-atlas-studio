import { describe, expect, it } from 'vitest'
import { DATASETS, SECTION_DATASETS } from '../data/licenses'
import type { SectionData } from '../data/types'
import { paneHead, sheetLayout, sheetSVG, SHEET, titleRows } from './sheet'

function fake(species: 'mouse' | 'human', size: number): SectionData {
  const n = 400
  const x = new Float32Array(n), y = new Float32Array(n), group = new Uint8Array(n), conf = new Uint8Array(n).fill(90)
  for (let i = 0; i < n; i++) { x[i] = (i % 20) * size / 20; y[i] = Math.floor(i / 20) * size / 20; group[i] = i % 3 }
  conf[0] = 40
  return {
    species, label: species, title: 'Test', n, x, y, group, conf, subclassIndex: new Uint16Array(n), subclasses: ['A'],
    bbox: [0, 0, size, size], lines: [{ cls: 'outline', pts: Float32Array.from([0, 0, size, 0, size, size, 0, size]), closed: true }],
    tags: [{ text: 'Caudoputamen', x: size / 2, y: size / 2 }], midline: species === 'mouse' ? size / 2 : null,
    composition: [0, 0, 0, 0, 0, 0, 0, 0], datasets: SECTION_DATASETS[species], bytes: 0, fromCache: false, ms: 0,
  }
}

describe('export sheet', () => {
  const sections = [fake('human', 25), fake('mouse', 9)]
  it('picks standard magnifications that fit, one shared at true scale', () => {
    const pair = sheetLayout('pair', sections, ['d1', 'd2'])
    const scale = sheetLayout('scale', sections, ['d1', 'd2'])
    for (const p of pair.panes) {
      expect(p.section.bbox[2] * p.mag).toBeLessThanOrEqual(p.rect.w)
      expect(p.section.bbox[3] * p.mag).toBeLessThanOrEqual(p.rect.h)
    }
    expect(pair.panes[1]!.mag).toBeGreaterThan(pair.panes[0]!.mag)
    expect(new Set(scale.panes.map(p => p.mag)).size).toBe(1)
  })
  it('writes an A3 SVG with named layers and a title block naming every license and credit', () => {
    // A local date: the sheet shows the date where the user is, not in UTC.
    const layout = sheetLayout('pair', sections, ['d1', 'd2'], new Date(2026, 10, 19, 23, 30))
    const svg = sheetSVG(layout)
    expect(svg).toContain(`width="${SHEET.w}mm" height="${SHEET.h}mm"`)
    for (const id of ['human-cells-d1', 'mouse-cells-d2', 'mouse-region-lines', 'mouse-labels', 'human-scale-bar', 'title-block']) expect(svg).toContain(`id="${id}"`)
    for (const id of [...SECTION_DATASETS.mouse, ...SECTION_DATASETS.human]) {
      const credit = DATASETS[id].credit.replace(/&/g, '&amp;')
      expect(svg, id).toContain(DATASETS[id].licenseLabel)
      expect(svg, id).toContain(credit)
    }
    expect(svg).toContain('2026-11-19')
    expect(svg.split('<g ').length).toBe(svg.split('</g>').length)
  })
  it('keeps every drawing clear of its label column', () => {
    // A 25 mm human section sits at 5 : 1 (125 mm wide): centred in the whole
    // pane it ran 1 mm under the labels.
    for (const view of ['pair', 'scale', 'confidence'] as const) {
      for (const p of sheetLayout(view, sections, ['d1', 'd2']).panes) {
        const right = p.T.ox + p.section.bbox[2] * p.T.s
        expect(right, `${view} ${p.section.species}`).toBeLessThanOrEqual(p.rect.x + p.rect.w - 34)
        expect(p.T.ox + p.section.bbox[0] * p.T.s).toBeGreaterThanOrEqual(p.rect.x)
      }
    }
  })
  it('says on the confidence sheet what each score is, within the sheet margins', () => {
    const layout = sheetLayout('confidence', sections, ['d1', 'd2'])
    const svg = sheetSVG(layout)
    expect(svg).toContain('MapMyCells bootstrapping probability')
    expect(svg).toContain('Not comparable with the human score')
    for (const p of layout.panes) {
      const head = paneHead(layout, p)
      expect(head.y - 3.6).toBeGreaterThanOrEqual(SHEET.margin)
      for (const n of head.notes) expect(n.text.length * 1.12).toBeLessThanOrEqual(p.rect.w)
    }
  })
  it('sets every license key in bold, the Allen terms included', () => {
    const svg = sheetSVG(sheetLayout('pair', sections, ['d1', 'd2']))
    for (const label of ['CC BY 4.0', 'CC BY-NC 4.0', 'Allen terms of use']) expect(svg, label).toContain(`font-weight="700" fill="#1D1D1F">${label}</text>`)
  })
  it('lists each dataset once in the title block', () => {
    const rows = titleRows(sheetLayout('pair', sections, ['d1', 'd2']))
    const dataRows = rows.slice(4)
    expect(dataRows.length).toBe(SECTION_DATASETS.mouse.length + SECTION_DATASETS.human.length)
  })
  it('flags low-confidence cells in the confidence sheet', () => {
    const svg = sheetSVG(sheetLayout('confidence', sections, ['d1', 'd2']))
    expect(svg).toContain('fill="#B3241B"')
  })
})
