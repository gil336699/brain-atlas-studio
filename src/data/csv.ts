// Parse a block of CSV rows fetched by byte range. A block starts at a row
// start and ends just after a newline, so it holds whole rows only. Only the
// columns asked for are decoded: numbers straight from bytes, repeated text as
// small integer codes with a dictionary, so 400,000 rows parse quickly.

export type ColumnKind = 'num' | 'cat' | 'str' | 'bool'
export interface ColumnSpec { name: string; kind: ColumnKind }
export type ParsedColumn =
  | { kind: 'num'; values: Float32Array }
  | { kind: 'cat'; codes: Uint16Array; dict: string[] }
  | { kind: 'str'; values: string[] }
  | { kind: 'bool'; values: Uint8Array }
export interface ParsedBlock { rows: number; columns: Record<string, ParsedColumn> }

const NL = 10, CR = 13, COMMA = 44, QUOTE = 34
const dec = new TextDecoder()

export function countRows(bytes: Uint8Array): number {
  let n = 0
  for (let i = 0; i < bytes.length; i++) if (bytes[i] === NL) n++
  if (bytes.length && bytes[bytes.length - 1] !== NL) n++
  return n
}

/** A number from bytes s..e (exclusive). Empty or invalid gives NaN. */
export function parseNumber(b: Uint8Array, s: number, e: number): number {
  if (s >= e) return NaN
  let i = s, sign = 1
  if (b[i] === 45) { sign = -1; i++ } else if (b[i] === 43) i++
  let v = 0, digits = 0
  while (i < e && b[i]! >= 48 && b[i]! <= 57) { v = v * 10 + (b[i]! - 48); i++; digits++ }
  if (i < e && b[i] === 46) {
    i++
    let scale = 0.1
    while (i < e && b[i]! >= 48 && b[i]! <= 57) { v += (b[i]! - 48) * scale; scale *= 0.1; i++; digits++ }
  }
  if (!digits) return NaN
  if (i < e && (b[i] === 101 || b[i] === 69)) {
    i++
    let es = 1, ev = 0
    if (b[i] === 45) { es = -1; i++ } else if (b[i] === 43) i++
    while (i < e && b[i]! >= 48 && b[i]! <= 57) { ev = ev * 10 + (b[i]! - 48); i++ }
    v *= Math.pow(10, es * ev)
  }
  return i === e ? sign * v : NaN
}

function text(b: Uint8Array, s: number, e: number): string {
  if (e > s && b[s] === QUOTE && b[e - 1] === QUOTE) return dec.decode(b.subarray(s + 1, e - 1)).replaceAll('""', '"')
  return dec.decode(b.subarray(s, e))
}

/**
 * Parse whole rows. `header` is the file's header row split on commas; it is
 * not in the block. Missing values: NaN for numbers, '' for text, 0 for bools.
 */
export function parseBlock(bytes: Uint8Array, header: string[], specs: ColumnSpec[]): ParsedBlock {
  const rows = countRows(bytes)
  const want = new Map<number, { spec: ColumnSpec; col: ParsedColumn; dict?: Map<string, number> }>()
  for (const spec of specs) {
    const idx = header.indexOf(spec.name)
    if (idx < 0) throw new Error(`Column "${spec.name}" is not in this table.`)
    const col: ParsedColumn =
      spec.kind === 'num' ? { kind: 'num', values: new Float32Array(rows).fill(NaN) }
        : spec.kind === 'cat' ? { kind: 'cat', codes: new Uint16Array(rows), dict: [] }
          : spec.kind === 'bool' ? { kind: 'bool', values: new Uint8Array(rows) }
            : { kind: 'str', values: new Array<string>(rows).fill('') }
    want.set(idx, { spec, col, dict: spec.kind === 'cat' ? new Map() : undefined })
  }
  let row = 0, field = 0, start = 0, inQuote = false
  const finish = (end: number) => {
    const w = want.get(field)
    if (!w) return
    let e = end
    if (e > start && bytes[e - 1] === CR) e--
    const c = w.col
    if (c.kind === 'num') c.values[row] = parseNumber(bytes, start, e)
    else if (c.kind === 'bool') c.values[row] = e - start >= 4 && (bytes[start] === 84 || bytes[start] === 116) ? 1 : 0
    else {
      const t = text(bytes, start, e)
      if (c.kind === 'str') c.values[row] = t
      else {
        let code = w.dict!.get(t)
        if (code === undefined) { code = c.dict.length; c.dict.push(t); w.dict!.set(t, code) }
        c.codes[row] = code
      }
    }
  }
  for (let i = 0; i <= bytes.length; i++) {
    const ch = i < bytes.length ? bytes[i] : NL
    // Inside quotes, "" is a literal quote and the field goes on; a lone quote ends it.
    if (inQuote) { if (ch === QUOTE) { if (bytes[i + 1] === QUOTE) i++; else inQuote = false } continue }
    if (ch === QUOTE && i === start) { inQuote = true; continue }
    if (ch === COMMA) { finish(i); field++; start = i + 1; continue }
    if (ch === NL) {
      if (i > start || field > 0) { finish(i); row++ }
      field = 0
      start = i + 1
      if (row >= rows) break
    }
  }
  const columns: Record<string, ParsedColumn> = {}
  for (const w of want.values()) columns[w.spec.name] = w.col
  return { rows: Math.min(row, rows), columns }
}

export function num(b: ParsedBlock, name: string): Float32Array {
  const c = b.columns[name]
  if (!c || c.kind !== 'num') throw new Error(`${name} is not a number column`)
  return c.values
}
export function cat(b: ParsedBlock, name: string): { codes: Uint16Array; dict: string[] } {
  const c = b.columns[name]
  if (!c || c.kind !== 'cat') throw new Error(`${name} is not a category column`)
  return c
}
export function str(b: ParsedBlock, name: string): string[] {
  const c = b.columns[name]
  if (!c || c.kind !== 'str') throw new Error(`${name} is not a text column`)
  return c.values
}
export function bool(b: ParsedBlock, name: string): Uint8Array {
  const c = b.columns[name]
  if (!c || c.kind !== 'bool') throw new Error(`${name} is not a yes/no column`)
  return c.values
}
