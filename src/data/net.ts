// Network access: byte-range reads from the Allen Brain Cell Atlas bucket,
// with a browser cache (IndexedDB), so a section is downloaded once. Each
// range read checks the file's ETag against the index: if the source file
// changed, the app says so instead of reading the wrong rows.
import type { FileRef } from './dataIndex'

const DB = 'brain-atlas-studio', STORE = 'bytes', VERSION = 1

// Storage can be missing or refuse (private modes, blocked site data, quota):
// every cache step then quietly does nothing and the app reads from the network.
function openDb(): Promise<IDBDatabase | null> {
  return new Promise(resolve => {
    try {
      if (typeof indexedDB === 'undefined') { resolve(null); return }
      const req = indexedDB.open(DB, VERSION)
      req.onupgradeneeded = () => { req.result.createObjectStore(STORE) }
      req.onsuccess = () => resolve(req.result)
      req.onerror = () => resolve(null)
      req.onblocked = () => resolve(null)
    } catch { resolve(null) }
  })
}
let dbPromise: Promise<IDBDatabase | null> | null = null
const db = () => (dbPromise ??= openDb())

/** Run one IndexedDB transaction; resolves `fallback` on any failure. */
async function withStore<T>(mode: IDBTransactionMode, fallback: T, run: (s: IDBObjectStore, done: (v: T) => void) => void): Promise<T> {
  const d = await db()
  if (!d) return fallback
  return new Promise<T>(resolve => {
    try {
      const tx = d.transaction(STORE, mode)
      tx.onerror = () => resolve(fallback)
      tx.onabort = () => resolve(fallback)
      run(tx.objectStore(STORE), resolve)
    } catch { resolve(fallback) }
  })
}
const cacheGet = (key: string) => withStore<ArrayBuffer | undefined>('readonly', undefined, (s, done) => {
  const req = s.get(key)
  req.onsuccess = () => done(req.result as ArrayBuffer | undefined)
})
const cachePut = (key: string, buf: ArrayBuffer) => withStore<void>('readwrite', undefined, (s, done) => {
  s.put(buf, key)
  s.transaction.oncomplete = () => done()
})
/** Derived data kept by key (such as the atlas label grid), in the same browser store. */
export const cacheGetBytes = cacheGet
export const cachePutBytes = cachePut
export const clearCache = () => withStore<void>('readwrite', undefined, (s, done) => {
  s.clear()
  s.transaction.oncomplete = () => done()
})

export interface NetStats { bytes: number; cached: number }
export interface Net {
  range(file: FileRef, start: number, end: number, onBytes: (n: number) => void): Promise<Uint8Array>
  text(path: string): Promise<string>
  stats: NetStats
  /** Aborted when the load is cancelled; loaders check it between steps. */
  signal?: AbortSignal
}

/** Read a body of exactly `expected` bytes into one buffer; stop early if it runs longer. */
async function readAll(res: Response, onBytes: (n: number) => void, expected: number, what: string): Promise<Uint8Array> {
  if (!res.body) { const b = new Uint8Array(await online(res.arrayBuffer())); onBytes(b.length); return b }
  const out = new Uint8Array(expected)
  let got = 0
  const reader = res.body.getReader()
  for (;;) {
    const { value, done } = await online(reader.read())
    if (done) break
    if (got + value.length > expected) { void reader.cancel(); throw new Error(`${what} sent more than the ${expected} bytes asked for.`) }
    out.set(value, got)
    got += value.length
    onBytes(value.length)
  }
  return got === expected ? out : out.subarray(0, got)
}
export const ATLAS = 'The Allen Brain Cell Atlas', CELL_TYPES = 'The Allen Cell Types Database', APP_FILES = 'The app’s own data file'
/**
 * Waits for a request, or for its body. When the network fails, says so in
 * words, not in the browser's ("Failed to fetch", "Load failed"). A cancel
 * stays a cancel, and the app's own errors pass through.
 */
export async function online<T>(job: Promise<T>, who: string = ATLAS, signal?: AbortSignal | null): Promise<T> {
  try { return await job } catch (err) {
    if (signal?.aborted || !(err instanceof TypeError)) throw err
    throw new Error(`${who} could not be reached. Check your internet connection, then try again.`, { cause: err })
  }
}
export const reach = (url: string, init?: RequestInit, who?: string): Promise<Response> => online(fetch(url, init), who, init?.signal)
/** ETags compare without quotes or the weak-validator prefix a proxy may add. */
export const sameEtag = (a: string, b: string) => a.replace(/^W\//, '').replaceAll('"', '') === b.replace(/^W\//, '').replaceAll('"', '')

export function createNet(bucket: string, signal?: AbortSignal): Net {
  const stats: NetStats = { bytes: 0, cached: 0 }
  return {
    stats,
    signal,
    async range(file, start, end, onBytes) {
      const key = `${file.etag}|${file.path}|${start}-${end}`
      const hit = await cacheGet(key)
      if (hit) { stats.cached += hit.byteLength; onBytes(hit.byteLength); return new Uint8Array(hit) }
      const res = await reach(`${bucket}/${file.path}`, { headers: { Range: `bytes=${start}-${end - 1}` }, signal })
      // A 200 means the whole file is on its way: stop it before saying why.
      if (res.status !== 206) { void res.body?.cancel(); throw new Error(`The Allen Brain Cell Atlas answered ${res.status} to a partial read of ${file.path}.`) }
      const etag = res.headers.get('etag') ?? ''
      if (etag && file.etag && !sameEtag(etag, file.etag)) { void res.body?.cancel(); throw new Error(`${file.path} has changed since the data index was built. The app needs a new data index.`) }
      const bytes = await readAll(res, onBytes, end - start, file.path)
      if (bytes.length !== end - start) throw new Error(`Expected ${end - start} bytes from ${file.path}, got ${bytes.length}.`)
      stats.bytes += bytes.length
      void cachePut(key, bytes.slice().buffer)
      return bytes
    },
    async text(path) {
      const key = `text|${path}`
      const hit = await cacheGet(key)
      if (hit) { stats.cached += hit.byteLength; return new TextDecoder().decode(hit) }
      const res = await reach(`${bucket}/${path}`, { signal })
      if (!res.ok) throw new Error(`The Allen Brain Cell Atlas answered ${res.status} for ${path}.`)
      const buf = await online(res.arrayBuffer(), ATLAS, signal)
      stats.bytes += buf.byteLength
      void cachePut(key, buf)
      return new TextDecoder().decode(buf)
    },
  }
}

/** Run async jobs with at most `limit` in flight. After one fails, no new job starts. */
export async function pool<T, R>(items: T[], limit: number, job: (t: T) => Promise<R>): Promise<R[]> {
  const out = new Array<R>(items.length)
  let next = 0, failed = false
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (!failed && next < items.length) {
      const i = next++
      try { out[i] = await job(items[i]!) } catch (err) { failed = true; throw err }
    }
  })
  await Promise.all(workers)
  return out
}

/** Let queued messages (such as a cancel) through during a long read. */
export const yieldToEvents = () => new Promise<void>(resolve => setTimeout(resolve, 0))
/** Throw if the load was cancelled. */
export function checkCancelled(net: Net): void {
  if (net.signal?.aborted) throw new DOMException('The load was cancelled.', 'AbortError')
}
