// Read files from the Allen Brain Cell Atlas bucket, shared by the build scripts.
// The bucket; ABC_BUCKET points the scripts at another host (a local test server).
export const BUCKET = process.env.ABC_BUCKET ?? 'https://allen-brain-cell-atlas.s3.us-west-2.amazonaws.com'

const NL = 0x0a

/** fetch, tried again a few times when the connection drops (the bucket sometimes resets long sessions). */
async function retryFetch(url, init) {
  for (let i = 0; ; i++) {
    try { return await fetch(url, init) } catch (err) {
      if (i >= 5) throw err
      console.log(`${url.slice(-60)}: ${err.cause?.code ?? err.message}, trying again (${i + 1})`)
      await new Promise(r => setTimeout(r, 1000 * (i + 1)))
    }
  }
}

// Yields { line, start, end } for each line of a remote file, where start and
// end are absolute byte offsets (end excludes the newline). If the server drops
// the connection, reading resumes from the last whole line with a range request.
export async function* lines(path) {
  let carry = new Uint8Array(0)
  let base = 0 // absolute offset of carry[0]
  let reader = null
  let retries = 0
  const { size } = await head(path)
  const open = async () => {
    const res = await retryFetch(`${BUCKET}/${path}`, base ? { headers: { Range: `bytes=${base}-` } } : {})
    if (!res.body) throw new Error(`${path}: HTTP ${res.status} without a body`)
    // A resumed read must be the partial content asked for, from the right byte;
    // a 200 would start the file again and misalign every row after the break.
    if (base) {
      const start = Number(/bytes (\d+)-/.exec(res.headers.get('content-range') ?? '')?.[1])
      if (res.status !== 206 || start !== base) { void res.body.cancel(); throw new Error(`${path}: resume at byte ${base} answered ${res.status} from ${start}`) }
    } else if (!res.ok) throw new Error(`${path}: HTTP ${res.status}`)
    reader = res.body.getReader()
    carry = new Uint8Array(0)
  }
  await open()
  for (;;) {
    let value, done
    try {
      ;({ value, done } = await reader.read())
    } catch (err) {
      if (++retries > 20) throw err
      // A connection that closes after the last byte is just the end of the file.
      if (base + carry.length >= size) break
      console.log(`${path}: connection dropped at byte ${base.toLocaleString()}, resuming (${retries})`)
      await new Promise(r => setTimeout(r, 1000 * retries))
      await open()
      continue
    }
    if (done) {
      // A stream that ends cleanly before the file does is resumed, not taken as the end.
      if (base + carry.length >= size) break
      if (++retries > 20) throw new Error(`${path}: the stream kept ending early, at byte ${(base + carry.length).toLocaleString()} of ${size.toLocaleString()}`)
      console.log(`${path}: stream ended at byte ${(base + carry.length).toLocaleString()} of ${size.toLocaleString()}, resuming (${retries})`)
      await open()
      continue
    }
    const buf = new Uint8Array(carry.length + value.length)
    buf.set(carry, 0)
    buf.set(value, carry.length)
    let s = 0
    for (let i = 0; i < buf.length; i++) {
      if (buf[i] === NL) {
        yield { line: buf.subarray(s, i), start: base + s, end: base + i, next: base + i + 1 }
        s = i + 1
      }
    }
    carry = buf.slice(s)
    base += s
  }
  // A last line without a newline ends at the end of the file, not one byte past it.
  if (carry.length) yield { line: carry, start: base, end: base + carry.length, next: base + carry.length }
}

export async function head(path) {
  const res = await retryFetch(`${BUCKET}/${path}`, { method: 'HEAD' })
  if (!res.ok) throw new Error(`${path}: HTTP ${res.status}`)
  return { path, size: Number(res.headers.get('content-length')), etag: (res.headers.get('etag') || '').replaceAll('"', '') }
}

/** Splits one CSV line, keeping commas inside double quotes. */
export function splitCSV(s) {
  if (!s.includes('"')) return s.split(',')
  const out = []
  let cur = '', q = false
  for (let i = 0; i < s.length; i++) {
    const c = s[i]
    if (q) {
      if (c === '"' && s[i + 1] === '"') { cur += '"'; i++ }
      else if (c === '"') q = false
      else cur += c
    } else if (c === '"') q = true
    else if (c === ',') { out.push(cur); cur = '' }
    else cur += c
  }
  out.push(cur)
  return out
}

/** Reads a small remote CSV whole, as objects keyed by the header. */
export async function table(path) {
  const res = await retryFetch(`${BUCKET}/${path}`)
  if (!res.ok) throw new Error(`${path}: HTTP ${res.status}`)
  const rows = (await res.text()).replace(/\r/g, '').trim().split('\n').map(splitCSV)
  const cols = rows[0]
  return rows.slice(1).map(r => Object.fromEntries(cols.map((c, i) => [c, r[i] ?? ''])))
}
