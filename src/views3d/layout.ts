// Shared settings for the 3D drawings: the starting view, and where the key
// plan's elevation and section go in a frame.
import type { Style3D } from './build'

export type Drawing3D = 'V-03' | 'V-05' | 'V-06' | 'V-07'
export interface View3D { style: Style3D; explode: number; yaw: number; pitch: number }
export type Turnable = 'V-05' | 'V-07'
/**
 * Starting views. The exploded view is seen from the front left, a little
 * above. The see-through view is seen from the midline side, in front and a
 * little below: the pallidum, subthalamic nucleus and nigra lie medial to the
 * striatum, and from there all eight parts show (each at least 2 % of the
 * drawing, measured on the atlas surfaces).
 */
export const DEFAULT_VIEWS: Record<Turnable, View3D> = {
  'V-05': { style: 'shaded', explode: 1, yaw: -40, pitch: 22 },
  'V-07': { style: 'shaded', explode: 1, yaw: 60, pitch: -10 },
}
export const DEFAULT_VIEW3D = DEFAULT_VIEWS['V-05']
export const is3D = (id: string): id is Drawing3D => id === 'V-03' || id === 'V-05' || id === 'V-06' || id === 'V-07'

/** Where the key plan's elevation and the section drawing go: side by side, or stacked on narrow frames. */
export function keyPlanAreas(W: number, H: number) {
  const wide = W >= 760
  const split = Math.round(W * 0.58)
  return wide
    ? { plan: { x: 14, y: 0, w: split - 20, h: H }, sec: { x: split + 8, y: 30, w: W - split - 22, h: H - 70 } }
    : { plan: { x: 14, y: 0, w: W - 28, h: Math.round(H * 0.5) }, sec: { x: 14, y: Math.round(H * 0.5) + 30, w: W - 28, h: Math.round(H * 0.5) - 60 } }
}

/**
 * Where the viewer stands, in words, for a left hemisphere: from the camera's
 * view direction in atlas terms (front, up, toward the midline).
 */
export function describeView(yaw: number, pitch: number): string {
  const a = (yaw * Math.PI) / 180, b = (pitch * Math.PI) / 180
  const front = Math.cos(a) * Math.cos(b), up = Math.sin(b), mid = Math.sin(a) * Math.cos(b)
  if (up > 0.9) return 'seen from above'
  if (up < -0.9) return 'seen from below'
  const fb = front > 0.35 ? 'front' : front < -0.35 ? 'back' : ''
  const side = mid > 0.35 ? 'midline' : mid < -0.35 ? 'left' : ''
  const h = fb === 'front' && side === 'left' ? 'the front left'
    : fb === 'front' && side === 'midline' ? 'the midline side, in front'
      : fb === 'back' && side === 'left' ? 'behind, on the left'
        : fb === 'back' && side === 'midline' ? 'behind, on the midline side'
          : fb === 'front' ? 'the front' : fb === 'back' ? 'behind' : side === 'left' ? 'the left' : side === 'midline' ? 'the midline side' : 'the front'
  const v = up > 0.6 ? 'above' : up > 0.25 ? 'a little above' : up < -0.6 ? 'below' : up < -0.25 ? 'a little below' : ''
  return `seen from ${h}${v ? `, ${v}` : ''}`
}
