import { gunzipSync, gzipSync } from 'node:zlib'
import { describe, expect, it } from 'vitest'
import { NiftiSampler } from './volume'

/** A tiny NIfTI-1 uint16 volume whose voxel value encodes its position. */
function nifti(ni: number, nj: number, nk: number, extension = 0): Uint8Array {
  const vox = 352 + extension
  const buf = new Uint8Array(vox + ni * nj * nk * 2)
  const v = new DataView(buf.buffer)
  v.setInt32(0, 348, true)
  v.setInt16(40, 3, true); v.setInt16(42, ni, true); v.setInt16(44, nj, true); v.setInt16(46, nk, true)
  v.setInt16(70, 512, true); v.setInt16(72, 16, true)
  v.setFloat32(108, vox, true)
  const value = (i: number, j: number, k: number) => (i + 7 * j + 31 * k) % 65536
  for (let k = 0; k < nk; k++) for (let j = 0; j < nj; j++) for (let i = 0; i < ni; i++) v.setUint16(vox + 2 * ((k * nj + j) * ni + i), value(i, j, k), true)
  return buf
}
const value = (i: number, j: number, k: number) => (i + 7 * j + 31 * k) % 65536

describe('atlas volume sampler', () => {
  it('keeps every 4th voxel of the planes asked for, whatever the chunk sizes', () => {
    const ni = 13, nj = 9, nk = 10, s = 4, kMax = 6
    const raw = gunzipSync(gzipSync(nifti(ni, nj, nk, 16)))
    for (const size of [1, 3, 7, 64, 1000, raw.length]) {
      const sm = new NiftiSampler(s, kMax)
      for (let o = 0; o < raw.length && !sm.done; o += size) sm.push(raw.subarray(o, o + size))
      expect(sm.done, `chunk ${size}`).toBe(true)
      const out = sm.out!
      expect([out.w, out.h, out.d, out.step]).toEqual([4, 3, 2, 40])
      for (let k = 0; k < out.d; k++) for (let j = 0; j < out.h; j++) for (let i = 0; i < out.w; i++) {
        expect(out.data[(k * out.h + j) * out.w + i], `chunk ${size} at ${i},${j},${k}`).toBe(value(i * s, j * s, k * s))
      }
    }
  })
  it('stops reading once the hemisphere is complete', () => {
    const raw = nifti(8, 8, 8)
    const sm = new NiftiSampler(2, 4)
    let fed = 0
    for (let o = 0; o < raw.length && !sm.done; o += 50) { sm.push(raw.subarray(o, o + 50)); fed = o + 50 }
    // 4 of 8 planes are needed: the reader stops near half way.
    expect(fed).toBeLessThan(352 + 8 * 8 * 5 * 2 + 50)
  })
  it('refuses volumes it cannot read', () => {
    const raw = nifti(4, 4, 4)
    new DataView(raw.buffer).setInt16(70, 16, true) // float32
    expect(() => new NiftiSampler(2, 4).push(raw)).toThrow(/data type 16/)
  })
})
