// A stage for drawings built as geometry (neurons, detail callouts, the scale
// ladder, circuit diagrams, the cell mix, the disease lens): a heading with the
// license badge, a loading or error card, and one canvas painted from the built
// drawing, with the drawing's text alternative for screen readers.
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { DatasetId } from '../data/licenses'
import { builtBottom } from '../draw/chart'
import { canvasMeasure } from '../draw/section'
import type { Built3D } from '../views3d/build'
import { paintBuilt } from '../views3d/paint'
import { PaneBadge } from './LicenseBadge'
import type { PaneLoad } from './Stage'

interface Props {
  title: string
  subtitle: string
  datasets: DatasetId[]
  onCredits: () => void
  load: PaneLoad
  loadingWhat: string
  onRetry: () => void
  /** Build the drawing for a frame of W x H px; null while its data is missing. */
  build: ((W: number, H: number, measure: (s: string) => number) => Built3D) | null
  /** Narrow windows: height for the drawing, as a multiple of its width. */
  tall?: number
  /** The width below which the drawing stacks its parts and needs `tall` (default 620). */
  stackBelow?: number
}

const same = (a: string[], b: string[]) => a.length === b.length && a.every((v, i) => v === b[i])

export function StageBuilt(p: Props) {
  const wrap = useRef<HTMLElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const [size, setSize] = useState({ w: 900, h: 560 })
  const [headH, setHeadH] = useState(40)
  const [facts, setFacts] = useState<string[]>([])
  const [alt, setAlt] = useState<string[]>([])
  // Extra height a drawing asked for at this width, when its content ran past the bottom (phones).
  const [grow, setGrow] = useState<{ w: number; h: number; times: number }>({ w: 0, h: 0, times: 0 })

  useEffect(() => {
    const el = wrap.current!
    const ro = new ResizeObserver(entries => {
      for (const e of entries) {
        // A hidden or collapsing window measures 0: keep the last real size, since nothing can be drawn on it.
        if (e.contentRect.width < 1) continue
        if (e.target === el) setSize({ w: Math.round(e.contentRect.width), h: Math.round(e.contentRect.height) })
        else setHeadH(Math.round(e.contentRect.height))
      }
    })
    ro.observe(el)
    const head = el.querySelector('.pane-head')
    if (head) ro.observe(head)
    return () => ro.disconnect()
  }, [])

  const top = headH + 22
  const { build } = p
  useLayoutEffect(() => {
    const c = canvas.current!
    const dpr = Math.min(2, window.devicePixelRatio || 1)
    c.width = Math.round(size.w * dpr); c.height = Math.round(size.h * dpr)
    const ctx = c.getContext('2d')!
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.fillStyle = '#FFFFFF'; ctx.fillRect(0, 0, size.w, size.h)
    // Each drawing mounts its own stage (the app keys it by drawing), so facts
    // from an earlier drawing never linger while this one's data loads.
    if (!build) return
    const Hd = Math.max(120, size.h - top)
    const b = build(size.w, Hd, canvasMeasure(ctx))
    ctx.save(); ctx.translate(0, top); paintBuilt(ctx, b); ctx.restore()
    // Content below the frame (long notes on a phone) makes the stage taller, a few times at most per width (each section that loads can add to it).
    const over = builtBottom(b) - Hd
    // For QA: how far the content runs past the bottom and the right edge (text widths estimated).
    c.dataset.overBottom = String(Math.round(over))
    const right = b.texts.map(t => { const w = t.text.length * t.size * 0.53; return { t, over: (t.align === 'center' ? t.x + w / 2 : t.align === 'right' ? t.x : t.x + w) - size.w } }).sort((p, q) => q.over - p.over)[0]
    c.dataset.overRight = String(Math.round(Math.max(0, right?.over ?? 0)))
    c.dataset.overText = right && right.over > 2 ? right.t.text.slice(0, 70) : ''
    if (over > -1) setGrow(g => (g.w === size.w && g.times >= 8 ? g : { w: size.w, h: size.h + over + 16, times: g.w === size.w ? g.times + 1 : 1 }))
    // Facts measured from the drawing (such as a height ratio) go in the heading.
    setFacts(f => (same(f, b.facts) ? f : b.facts))
    const nextAlt = b.alt ?? []
    setAlt(a => (same(a, nextAlt) ? a : nextAlt))
  }, [build, size, top])

  const L = p.load
  const stacked = size.w < (p.stackBelow ?? 620)
  const minH = Math.max(stacked && p.tall ? Math.round(size.w * p.tall + 200) : 0, grow.w === size.w ? Math.ceil(grow.h) : 0)
  return (
    <main className="stage" ref={wrap} style={minH ? { minHeight: minH } : undefined}>
      <canvas ref={canvas} role="img" aria-label={`${p.title}. ${p.subtitle}. ${facts.join(' ')}`} />
      {alt.length > 0 && <ul className="visually-hidden" aria-label="What the drawing shows">{alt.map(t => <li key={t}>{t}</li>)}</ul>}
      <div className="pane-ui" style={{ left: 12, top: 0, right: 12, height: '100%' }}>
        <div className="pane-head">
          <div>
            <h2 className="pane-title">{p.title}</h2>
            <div className="t">{p.subtitle}</div>
            {facts.map(f => <div className="t" key={f}>{f}</div>)}
          </div>
          <span className="badge-wrap"><PaneBadge ids={p.datasets} onClick={p.onCredits} /></span>
        </div>
        {L.status === 'loading' && (
          <div className="loading">
            <b>Loading {p.loadingWhat}</b>
            <div className="bar"><i style={{ width: `${L.total ? Math.round((L.loaded / L.total) * 100) : 8}%` }} /></div>
            <span role="status">{L.stage}</span>
          </div>
        )}
        {L.status === 'error' && (
          <div className="loading error" role="alert">
            <b>{p.loadingWhat[0]!.toUpperCase() + p.loadingWhat.slice(1)} could not be loaded.</b>
            <p style={{ margin: '6px 0' }}>{L.message}</p>
            <button className="btn" onClick={p.onRetry}>Try again</button>
          </div>
        )}
      </div>
    </main>
  )
}
