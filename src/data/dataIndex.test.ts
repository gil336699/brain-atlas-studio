import { describe, expect, it } from 'vitest'
import { checkIndex, sectionNumber } from './dataIndex'

const section = (n: string, z: number, ccfRows: number) => ({ label: `Zhuang-ABCA-1.${n}`, rows: 1, ccfRows, z, striatum: 0, ranges: { cells: [0, 1], ccf: null } })
const index = (sections: unknown[]) => ({ schema: 'brain-atlas-studio/data-index', version: 1, mouse: { sections }, human: { planes: [{}] } })

describe('data index', () => {
  it('orders mouse sections front to back by number, placeholders included', () => {
    // As in the shipped index: unregistered sections share placeholder z values.
    const ix = checkIndex(index([section('003', 0, 0), section('054', 4.58, 1), section('001', 0, 0), section('002', 0, 0), section('150', 13.46, 0)]))
    expect(ix.mouse.sections.map(s => s.label.slice(-3))).toEqual(['001', '002', '003', '054', '150'])
  })
  it('reads section numbers from labels', () => {
    expect(sectionNumber('Zhuang-ABCA-1.054')).toBe(54)
    expect(sectionNumber('odd')).toBeNaN()
  })
  it('refuses files that are not a data index', () => {
    expect(() => checkIndex({ schema: 'x' })).toThrow(/not recognised/)
    expect(() => checkIndex({ schema: 'brain-atlas-studio/data-index', version: 2 })).toThrow(/version 2/)
  })
})
