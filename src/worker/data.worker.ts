// The data worker: downloads and reads sections, and builds the atlas's 3D
// surfaces, off the main thread, so the page stays responsive.
import { loadPrimatePlane } from '../data/human'
import { loadAtlasMeshes, meshTransferables } from '../data/meshes'
import { loadMouseSection } from '../data/mouse'
import { clearCache, createNet } from '../data/net'
import { transferablesOf, type WorkerRequest, type WorkerResponse } from './protocol'

const controllers = new Map<number, AbortController>()
const post = (msg: WorkerResponse, transfer: Transferable[] = []) => (self as unknown as Worker).postMessage(msg, transfer)

self.onmessage = async (e: MessageEvent<WorkerRequest>) => {
  const msg = e.data
  if (msg.type === 'cancel') { controllers.get(msg.id)?.abort(); return }
  if (msg.type === 'clear-cache') { await clearCache(); post({ type: 'cleared', id: msg.id }); return }
  const ctrl = new AbortController()
  controllers.set(msg.id, ctrl)
  const t0 = performance.now()
  try {
    const net = createNet(msg.index.bucket, ctrl.signal)
    let last = 0
    const progress = (loaded: number, total: number, stage: string) => {
      const now = performance.now()
      if (now - last < 80 && loaded < total) return
      last = now
      post({ type: 'progress', id: msg.id, loaded, total, stage })
    }
    if (msg.type === 'meshes') {
      const meshes = await loadAtlasMeshes(msg.index, net, progress)
      if (!ctrl.signal.aborted) post({ type: 'meshes-loaded', id: msg.id, meshes, bytes: net.stats.bytes, ms: Math.round(performance.now() - t0) }, meshTransferables(meshes))
      return
    }
    const data = msg.species === 'mouse'
      ? await loadMouseSection(msg.index, msg.label, net, progress)
      : await loadPrimatePlane(msg.species, msg.index, msg.label, net, progress, { genes: msg.genes })
    if (!ctrl.signal.aborted) post({ type: 'loaded', id: msg.id, data }, transferablesOf(data))
  } catch (err) {
    if (!ctrl.signal.aborted) post({ type: 'error', id: msg.id, message: err instanceof Error ? err.message : String(err) })
    // Stop the rest of this load's downloads: one failed block fails the section.
    ctrl.abort()
  } finally {
    controllers.delete(msg.id)
  }
}
