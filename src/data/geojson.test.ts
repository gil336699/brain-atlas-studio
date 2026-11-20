import { describe, expect, it } from 'vitest'
import { geometryRings, ringsMask } from './geojson'

const square = (x: number, y: number, s: number) => [[x, y], [x + s, y], [x + s, y + s], [x, y + s], [x, y]]

describe('published outlines', () => {
  it('reads Polygon, MultiPolygon and GeometryCollection outlines', () => {
    expect(geometryRings({ type: 'Polygon', coordinates: [square(0, 0, 1)] })).toHaveLength(1)
    expect(geometryRings({ type: 'MultiPolygon', coordinates: [[square(0, 0, 1)], [square(3, 0, 1)]] })).toHaveLength(2)
    // The striatum in 7 of 19 planes: caudate and putamen as two polygons.
    const striatum = { type: 'GeometryCollection', geometries: [{ type: 'Polygon', coordinates: [square(0, 0, 1)] }, { type: 'Polygon', coordinates: [square(3, 0, 1)] }] }
    const rings = geometryRings(striatum)
    expect(rings).toHaveLength(2)
    expect(rings[1]!.slice(0, 2)).toEqual([3, 0])
  })
  it('drops empty or broken rings instead of failing', () => {
    expect(geometryRings({ type: 'Polygon', coordinates: [[]] })).toEqual([])
    expect(geometryRings({ type: 'Polygon', coordinates: [[[0, 0], [1, 1]]] })).toEqual([])
    expect(geometryRings({ type: 'Polygon', coordinates: [[[0, 0], [NaN, 1], [1, 0], [1, 1]]] })[0]).toEqual([0, 0, 1, 0, 1, 1])
    expect(geometryRings(undefined)).toEqual([])
  })
  it('tests inside across separate parts and holes', () => {
    const inside = ringsMask(geometryRings({ type: 'MultiPolygon', coordinates: [[square(0, 0, 4), square(1, 1, 2)], [square(10, 0, 2)]] }), 0.05)
    expect(inside(0.5, 0.5)).toBe(true) // in the first part
    expect(inside(2, 2)).toBe(false) // in its hole
    expect(inside(11, 1)).toBe(true) // in the second part
    expect(inside(7, 1)).toBe(false) // between the parts
  })
})
