import { describe, expect, it } from 'vitest'
import type { LabelVolume } from '../data/volume'
import { camera } from '../draw3d/engine'
import { structureMesh, type Mesh } from '../geom/surface'
import { emptyBuilt } from '../draw/chart'
import { collisions } from '../draw/collisions.testkit'
import { DATASETS } from '../data/licenses'
import { MAGS } from '../export/sheet'
import { PX_PER_MM_3D, scaleNote, sheet3DLayout, sheet3DSVG, titleRows3D } from '../export/sheet3d'
import { buildExploded, buildKeyPlan, buildOrtho, buildSeeThrough, orientationMark, type Options3D } from './build'
import { DEFAULT_VIEWS, keyPlanAreas } from './layout'

/** A toy brain on a 40 µm grid: a shell, and eight small parts at rough anatomical places. */
function toyBrain(): Record<string, Mesh> {
  const n = 64, data = new Uint16Array(n * n * n)
  const balls: [number, number, number, number, number][] = [
    [9, 20, 24, 24, 5], [1, 24, 26, 20, 7], [2, 18, 34, 24, 4], [3, 30, 30, 26, 4], [4, 33, 33, 27, 3],
    [5, 37, 36, 28, 2], [6, 42, 38, 28, 3], [7, 43, 36, 30, 2], [8, 36, 22, 30, 7],
  ]
  for (let z = 0; z < n; z++) for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    let v = Math.hypot((x - 32) / 1.4, y - 30, (z - 30) / 1.1) <= 22 ? 99 : 0
    for (const [l, cx, cy, cz, r] of balls) if (Math.hypot(x - cx, y - cy, z - cz) <= r) v = l
    data[(z * n + y) * n + x] = v
  }
  const vol: LabelVolume = { w: n, h: n, d: n, step: 40, data }
  const keys: Record<string, number> = { CP: 1, ACB: 2, GPe: 3, GPi: 4, STN: 5, SNr: 6, SNc: 7, TH: 8 }
  const m: Record<string, Mesh> = { root: structureMesh(vol, 'root', v => v !== 0, { shell: true })! }
  for (const [k, l] of Object.entries(keys)) m[k] = structureMesh(vol, k, v => v === l)!
  return m
}
const meshes = toyBrain()
const measure = (s: string) => s.length * 6.4
const opts = (o: Partial<Options3D> = {}): Options3D => ({ style: 'shaded', yaw: -40, pitch: 22, explode: 1, measure, ...o })
const inFrame = (x: number, y: number, W: number, H: number) => x >= 0 && x <= W && y >= 0 && y <= H

