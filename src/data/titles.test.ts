import { describe, expect, it } from 'vitest'
import type { MouseSectionEntry } from './dataIndex'
import { mouseTitle, scoreLine } from './titles'

const entry = (z: number, ccfRows: number): MouseSectionEntry => ({ label: 'Zhuang-ABCA-1.054', rows: 100, ccfRows, z, striatum: 0, ranges: { cells: [0, 10], ccf: ccfRows ? [0, 10] : null } })

describe('section titles', () => {
  it('gives the atlas position and an approximate bregma position', () => {
    expect(mouseTitle(53, 147, entry(4.58, 100))).toBe('Section 54 of 147, CCF AP 4.6 mm (about bregma +0.8 mm)')
    expect(mouseTitle(80, 147, entry(6.27, 100))).toBe('Section 81 of 147, CCF AP 6.3 mm (about bregma −0.9 mm)')
    expect(mouseTitle(60, 147, entry(5.41, 100))).toBe('Section 61 of 147, CCF AP 5.4 mm (at about bregma)')
  })
  it('never prints a placeholder position for an unregistered section', () => {
    const t = mouseTitle(0, 147, entry(0, 0))
    expect(t).toBe('Section 1 of 147, not registered to the atlas')
    expect(t).not.toMatch(/mm/)
  })
  it('explains the mouse score floor instead of claiming every call is sure', () => {
    expect(scoreLine('mouse', { share: 0, min: 0.8 })).toBe('Lowest score 0.80: the release leaves out cells that scored under 0.80')
    expect(scoreLine('human', { share: 0.034, min: 0.12 })).toBe('3.4 % score below 0.70')
    expect(scoreLine('human', { share: 0.034, min: 0.12 })).not.toMatch(/sure/)
  })
})
