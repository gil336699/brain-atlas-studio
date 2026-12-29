// For tests: which texts of a built drawing share the same place, or sit on a
// scale bar or its labels. Widths are estimated at 0.5 em a character, the low
// side, so a report is a real overlap.
import type { Built3D } from '../views3d/build'
import { lengthLabel, niceLength } from './section'

export function collisions(b: Pick<Built3D, 'texts' | 'scales'>): string[] {
  const boxes = b.texts.map(t => {
    const w = t.text.length * t.size * 0.5, x = t.align === 'center' ? t.x - w / 2 : t.align === 'right' ? t.x - w : t.x
    return { name: t.text, x0: x, x1: x + w, y0: t.y - t.size * 0.4, y1: t.y + t.size * 0.4 }
  })
  for (const s of b.scales) {
    const L = niceLength(100 / (s.pxPerUm * 1000)), w = L * s.pxPerUm * 1000
    boxes.push({ name: '[scale bar]', x0: s.x, x1: s.x + w, y0: s.y - 3, y1: s.y + 3 })
    for (const [t, x] of [['0', s.x], [lengthLabel(L), s.x + w]] as const) boxes.push({ name: `[${t}]`, x0: x - t.length * 3, x1: x + t.length * 3, y0: s.y + 8, y1: s.y + 18 })
  }
  return boxes.flatMap((p, i) => boxes.slice(i + 1).filter(q => p.x0 < q.x1 && q.x0 < p.x1 && p.y0 < q.y1 && q.y0 < p.y1).map(q => `${p.name} / ${q.name}`))
}