describe('3D drawings', () => {
  it('draws the see-through view with shade, outlines and labels inside the frame', () => {
    const b = buildSeeThrough(meshes, 1200, 640, opts(DEFAULT_VIEWS['V-07']))
    expect(b.fill).not.toBeNull()
    expect(b.strokes.some(s => s.layer === 'brain-outline' && s.dash)).toBe(true)
    expect(b.labels.length).toBeGreaterThan(2)
    for (const l of b.labels) { expect(inFrame(l.lx, l.ly, 1200, 640), l.text).toBe(true); expect(inFrame(l.ax, l.ay, 1200, 640)).toBe(true) }
    // Two columns on a wide frame: some labels each side.
    expect(new Set(b.labels.map(l => l.side)).size).toBe(2)
  })
  it('draws line art as vector paths, with the striatum in the accent', () => {
    const b = buildSeeThrough(meshes, 1000, 600, opts({ style: 'lines' }))
    expect(b.fill).toBeNull()
    expect(b.strokes.find(s => s.layer === 'CP-outline')?.color).toBe('#B3241B')
    expect(b.strokes.reduce((a, s) => a + s.pts.length, 0)).toBeGreaterThan(20)
  })
  it('numbers the parts only when fully taken apart, and keeps the frame steady', () => {
    const apart = buildExploded(meshes, 1200, 640, opts({ explode: 1 }))
    const together = buildExploded(meshes, 1200, 640, opts({ explode: 0 }))
    const inDrawing = apart.keynotes.filter(k => Number.isFinite(k.ax))
    expect(inDrawing.map(k => k.n).sort()).toEqual([1, 2, 3, 4, 5, 6, 7])
    for (const k of inDrawing) expect(inFrame(k.x, k.y, 1200, 640)).toBe(true)
    expect(together.keynotes.filter(k => Number.isFinite(k.ax))).toHaveLength(0)
    // The scale stays the same as the parts move, so the frame does not jump.
    expect(together.scales[0]!.pxPerUm).toBeCloseTo(apart.scales[0]!.pxPerUm, 9)
  })
  it('draws three views at one scale, with the striatum hidden lines dashed', () => {
    const b = buildOrtho(meshes, 1200, 640, opts())
    for (const v of ['plan', 'side', 'end']) expect(b.strokes.some(s => s.layer === `${v}-brain-outline`), v).toBe(true)
    expect(b.strokes.some(s => s.layer.endsWith('-hidden') && s.dash && s.pts.length)).toBe(true)
    expect(b.scales).toHaveLength(1)
  })
  it('marks the section on the key plan where its atlas position is, and nowhere if it has none', () => {
    const W = 1200, H = 600, area = keyPlanAreas(W, H).plan
    const b = buildKeyPlan(meshes, W, H, opts({ sectionAp: 1500 }), area)
    expect(b.ap!.fromX(b.ap!.toX(1500))).toBeCloseTo(1500, 6)
    const line = b.strokes.find(s => s.layer === 'section-line')!
    expect(line.pts[0]![0]).toBeCloseTo(b.ap!.toX(1500), 6)
    expect(b.marks).toHaveLength(2)
    // Nose to the left: a front position sits left of a back one.
    expect(b.ap!.toX(500)).toBeLessThan(b.ap!.toX(2000))
    const none = buildKeyPlan(meshes, W, H, opts({ sectionAp: null }), area)
    expect(none.strokes.some(s => s.layer === 'section-line')).toBe(false)
    expect(none.marks).toHaveLength(0)
  })
  it('exports at a standard magnification that fits the sheet, naming every dataset', () => {
    for (const id of ['V-05', 'V-06', 'V-07'] as const) {
      const s = sheet3DLayout(id, meshes, DEFAULT_VIEWS['V-05'], measure, { date: new Date(2026, 10, 20) })
      expect(MAGS).toContain(s.mag)
      const rows = titleRows3D(s)
      expect(rows.find(r => r[0] === 'Scale')![1]).toMatch(/:/)
      for (const ds of ['allen-ccf-2020-volume', 'allen-ccf-2020'] as const) expect(rows.some(r => r[1].includes(DATASETS[ds].title)), ds).toBe(true)
      const svg = sheet3DSVG(s, null)
      for (const layer of ['heading', 'title-block', 'scale-bar', 'magnification']) expect(svg, `${id} ${layer}`).toContain(`id="${layer}"`)
      expect(svg).toContain('2026-11-20')
      expect(svg.split('<g ').length).toBe(svg.split('</g>').length)
    }
  })
})

