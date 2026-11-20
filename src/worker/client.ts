// Page side of the data worker: one request per section (or per set of 3D
// surfaces), cancellable, with progress reports.
import type { DataIndex } from '../data/dataIndex'
import type { AnySpecies, SectionData } from '../data/types'
import type { Mesh } from '../geom/surface'
import type { WorkerRequest, WorkerResponse } from './protocol'

export interface LoadProgress { loaded: number; total: number; stage: string }
export interface MeshResult { meshes: Mesh[]; bytes: number; ms: number }
interface Pending { resolve: (d: unknown) => void; reject: (e: Error) => void; onProgress: (p: LoadProgress) => void }

export class DataClient {
  private worker: Worker
  private nextId = 1
  private pending = new Map<number, Pending>()
  private cleared = new Map<number, () => void>()

  constructor() {
    this.worker = new Worker(new URL('./data.worker.ts', import.meta.url), { type: 'module' })
    this.worker.onmessage = (e: MessageEvent<WorkerResponse>) => {
      const msg = e.data
      if (msg.type === 'cleared') { this.cleared.get(msg.id)?.(); this.cleared.delete(msg.id); return }
      const p = this.pending.get(msg.id)
      if (!p) return
      if (msg.type === 'progress') p.onProgress({ loaded: msg.loaded, total: msg.total, stage: msg.stage })
      else if (msg.type === 'loaded') { this.pending.delete(msg.id); p.resolve(msg.data) }
      else if (msg.type === 'meshes-loaded') { this.pending.delete(msg.id); p.resolve({ meshes: msg.meshes, bytes: msg.bytes, ms: msg.ms } satisfies MeshResult) }
      else if (msg.type === 'error') { this.pending.delete(msg.id); p.reject(new Error(msg.message)) }
    }
    // If the worker fails to start or crashes, say so instead of loading forever.
    this.worker.onerror = (e: ErrorEvent) => {
      e.preventDefault()
      const err = new Error(`The data reader stopped (${e.message || 'unknown error'}). Reload the page to try again.`)
      for (const p of this.pending.values()) p.reject(err)
      this.pending.clear()
      for (const done of this.cleared.values()) done()
      this.cleared.clear()
    }
  }

  private request<T>(msg: (id: number) => WorkerRequest, onProgress: (p: LoadProgress) => void): { promise: Promise<T>; cancel: () => void } {
    const id = this.nextId++
    const promise = new Promise<T>((resolve, reject) => { this.pending.set(id, { resolve: resolve as (d: unknown) => void, reject, onProgress }) })
    this.worker.postMessage(msg(id))
    return {
      promise,
      cancel: () => {
        if (!this.pending.has(id)) return
        this.pending.delete(id)
        this.worker.postMessage({ type: 'cancel', id } satisfies WorkerRequest)
      },
    }
  }

  load(species: AnySpecies, label: string, index: DataIndex, onProgress: (p: LoadProgress) => void, opts: { genes?: boolean } = {}) {
    return this.request<SectionData>(id => ({ type: 'load', id, species, label, index, genes: opts.genes }), onProgress)
  }

  meshes(index: DataIndex, onProgress: (p: LoadProgress) => void) {
    return this.request<MeshResult>(id => ({ type: 'meshes', id, index }), onProgress)
  }

  clearCache(): Promise<void> {
    const id = this.nextId++
    return new Promise(resolve => {
      this.cleared.set(id, resolve)
      this.worker.postMessage({ type: 'clear-cache', id } satisfies WorkerRequest)
    })
  }
}
