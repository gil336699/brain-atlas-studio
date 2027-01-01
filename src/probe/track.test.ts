import { afterEach, describe, expect, it, vi } from 'vitest'
import { GROUP_INDEX } from '../data/groups'
import type { SectionData } from '../data/types'
import { collisions } from '../draw/collisions.testkit'
import { sheetFromBuild, sheet3DSVG } from '../export/sheet3d'
import { ALL_DRAWINGS, DRAWINGS, EXPERIMENTS, drawingById, stepDrawing } from '../views/drawings'
import { buildTrack, METHOD_PROBE } from './build'
import { ProbeSound } from './sound'
import { bestEntry, judge, passedText, pathAt, tissueAt, voiceOf } from './track'

/** A 6 x 6 mm block of tissue, a cell every 0.03 mm; from 2 to 4 mm down, in its left half, it is striatum. */
function block(o: { tubercle?: boolean } = {}): SectionData {
  const n = 200 * 200, x = new Float32Array(n), y = new Float32Array(n), group = new Uint8Array(n), striatal = new Uint8Array(n), tubercle = new Uint8Array(n)
  for (let i = 0; i < n; i++) {
    x[i] = (i % 200) * 0.03; y[i] = 1 + Math.floor(i / 200) * 0.03
    const depth = y[i]! - 1, inside = x[i]! < 3 && depth >= 2 && depth < 4, tub = !!o.tubercle && x[i]! < 3 && depth >= 4.5
    striatal[i] = inside ? 1 : 0
    tubercle[i] = tub ? 1 : 0
    group[i] = inside || tub ? (i % 2 ? GROUP_INDEX.d1 : GROUP_INDEX.d2) : i % 3 ? GROUP_INDEX.neu : GROUP_INDEX.oligo
  }
  return {
    species: 'mouse', label: 'b', title: 'Section', n, x, y, group, conf: new Uint8Array(n).fill(90), subclassIndex: new Uint16Array(n), subclasses: ['a'], bbox: [0, 1, 6, 7],
    lines: [{ cls: 'outline', pts: Float32Array.from([0, 1, 6, 1, 6, 7, 0, 7]), closed: true }], tags: [{ text: 'Olfactory tubercle', x: 1, y: 6 }], midline: null, composition: [], striatal, tubercle, datasets: [], bytes: 0, fromCache: false, ms: 0,
  }
}

describe('X-01, the needle’s path', () => {
  const d = block()
  it('starts and ends at the outline, and is null beside the tissue', () => {
    expect(tissueAt(d, 1.5)).toEqual([1, 7])
    expect(tissueAt(d, 6.5)).toBeNull()
    expect(pathAt(d, -1)).toBeNull()
  })
  it('passes the cells within its reach, from the surface down', () => {
    const p = pathAt(d, 1.5)!
    expect(p.cells.length).toBeGreaterThan(150)
    expect(p.cells.every(c => Math.abs(c.dx) <= 0.02)).toBe(true)
    expect(p.cells.every((c, i) => !i || c.depth >= p.cells[i - 1]!.depth)).toBe(true)
  })
  it('finds where the path enters and leaves the striatum, within one step', () => {
    const [s, ...more] = pathAt(d, 1.5)!.spans
    expect(more).toEqual([])
    expect(Math.abs(s!.from - 2)).toBeLessThanOrEqual(0.101)
    expect(Math.abs(s!.to - 4)).toBeLessThanOrEqual(0.101)
    expect(pathAt(d, 4.5)!.spans).toEqual([])
  })
  it('judges a stop: early, in, past, or a path that misses', () => {
    const p = pathAt(d, 1.5)!
    expect([1, 3, 5].map(z => judge(p, z).outcome)).toEqual(['early', 'in', 'deep'])
    expect(judge(pathAt(d, 4.5)!, 3).outcome).toBe('miss')
    expect(judge(p, 5).text).not.toMatch(/tubercle/)
  })
  it('starts on a path that meets the striatum, and says when a section has none', () => {
    expect(pathAt(d, bestEntry(d)! * 6)!.spans.length).toBeGreaterThan(0)
    expect(bestEntry({ ...d, striatal: new Uint8Array(d.n) })).toBeNull()
  })
  it('counts only the cells passed so far', () => {
    const p = pathAt(d, 1.5)!
    expect(passedText(p, 0)).toMatch(/: 0 D1 and 0 D2/)
    expect(passedText(p, 1.9)).toMatch(/: 0 D1 and 0 D2 .* [1-9]\d* other neurons/)
  })
  it('explains the same two notes in the olfactory tubercle', () => {
    const t = block({ tubercle: true })
    expect(judge(pathAt(t, 1.5)!, 5).text).toMatch(/in the olfactory tubercle/)
    // The same notes with no tubercle at the tip never name it, even where the section has one elsewhere.
    expect(judge(pathAt({ ...t, tubercle: new Uint8Array(t.n) }, 1.5)!, 5).text).not.toMatch(/tubercle/)
    expect(judge(pathAt(t, 1.5)!, 4.2).text).not.toMatch(/tubercle/)
  })
  it('gives every kind of cell its own sound, with dopamine neurons among the neurons', () => {
    expect((['d1', 'd2', 'neu', 'dopa', 'astro', 'oligo', 'vasc', 'other'] as const).map(k => voiceOf(GROUP_INDEX[k]))).toEqual(['d1', 'd2', 'neuron', 'neuron', 'other', 'other', 'other', 'other'])
  })
})

