import { describe, expect, it } from 'vitest'
import type { LabelVolume } from '../data/volume'
import { structureMesh, type Mesh } from '../geom/surface'
import { camera, explodeLayout, hlrLines, project, viewMap, zbuffer, type Part } from './engine'
import { computeLineArt, coverIndex, covered } from './lineart'

/** Balls of different labels in one 40 µm grid: [label, cx, cy, cz, r] in voxels. */
function scene(n: number, balls: [number, number, number, number, number][]): LabelVolume {
  const data = new Uint16Array(n * n * n)
  for (let z = 0; z < n; z++) for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    for (const [l, cx, cy, cz, r] of balls) if (Math.hypot(x - cx, y - cy, z - cz) <= r) data[(z * n + y) * n + x] = l
  }
  return { w: n, h: n, d: n, step: 40, data }
}
const mesh = (v: LabelVolume, label: number, key: string): Mesh => structureMesh(v, key, x => x === label)!

describe('3D drawing engine', () => {
  it('looks at the brain the way anatomy does, never as a mirror image', () => {
    const at = (cam: ReturnType<typeof camera>, x: number, y: number, z: number) => { const o = [0, 0, 0]; cam(x, y, z, o); return o }
    // Facing the nose (yaw 0): the animal's left (small z) is on the viewer's right, and the front is nearer.
    const front = camera(0, 0)
    expect(at(front, 1000, 2000, 3000)).toEqual([-3000, -2000, -1000])
    expect(at(front, 0, 0, 1000)[0]!).toBeGreaterThan(at(front, 0, 0, 9000)[0]!)
    expect(at(front, 500, 0, 0)[2]!).toBeGreaterThan(at(front, 5000, 0, 0)[2]!)
    // A side view from the left (yaw -90): nose on the left, the left side nearer the viewer, top up.
    const left = camera(-90, 0)
    expect(at(left, 1000, 0, 0)[0]!).toBeLessThan(at(left, 9000, 0, 0)[0]!)
    expect(at(left, 0, 0, 1000)[2]!).toBeGreaterThan(at(left, 0, 0, 9000)[2]!)
    expect(at(left, 0, 1000, 0)[1]!).toBeGreaterThan(at(left, 0, 9000, 0)[1]!)
    // Right-handed: the images of the atlas axes keep their orientation (determinant +1).
    for (const [yaw, pitch] of [[0, 0], [-40, 22], [-90, 90], [130, -10]]) {
      const c = camera(yaw!, pitch!), X = at(c, 1, 0, 0), Y = at(c, 0, 1, 0), Z = at(c, 0, 0, 1)
      const det = X[0]! * (Y[1]! * Z[2]! - Y[2]! * Z[1]!) - X[1]! * (Y[0]! * Z[2]! - Y[2]! * Z[0]!) + X[2]! * (Y[0]! * Z[1]! - Y[1]! * Z[0]!)
      expect(det, `yaw ${yaw} pitch ${pitch}`).toBeCloseTo(1, 6)
    }
  })
  it('marks a part hidden where another part sits in front of it', () => {
    // Two balls on the same line of sight: front (small AP) and back.
    const v = scene(48, [[1, 10, 24, 24, 7], [2, 34, 24, 24, 9]])
    const front: Part = { mesh: mesh(v, 1, 'front'), role: 'part' }, back: Part = { mesh: mesh(v, 2, 'back'), role: 'part' }
    const cam = camera(0, 0)
    const bb = project([front, back], cam)
    const map = viewMap(bb, { x: 0, y: 0, w: 400, h: 400 }, 20)
    const zb = zbuffer([front, back], map, 400, 400)
    const len = (ls: number[][]) => ls.reduce((a, l) => a + l.length / 2, 0)
    const b = hlrLines(back, map, zb), f = hlrLines(front, map, zb)
    // The back ball's outline is bigger than the front ball: its rim shows, but the parts behind the front ball do not.
    expect(len(f.hidden)).toBe(0)
    expect(len(f.visible)).toBeGreaterThan(0)
    expect(len(b.visible)).toBeGreaterThan(0)
    // Seen alone, the back ball has no hidden outline at all.
    const alone = hlrLines(back, map, zbuffer([back], map, 400, 400))
    expect(len(alone.hidden)).toBe(0)
  })
  it('knows when a triangle covers a point from in front', () => {
    const v = scene(32, [[1, 16, 16, 16, 8]])
    const p: Part = { mesh: mesh(v, 1, 'b'), role: 'part' }
    const cam = camera(0, 0)
    project([p], cam)
    const ix = coverIndex([p], 40)
    const c = 15.5 * 40 + 5, o = [0, 0, 0]
    cam(c, c, c, o)
    // A point at the ball's centre on screen but far behind it is covered; one in front is not.
    expect(covered(ix, o[0]!, o[1]!, -100000, 1)).toBe(true)
    expect(covered(ix, o[0]!, o[1]!, 100000, 1)).toBe(false)
  })
  it('moves exploded groups apart until their screen boxes clear each other', () => {
    const v = scene(48, [[1, 24, 20, 24, 6], [2, 24, 28, 24, 6], [3, 24, 36, 24, 5]])
    const groups = [1, 2, 3].map(l => [{ mesh: mesh(v, l, `p${l}`), role: 'part' as const }])
    const cam = camera(40, 22)
    const offs = explodeLayout(groups, cam, [0, 1, 0], 80)
    expect(offs.p1).toEqual([0, 0, 0])
    const boxes = groups.map(g => { const p = { ...g[0]!, off: offs[g[0]!.mesh.key] }; return project([p], cam) })
    for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) {
      const a = boxes[i]!, b = boxes[j]!
      const overlap = !(a[2] < b[0] || a[0] > b[2] || a[3] < b[1] || a[1] > b[3])
      expect(overlap, `${i} and ${j}`).toBe(false)
    }
  })
  it('draws line art with lines hidden behind a part in front', () => {
    const v = scene(48, [[1, 12, 24, 24, 7], [2, 34, 24, 24, 9]])
    const front = mesh(v, 1, 'front'), back = mesh(v, 2, 'back')
    // Same focus in both runs, so the section spacing is the same.
    const both = computeLineArt(null, [front, back], ['back'], camera(0, 0))
    const alone = computeLineArt(null, [back], ['back'], camera(0, 0))
    const count = (A: typeof both, key: string) => A.layers.filter(L => L.key === key).reduce((a, L) => a + L.lines.reduce((s, l) => s + l.length / 2, 0), 0)
    expect(both.paths).toBeGreaterThan(0)
    expect(count(both, 'back')).toBeLessThan(count(alone, 'back'))
    expect(both.layers.map(L => L.id)).toContain('front-outline')
  })
})