describe('clear text at every size (QA of 2026-12-29)', () => {
  const frames: [number, number][] = [[1414, 560], [998, 400], [818, 340], [742, 650], [364, 560], [294, 520]]
  it('keeps the key plan’s note inside the frame and off the scale bar', () => {
    for (const [W, H] of frames) {
      const b = buildKeyPlan(meshes, W, H, opts({ yaw: -90, pitch: 0, sectionAp: 1200 }), keyPlanAreas(W, H).plan)
      expect(collisions(b), `${W} x ${H}`).toEqual([])
      if (W >= 760) for (const t of b.texts) expect(t.y + t.size * 0.5, `${W} x ${H} ${t.text}`).toBeLessThanOrEqual(H)
    }
    const free = buildKeyPlan(meshes, 1200, 600, opts({ sectionAp: null }), keyPlanAreas(1200, 600).plan)
    expect(free.texts.map(t => t.text).join(' ')).not.toMatch(/arrows/)
  })
  it('keeps the plan’s key inside the frame and off the drawing', () => {
    for (const [W, H] of frames) {
      const b = buildOrtho(meshes, W, H, opts()), key = b.texts.filter(t => /^Striatum|accumbens|^Outline|^Mouse/.test(t.text))
      for (const t of key) expect(t.x + t.text.length * t.size * 0.5, `${W} x ${H} ${t.text}`).toBeLessThan(W)
      const x0 = Math.min(...key.map(t => t.x)), x1 = Math.max(...key.map(t => t.x + t.text.length * t.size * 0.5)), y0 = Math.min(...key.map(t => t.y)), y1 = Math.max(...key.map(t => t.y))
      const hit = b.strokes.filter(s => /outline/.test(s.layer)).some(s => s.pts.some(pl => { for (let i = 0; i < pl.length; i += 2) if (pl[i]! > x0 && pl[i]! < x1 && pl[i + 1]! > y0 && pl[i + 1]! < y1) return true; return false }))
      expect(hit, `${W} x ${H}`).toBe(false)
    }
  })
  it('keeps the scale note of the taken-apart view inside narrow frames', () => {
    for (const W of [294, 364, 500]) for (const t of buildExploded(meshes, W, 560, opts()).texts) expect(t.x + t.text.length * t.size * 0.5, t.text).toBeLessThanOrEqual(W)
  })
  it('never puts one part’s number on another', () => {
    for (const W of [294, 364, 500]) {
      const ks = buildSeeThrough(meshes, W, 620, opts(DEFAULT_VIEWS['V-07'])).keynotes
      ks.forEach((a, i) => ks.slice(i + 1).forEach(c => expect(Math.hypot(a.x - c.x, a.y - c.y), `${a.n} and ${c.n}`).toBeGreaterThanOrEqual(18)))
    }
  })
  it('writes a sheet’s magnification clear of the drawing’s own notes', () => {
    for (const id of ['V-03', 'V-05', 'V-06', 'V-07'] as const) {
      const s = sheet3DLayout(id, meshes, DEFAULT_VIEWS['V-05'], measure, { sectionAp: 1200 }), n = scaleNote(s)!
      const x = (n.x - s.area.x) * PX_PER_MM_3D, y = (n.y - s.area.y) * PX_PER_MM_3D - 4
      expect(collisions({ scales: s.built.scales, texts: [...s.built.texts, { text: 'Scale 10 : 1', x, y, size: 10 }] }).filter(c => /Scale 10/.test(c)), id).toEqual([])
    }
  })
  it('keeps the orientation mark’s names apart at every angle (QA of 2027-01-01)', () => {
    for (let pitch = -15; pitch <= 90; pitch++) for (let yaw = -180; yaw < 180; yaw += 5) {
      const b = emptyBuilt(400, 300)
      orientationMark(b, camera(yaw, pitch), 200, 150)
      expect(b.texts).toHaveLength(3)
      expect(collisions({ scales: [], texts: b.texts }), `${yaw}, ${pitch}`).toEqual([])
    }
  })
  it('keeps the orientation mark on the page when an axis points at you (QA of 2027-01-01)', () => {
    for (const [W, H] of [[998, 470], [820, 470]] as const) {
      const b = buildExploded(meshes, W, H, { style: 'shaded', yaw: -40, pitch: 90, explode: 1, draft: false, measure })
      const mark = b.texts.filter(t => /toward you|^(Up|Front|Midline)$/.test(t.text))
      expect(mark).toHaveLength(3)
      for (const t of mark) expect(t.y + t.size / 2, `${t.text} at ${W} x ${H}`).toBeLessThanOrEqual(H)
    }
  })
})
