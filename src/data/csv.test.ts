import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { bool, cat, countRows, num, parseBlock, parseNumber, str } from './csv'

const enc = new TextEncoder()

describe('parseNumber', () => {
  const p = (s: string) => { const b = enc.encode(s); return parseNumber(b, 0, b.length) }
  it('reads plain, signed, decimal and exponent numbers', () => {
    expect(p('42')).toBe(42)
    expect(p('-3.5')).toBeCloseTo(-3.5)
    expect(p('7.829530186905023')).toBeCloseTo(7.829530186905023, 9)
    expect(p('1.5e-3')).toBeCloseTo(0.0015, 9)
    expect(p('2E2')).toBe(200)
  })
  it('gives NaN for empty or text', () => {
    expect(p('')).toBeNaN()
    expect(p('abc')).toBeNaN()
    expect(p('1.2x')).toBeNaN()
  })
})

describe('parseBlock', () => {
  it('parses the real Zhuang-ABCA-1 rows in the fixture', () => {
    const lines = readFileSync(new URL('../../test-fixtures/zhuang-cells.csv', import.meta.url), 'utf8').split('\n')
    const header = lines[0]!.split(',')
    const block = enc.encode(lines.slice(1).join('\n'))
    const b = parseBlock(block, header, [
      { name: 'cell_label', kind: 'str' },
      { name: 'brain_section_label', kind: 'cat' },
      { name: 'x', kind: 'num' },
      { name: 'high_quality_transfer', kind: 'bool' },
    ])
    expect(b.rows).toBe(countRows(block))
    expect(b.rows).toBeGreaterThan(3)
    expect(str(b, 'cell_label')[0]).toBe('182941331246012878296807398333956011710')
    expect(cat(b, 'brain_section_label').dict).toEqual(['Zhuang-ABCA-1.089'])
    expect(num(b, 'x')[0]).toBeCloseTo(0.6825221154944893, 6)
    expect(bool(b, 'high_quality_transfer')[0]).toBe(1)
  })
  it('handles quotes, CRLF, empty fields and a missing final newline', () => {
    const header = ['a', 'b', 'c']
    const block = enc.encode('1,"x, y",True\r\n,"say ""hi""",False\r\n3,plain,')
    const b = parseBlock(block, header, [{ name: 'a', kind: 'num' }, { name: 'b', kind: 'str' }, { name: 'c', kind: 'bool' }])
    expect(b.rows).toBe(3)
    expect(Array.from(num(b, 'a'))).toEqual([1, NaN, 3])
    expect(str(b, 'b')).toEqual(['x, y', 'say "hi"', 'plain'])
    expect(Array.from(bool(b, 'c'))).toEqual([1, 0, 0])
  })
  it('names a missing column clearly', () => {
    expect(() => parseBlock(enc.encode('1\n'), ['a'], [{ name: 'z', kind: 'num' }])).toThrow('Column "z" is not in this table.')
  })
  it('keeps escaped quotes inside a field, with commas and newlines after them', () => {
    const b = parseBlock(enc.encode('1,"a ""b, c"" d",x\n2,"p ""q""\nr",y\n'), ['n', 's', 't'], [
      { name: 'n', kind: 'num' }, { name: 's', kind: 'str' }, { name: 't', kind: 'str' },
    ])
    expect(b.rows).toBe(2)
    expect(str(b, 's').slice(0, 2)).toEqual(['a "b, c" d', 'p "q"\nr'])
    expect(str(b, 't').slice(0, 2)).toEqual(['x', 'y'])
    expect(num(b, 'n')[1]).toBe(2)
  })
})
