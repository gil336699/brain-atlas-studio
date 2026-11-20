// Read the published human region outlines (GeoJSON). An outline can be a
// Polygon, a MultiPolygon, or a GeometryCollection of polygons (the striatum
// is two polygons, caudate and putamen, in 7 of the 19 planes), so every ring
// of every part is kept. Rings with fewer than 3 points are dropped.
import { polygonMask } from '../geom/grid'

export interface Geometry { type?: string; coordinates?: unknown; geometries?: Geometry[] }
export interface Feature { properties?: { layer_name?: string }; geometry?: Geometry }

/** Every ring (outer edges and holes) of a geometry, as flat [x, y, x, y, …] arrays. */
export function geometryRings(g: Geometry | undefined): number[][] {
  if (!g) return []
  const rings: number[][] = []
  const addPolygon = (poly: unknown) => {
    if (!Array.isArray(poly)) return
    for (const ring of poly) {
      if (!Array.isArray(ring)) continue
      const flat: number[] = []
      for (const p of ring) {
        if (!Array.isArray(p)) continue
        const [x, y] = p as unknown[]
        if (typeof x === 'number' && typeof y === 'number' && Number.isFinite(x) && Number.isFinite(y)) flat.push(x, y)
      }
      if (flat.length >= 6) rings.push(flat)
    }
  }
  if (g.type === 'Polygon') addPolygon(g.coordinates)
  else if (g.type === 'MultiPolygon' && Array.isArray(g.coordinates)) for (const poly of g.coordinates) addPolygon(poly)
  else if (g.type === 'GeometryCollection') for (const sub of g.geometries ?? []) rings.push(...geometryRings(sub))
  return rings
}

/** Inside test for a set of rings by the even-odd rule: separate parts add up, holes cut out. */
export function ringsMask(rings: number[][], cell = 0.05): (x: number, y: number) => boolean {
  const masks = rings.map(r => polygonMask(r, cell))
  return (x, y) => { let inside = false; for (const m of masks) if (m(x, y)) inside = !inside; return inside }
}

/** Plain names for the published outline layers. */
export const HUMAN_REGION_NAMES: Record<string, string> = {
  STR: 'Striatum',
  GPe: 'Globus pallidus, external segment',
  GPi: 'Globus pallidus, internal segment',
  VP: 'Ventral pallidum',
  STH: 'Subthalamic nucleus',
  SN: 'Substantia nigra',
}
/** The tissue edge layer: a cut line, drawn as the outline. */
export const TISSUE_LAYER = 'basal_ganglia_and_adjacent'
