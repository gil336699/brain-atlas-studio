// The Allen mouse brain atlas (CCF 2020) annotation volume, read in the
// browser. The source is a 27.5 MB gzip NIfTI at 10 µm (1320 x 800 x 1140
// voxels, 2.4 GB unpacked), with left-to-right as the slowest axis. One
// hemisphere is the first half of the stream, so the read stops there: about
// 14 MB downloaded, unpacked on the fly and sampled every 40 µm into a small
// grid of parcellation indices. The grid is kept in the browser, so this
// happens once.
import type { FileRef } from './dataIndex'
import { cacheGetBytes, cachePutBytes, checkCancelled, online, reach, sameEtag, ATLAS, type Net } from './net'

/** A label grid: value = parcellation index, axes x = AP, y = DV, z = ML, in steps of `step` µm. */
export interface LabelVolume { w: number; h: number; d: number; step: number; data: Uint16Array }

export const CCF_VOLUME_STRIDE = 4
/** Voxels (10 µm) from the left edge to the midline: one hemisphere. */
export const CCF_HALF = 570

/**
 * Samples a streamed NIfTI-1 volume of uint16 labels: feed it unpacked bytes
 * in any chunk sizes; it keeps every `stride`-th voxel along each axis for the
 * slowest-axis planes below `kMax`, and says when it has all it needs.
 */
export class NiftiSampler {
  private head = new Uint8Array(352)
  private headLen = 0
  private dims: [number, number, number] | null = null
  private skip = 0
  private pos = 0 // voxel-data bytes seen
  private odd = -1 // a byte left over from a chunk that split a voxel
  out: LabelVolume | null = null
  done = false

  constructor(private stride: number, private kMax: number) {}

  push(chunk: Uint8Array): void {
    let c = chunk
    if (this.done) return
    if (!this.dims) {
      const need = 352 - this.headLen
      this.head.set(c.subarray(0, need), this.headLen)
      this.headLen += Math.min(need, c.length)
      if (this.headLen < 352) return
      c = c.subarray(need)
      const v = new DataView(this.head.buffer)
      if (v.getInt32(0, true) !== 348) throw new Error('The atlas volume is not a NIfTI-1 file this app can read.')
      const datatype = v.getInt16(70, true)
      if (datatype !== 512) throw new Error(`The atlas volume holds data type ${datatype}; this app reads unsigned 16-bit labels.`)
      const ni = v.getInt16(42, true), nj = v.getInt16(44, true), nk = v.getInt16(46, true)
      this.dims = [ni, nj, nk]
      this.skip = Math.max(0, Math.round(v.getFloat32(108, true)) - 352)
      const s = this.stride, kEnd = Math.min(this.kMax, nk)
      this.out = { w: Math.ceil(ni / s), h: Math.ceil(nj / s), d: Math.ceil(kEnd / s), step: s * 10, data: new Uint16Array(Math.ceil(ni / s) * Math.ceil(nj / s) * Math.ceil(kEnd / s)) }
    }
    if (this.skip) { const n = Math.min(this.skip, c.length); this.skip -= n; c = c.subarray(n) }
    if (!c.length) return
    const [ni, nj] = this.dims, s = this.stride, out = this.out!
    const kEnd = Math.min(this.kMax, this.dims[2])
    let b = 0
    // A voxel split across chunks.
    if (this.odd >= 0) { this.store((this.pos - 1) / 2, this.odd | (c[0]! << 8)); this.odd = -1; b = 1; this.pos += 1 }
    const rowBytes = ni * 2
    while (b + 1 < c.length) {
      const v = this.pos / 2
      const i = v % ni, rest = (v - i) / ni, j = rest % nj, k = (rest - j) / nj
      if (k >= kEnd) { this.done = true; return }
      // Rows (and whole planes) that are not sampled are skipped in one step.
      const inRow = rowBytes - i * 2
      const avail = c.length - b
      if (k % s || j % s) { const n = Math.min(inRow, avail - (avail % 2)); b += n; this.pos += n; continue }
      const n = Math.min(inRow, avail - (avail % 2))
      const first = (i + s - 1) - ((i + s - 1) % s) // next sampled column
      const base = ((k / s) * out.h + j / s) * out.w
      for (let col = first; col < i + n / 2; col += s) {
        const at = b + (col - i) * 2
        out.data[base + col / s] = c[at]! | (c[at + 1]! << 8)
      }
      b += n; this.pos += n
    }
    if (b < c.length) { this.odd = c[b]!; this.pos += 1 }
  }

  private store(v: number, value: number) {
    const [ni, nj] = this.dims!, s = this.stride, out = this.out!
    const i = v % ni, rest = (v - i) / ni, j = rest % nj, k = (rest - j) / nj
    if (k >= Math.min(this.kMax, this.dims![2])) { this.done = true; return }
    if (i % s || j % s || k % s) return
    out.data[((k / s) * out.h + j / s) * out.w + i / s] = value
  }
}

const gridKey = (file: FileRef) => `grid|${file.etag}|${file.path}|s${CCF_VOLUME_STRIDE}|k${CCF_HALF}`

/** Load one hemisphere of the CCF annotation as a 40 µm label grid, from the browser cache if it is there. */
export async function loadCcfHemisphere(file: FileRef, bucket: string, net: Net, progress: (loaded: number, total: number, stage: string) => void): Promise<LabelVolume> {
  const key = gridKey(file)
  const hit = await cacheGetBytes(key)
  if (hit) {
    const meta = new DataView(hit, 0, 16)
    const w = meta.getUint32(0, true), h = meta.getUint32(4, true), d = meta.getUint32(8, true), step = meta.getUint32(12, true)
    net.stats.cached += hit.byteLength
    return { w, h, d, step, data: new Uint16Array(hit.slice(16)) }
  }
  const res = await reach(`${bucket}/${file.path}`, { signal: net.signal })
  if (!res.ok || !res.body) throw new Error(`The Allen Brain Cell Atlas answered ${res.status} for ${file.path}.`)
  const etag = res.headers.get('etag') ?? ''
  if (etag && file.etag && !sameEtag(etag, file.etag)) { void res.body.cancel(); throw new Error(`${file.path} has changed since the data index was built. The app needs a new data index.`) }
  // About half the file holds one hemisphere.
  const expected = Math.round(file.size * (CCF_HALF / 1140))
  let got = 0
  const counted = res.body.pipeThrough(new TransformStream<Uint8Array, Uint8Array>({
    transform(chunk, ctrl) { got += chunk.length; progress(Math.min(got, expected), expected, 'Downloading the atlas volume'); ctrl.enqueue(chunk) },
  }))
  const reader = counted.pipeThrough(new DecompressionStream('gzip') as unknown as ReadableWritablePair<Uint8Array, Uint8Array>).getReader()
  const sampler = new NiftiSampler(CCF_VOLUME_STRIDE, CCF_HALF)
  try {
    while (!sampler.done) {
      const { value, done } = await online(reader.read(), ATLAS, net.signal)
      if (done) break
      sampler.push(value)
      checkCancelled(net)
    }
  } finally {
    void reader.cancel().catch(() => {})
  }
  if (!sampler.out || !sampler.done) throw new Error('The atlas volume ended early.')
  net.stats.bytes += got
  const out = sampler.out
  const buf = new ArrayBuffer(16 + out.data.byteLength)
  const meta = new DataView(buf, 0, 16)
  meta.setUint32(0, out.w, true); meta.setUint32(4, out.h, true); meta.setUint32(8, out.d, true); meta.setUint32(12, out.step, true)
  new Uint16Array(buf, 16).set(out.data)
  void cachePutBytes(key, buf)
  return out
}
