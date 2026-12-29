import { afterEach, describe, expect, it, vi } from 'vitest'
import { loadNeuron } from './neurons'
import { createNet, pool, sameEtag } from './net'

const file = { path: 'metadata/x.csv', size: 100, etag: 'abc' }
const stream = (bytes: number, onCancel: () => void) => new ReadableStream<Uint8Array>({
  pull(c) { c.enqueue(new Uint8Array(bytes)); c.close() },
  cancel: onCancel,
})

afterEach(() => { vi.unstubAllGlobals() })

describe('network reads', () => {
  it('starts no new job after one fails', async () => {
    let started = 0
    const run = pool(Array.from({ length: 10 }, (_, i) => i), 2, async i => {
      started++
      await new Promise(r => setTimeout(r, 5))
      if (i === 1) throw new Error('block 1 failed')
      return i
    })
    await expect(run).rejects.toThrow('block 1 failed')
    await new Promise(r => setTimeout(r, 40))
    expect(started).toBeLessThanOrEqual(3)
  })
  it('compares ETags without quotes or a weak prefix', () => {
    expect(sameEtag('W/"abc"', 'abc')).toBe(true)
    expect(sameEtag('"abc"', 'abd')).toBe(false)
  })
  it('stops a 200 reply instead of streaming the whole file', async () => {
    const cancel = vi.fn()
    vi.stubGlobal('fetch', vi.fn(async () => new Response(stream(10, cancel), { status: 200 })))
    await expect(createNet('https://bucket').range(file, 0, 10, () => {})).rejects.toThrow('answered 200')
    expect(cancel).toHaveBeenCalled()
  })
  it('says clearly when a reply runs longer than asked', async () => {
    const cancel = vi.fn()
    vi.stubGlobal('fetch', vi.fn(async () => new Response(stream(12, cancel), { status: 206, headers: { etag: '"abc"' } })))
    await expect(createNet('https://bucket').range(file, 0, 10, () => {})).rejects.toThrow('sent more than the 10 bytes asked for')
  })
  it('reads an exact reply, accepting a weak ETag from a proxy', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(stream(10, () => {}), { status: 206, headers: { etag: 'W/"abc"' } })))
    const got = await createNet('https://bucket').range(file, 0, 10, () => {})
    expect(got.length).toBe(10)
  })
  it('says in plain words that the atlas could not be reached, and lets a cancel stay a cancel', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')))
    await expect(createNet('https://example.org').text('a.csv')).rejects.toThrow(/could not be reached. Check your internet connection/)
    await expect(createNet('https://example.org').range(file, 0, 10, () => {})).rejects.toThrow(/could not be reached/)
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new DOMException('stop', 'AbortError')))
    await expect(createNet('https://example.org').text('a.csv')).rejects.toMatchObject({ name: 'AbortError' })
    // Lost part way through a body, and a different source by its own name.
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ status: 206, headers: new Headers({ etag: 'abc' }), body: new ReadableStream({ pull(c) { c.error(new TypeError('network error')) } }) }))
    await expect(createNet('https://example.org').range(file, 0, 10, () => {})).rejects.toThrow(/could not be reached/)
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Load failed')))
    await expect(loadNeuron(1)).rejects.toThrow(/^The Allen Cell Types Database could not be reached/)
  })
})
