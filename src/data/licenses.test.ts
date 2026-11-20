import { describe, expect, it } from 'vitest'
import { DATASETS, SECTION_DATASETS, strictest } from './licenses'

describe('license registry', () => {
  it('lists every dataset a view uses, with all credit fields filled', () => {
    for (const ids of Object.values(SECTION_DATASETS)) {
      for (const id of ids) {
        const d = DATASETS[id]
        expect(d, id).toBeDefined()
        for (const key of ['title', 'release', 'licenseLabel', 'licenseNote', 'credit', 'citation', 'cite', 'source'] as const) {
          expect(d[key].trim().length, `${id}.${key}`).toBeGreaterThan(0)
        }
        expect(d.source.startsWith('https://'), `${id}.source`).toBe(true)
      }
    }
  })
  it('keeps each id equal to its key', () => {
    for (const [key, d] of Object.entries(DATASETS)) expect(d.id).toBe(key)
  })
  it('reports the strictest license for a pane', () => {
    expect(strictest(['zhuang-abca-1'])).toBe('cc-by')
    expect(strictest(['zhuang-abca-1', 'wmb-taxonomy'])).toBe('cc-by-nc')
    // The atlas region names are under the Allen terms of use (non-commercial).
    expect(strictest(SECTION_DATASETS.mouse)).toBe('allen-terms')
    expect(strictest(SECTION_DATASETS.human)).toBe('cc-by-nc')
  })
  it('has no dataset left unconfirmed, and dates every release', () => {
    for (const d of Object.values(DATASETS)) {
      expect(d.license, d.id).not.toBe('not-confirmed')
      expect(d.release, d.id).toMatch(/\d{4}-\d{2}-\d{2}/)
    }
  })
})