describe('X-01, the drawing', () => {
  const d = block(), p = pathAt(d, 1.5)
  it('gives nothing away before the needle stops', () => {
    const b = buildTrack(d, p, { depth: 2.6, stopped: false, marks: false }, 1200, 560)
    expect(b.dots!.map(x => x.layer)).toEqual(['needle-tip'])
    expect(b.texts.some(t => /^Striatum/.test(t.text))).toBe(false)
    expect(b.shapes!.some(s => s.layer === 'log-striatum')).toBe(false)
  })
  it('keeps the section the same size when it stops', () => {
    for (const [W, H] of [[1200, 560], [364, 400]] as const) {
      const go = (stopped: boolean) => buildTrack(d, p, { depth: 2.6, stopped, marks: false }, W, H).scales[0]!.pxPerUm
      expect(go(true)).toBe(go(false))
    }
  })
  it('keeps its texts apart at every size and depth, and says the sounds are not recordings', () => {
    for (const [W, H] of [[1400, 560], [980, 380], [740, 560], [364, 400], [294, 400]] as const) for (const depth of [0.4, 2.1, 3, 3.9, 5.8]) {
      const b = buildTrack(d, p, { depth, stopped: true, marks: false }, W, H)
      expect(collisions(b), `${W} x ${H} at ${depth}`).toEqual([])
      expect(b.texts.map(t => t.text).join(' ')).toMatch(/not recordings/)
      for (const t of b.texts) expect(t.x + (t.align === 'right' ? 0 : t.text.length * t.size * ((t.weight ?? 400) > 500 ? 0.58 : 0.5)), t.text).toBeLessThanOrEqual(W)
    }
  })
  it('exports on a sheet at a standard magnification, with its layers named', () => {
    const svg = sheet3DSVG(sheetFromBuild('X-01', (W, H, sc) => buildTrack(d, p, { depth: 3, stopped: true, marks: true }, W, H, { scale: sc }), 'mag', METHOD_PROBE), null)
    for (const id of ['needle', 'log-striatum', 'log-canonical-d2', 'tissue-outline', 'title-block']) expect(svg).toContain(`id="${id}`)
    expect(svg).toContain('X-01 Find the striatum by ear')
  })
})

describe('experiments stay apart from the set', () => {
  it('opens by its address, and leaves the set’s order alone', () => {
    expect(drawingById('X-01')?.group).toBe('Experiments')
    expect(DRAWINGS.some(x => EXPERIMENTS.includes(x))).toBe(false)
    expect(ALL_DRAWINGS).toHaveLength(DRAWINGS.length + EXPERIMENTS.length)
    expect(stepDrawing('V-17', 1)).toBe('V-01')
    expect(stepDrawing('X-01', 1)).toBe('V-01')
    expect(stepDrawing('X-01', -1)).toBe('V-17')
  })
})

describe('X-01, the sound', () => {
  afterEach(() => { vi.unstubAllGlobals() })
  /** A sound clock that starts suspended, as a browser's does before the first press. */
  const fake = () => {
    const made: string[] = [], node = () => ({ connect: (n: unknown) => n, start() {}, stop() {}, gain: { value: 0, setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {} }, frequency: { value: 0 }, Q: { value: 0 } })
    const state = { state: 'suspended', closed: false }
    class Ctx { sampleRate = 8000; currentTime = 0; destination = {}; get state() { return state.state } createDynamicsCompressor = node; createGain = node; createBiquadFilter = node
      createBuffer = (_: number, n: number) => ({ getChannelData: () => new Float32Array(n) }); createOscillator = () => { made.push('note'); return node() }; createBufferSource = () => { made.push('noise'); return node() }
      resume = () => Promise.resolve(); close = () => { state.closed = true; return Promise.resolve() } }
    vi.stubGlobal('AudioContext', Ctx)
    return { made, state }
  }
  it('saves nothing up while the browser holds the sound back, then plays', () => {
    const { made, state } = fake(), s = new ProbeSound()
    expect(s.start()).toBe(true)
    s.play('d1'); s.play('other')
    expect(made).toEqual([])
    expect(s.on).toBe(false)
    state.state = 'running'
    s.play('d1'); s.play('d2'); s.play('neuron'); s.play('other')
    expect(made).toEqual(['note', 'note', 'noise', 'noise'])
    s.stop()
    expect(state.closed).toBe(true)
  })
  it('swaps a clock that never started for a new one on a tap, and keeps a running one', () => {
    const { state } = fake(), s = new ProbeSound()
    s.start(); s.start()
    expect(state.closed).toBe(false)
    s.start(true)
    expect(state.closed).toBe(true)
    state.closed = false; state.state = 'running'
    s.start(true)
    expect(state.closed).toBe(false)
  })
  it('says so when the browser has no sound at all', () => {
    vi.stubGlobal('AudioContext', undefined)
    expect(new ProbeSound().start()).toBe(false)
  })
})
