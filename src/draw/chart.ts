// Small helpers shared by the drawings built as charts and schedules.
import type { Built3D } from '../views3d/build'

export const emptyBuilt = (W: number, H: number): Built3D => ({ W, H, fill: null, strokes: [], labels: [], keynotes: [], texts: [], marks: [], scales: [], facts: [], dots: [], shapes: [], alt: [] })

/** Copies a drawing into another at an offset. */
export function placeBuilt(dst: Built3D, src: Built3D, dx: number, dy: number): void {
  const mv = (p: number[]) => p.map((v, i) => v + (i % 2 ? dy : dx))
  for (const s of src.strokes) dst.strokes.push({ ...s, pts: s.pts.map(mv) })
  for (const s of src.shapes ?? []) dst.shapes!.push({ ...s, pts: mv(s.pts) })
  for (const d of src.dots ?? []) dst.dots!.push({ ...d, x: d.x + dx, y: d.y + dy })
  for (const t of src.texts) dst.texts.push({ ...t, x: t.x + dx, y: t.y + dy })
}

/** A round step for an axis from 0 to max with about `n` ticks. */
export function niceStep(max: number, n = 5): number {
  const raw = max / n, p = 10 ** Math.floor(Math.log10(raw)), f = raw / p
  return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * p
}

export const median = (v: number[]): number => {
  if (!v.length) return NaN
  const s = [...v].sort((a, b) => a - b), m = s.length >> 1
  return s.length % 2 ? s[m]! : (s[m - 1]! + s[m]!) / 2
}

/** Splits text into lines of at most about `chars` characters. */
export function wrap(text: string, chars: number): string[] {
  const out: string[] = []
  let cur = ''
  for (const w of text.split(' ')) {
    if (cur && (cur + ' ' + w).length > chars) { out.push(cur); cur = w } else cur = cur ? `${cur} ${w}` : w
  }
  if (cur) out.push(cur)
  return out
}

/** Writes a note as wrapped lines from y; returns the y below it. */
export function noteLines(b: Built3D, text: string, x: number, y: number, chars: number, size = 11, color?: string, lineH = 15): number {
  for (const l of wrap(text, chars)) { b.texts.push({ text: l, x, y, size, color }); y += lineH }
  return y
}
