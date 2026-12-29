// The 3D stage: one canvas for V-03, V-05, V-06 and V-07, drawn from the
// atlas surfaces. Drag to turn the model (V-05, V-07); while it moves a quick
// flat pass is drawn, and the full drawing (shade, hidden lines, labels)
// follows when it stops. On the key plan (V-03), drag along the brain to pick
// a section.
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { DatasetId } from '../data/licenses'
import type { SectionData } from '../data/types'
import type { Mesh } from '../geom/surface'
import { canvasMeasure, drawCells, drawLines, fit, label, wrapLabel } from '../draw/section'
import { ACCENT, LW } from '../draw/tokens'
import { buildExploded, buildKeyPlan, buildOrtho, buildSeeThrough, type Built3D } from '../views3d/build'
import { describeView, keyPlanAreas, type Drawing3D, type View3D } from '../views3d/layout'
import { paintBuilt } from '../views3d/paint'
import { PaneBadge } from './LicenseBadge'
import type { PaneLoad } from './Stage'


const HEADS: Record<Drawing3D, [string, string]> = {
  'V-03': ['Key plan', 'Side elevation of the mouse brain (left hemisphere, seen from the left), with the section in V-01 marked'],
  'V-05': ['Basal ganglia, taken apart', ''],
  'V-06': ['Plan and elevations', 'Mouse brain and striatum at one scale, third-angle projection'],
  'V-07': ['Basal ganglia inside the brain', ''],
}

interface Props {
  drawing: Drawing3D
  meshes: Record<string, Mesh> | null
  load: PaneLoad
  onRetry: () => void
  view: View3D
  onView: (v: Partial<View3D>) => void
  draft: boolean
  onDraft: (d: boolean) => void
  datasets: DatasetId[]
  onCredits: () => void
  /** Key plan: the current mouse section, its atlas position (µm, null if unregistered), and how to pick another. */
  section: SectionData | null
  sectionAp: number | null
  onPickAp: (ap: number) => void
  /** Key plan: the section number nearest an AP position, for the drag readout. */
  nearestLabel: (ap: number) => string
  /** Key plan: whether a newly picked section is still loading. */
  sectionLoad?: PaneLoad
}

export function Stage3D(p: Props) {
  const wrap = useRef<HTMLElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const built = useRef<Built3D | null>(null)
  const [size, setSize] = useState({ w: 900, h: 560 })
  const [headH, setHeadH] = useState(40)
  const [dragAp, setDragAp] = useState<number | null>(null)
  const [alt, setAlt] = useState<string[]>([])
  const drag = useRef<{ x: number; y: number; yaw: number; pitch: number } | null>(null)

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
  const { meshes, drawing, view, draft, section, sectionAp, nearestLabel } = p
  useLayoutEffect(() => {
    const c = canvas.current!
    const dpr = Math.min(2, window.devicePixelRatio || 1)
    c.width = Math.round(size.w * dpr); c.height = Math.round(size.h * dpr)
    const ctx = c.getContext('2d')!
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.fillStyle = '#FFFFFF'; ctx.fillRect(0, 0, size.w, size.h)
    if (!meshes) { built.current = null; return }
    const W = size.w, H = Math.max(120, size.h - top)
    const measure = canvasMeasure(ctx)
    const o = { style: view.style, yaw: view.yaw, pitch: view.pitch, explode: view.explode, draft: draft, measure, sectionAp: dragAp ?? sectionAp, sectionId: 'V-01' }
    const areas = keyPlanAreas(W, H)
    const b = drawing === 'V-05' ? buildExploded(meshes, W, H, o)
      : drawing === 'V-06' ? buildOrtho(meshes, W, H, o)
        : drawing === 'V-07' ? buildSeeThrough(meshes, W, H, o)
          : buildKeyPlan(meshes, W, H, o, areas.plan)
    built.current = b
    const nextAlt = b.alt ?? []
    setAlt(a => (a.join('|') === nextAlt.join('|') ? a : nextAlt))
    ctx.save(); ctx.translate(0, top)
    paintBuilt(ctx, b)
    // Key plan: the section itself, beside (or below) the elevation.
    if (drawing === 'V-03' && section) {
      const r = areas.sec, d = section
      const T = fit(d.bbox, { x: r.x, y: r.y + 18, w: r.w, h: r.h - 18 }, 4)
      drawCells(ctx, d, T, { focus: ['d1', 'd2'], minConf: 0, dpr })
      drawLines(ctx, d, T, 0.8)
      // The title on one line if it fits, else the letter above the title.
      const head = `Section A: ${d.title}`
      if (measure(head) * 1.04 <= r.w) label(ctx, head, r.x, r.y, { size: 12.5, weight: 600 })
      else {
        const lines = wrapLabel(d.title, r.w, measure)
        label(ctx, 'Section A', r.x, r.y - 8 - (lines.length - 1) * 13, { size: 12.5, weight: 600 })
        lines.forEach((l, i) => label(ctx, l, r.x, r.y + 8 - (lines.length - 1 - i) * 13, { size: 11.5 }))
      }
      ctx.strokeStyle = ACCENT; ctx.lineWidth = LW[1]
    }
    if (dragAp != null && b.ap) {
      const x = b.ap.toX(dragAp)
      label(ctx, nearestLabel(dragAp), x + 6, b.ap.y0 - 30, { size: 12, weight: 600, color: ACCENT })
    }
    ctx.restore()
  }, [meshes, drawing, view, draft, section, sectionAp, nearestLabel, dragAp, size, top])

  // On touch screens a swipe up or down scrolls the page (touch-action: pan-y), so a
  // drawing that fills the screen never traps it; a drag that starts sideways turns.
  // Pointer: turn the model, or move the section line on the key plan.
  const at = (e: React.PointerEvent) => { const r = canvas.current!.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top - top } }
  const turnable = p.drawing === 'V-05' || p.drawing === 'V-07'
  const onDown = (e: React.PointerEvent) => {
    const b = built.current
    if (!b) return
    const q = at(e)
    if (p.drawing === 'V-03' && b.ap && q.y > b.ap.y0 - 30 && q.y < b.ap.y1 + 30 && q.x < keyPlanAreas(b.W, b.H).plan.w + 20) {
      canvas.current!.setPointerCapture(e.pointerId)
      setDragAp(b.ap.fromX(q.x))
    } else if (turnable) {
      canvas.current!.setPointerCapture(e.pointerId)
      drag.current = { x: e.clientX, y: e.clientY, yaw: p.view.yaw, pitch: p.view.pitch }
      p.onDraft(true)
    }
  }
  const onMove = (e: React.PointerEvent) => {
    if (dragAp != null && built.current?.ap) setDragAp(built.current.ap.fromX(at(e).x))
    else if (drag.current) {
      const d = drag.current
      p.onView({ yaw: Math.round(d.yaw + (e.clientX - d.x) * 0.45), pitch: Math.round(Math.max(-15, Math.min(90, d.pitch - (e.clientY - d.y) * 0.35))) })
    }
  }
  const onUp = () => {
    if (dragAp != null) { p.onPickAp(dragAp); setDragAp(null) }
    if (drag.current) { drag.current = null; p.onDraft(false) }
  }
  const onCancel = () => {
    setDragAp(null)
    if (drag.current) { drag.current = null; p.onDraft(false) }
  }
  // 13: the arrow keys turn the model, ten degrees a press.
  const onKey = (e: React.KeyboardEvent) => {
    if (!turnable || e.metaKey || e.ctrlKey || e.altKey) return
    const d = e.shiftKey ? 2 : 10
    if (e.key === 'ArrowLeft') p.onView({ yaw: p.view.yaw - d })
    else if (e.key === 'ArrowRight') p.onView({ yaw: p.view.yaw + d })
    else if (e.key === 'ArrowUp') p.onView({ pitch: Math.min(90, p.view.pitch + d) })
    else if (e.key === 'ArrowDown') p.onView({ pitch: Math.max(-15, p.view.pitch - d) })
    else return
    e.preventDefault()
    e.stopPropagation()
  }

  const [title, fixedSub] = HEADS[p.drawing]
  // Turnable drawings say where the viewer stands, as the view turns.
  const touch = matchMedia('(pointer: coarse)').matches
  const sub = p.drawing === 'V-05' || p.drawing === 'V-07'
    ? `Mouse, left hemisphere, ${describeView(p.view.yaw, p.view.pitch)}. Allen atlas sampled every 40 µm, surfaces smoothed, so detail under about 0.1 to 0.2 mm is not shown. ${touch ? 'Drag sideways' : 'Drag'} to turn it`
    : fixedSub
  const L = p.load
  // Narrow windows: give the drawing height (the key plan stacks two drawings). Short
  // windows: the taken-apart view keeps room for the whole key beside it.
  const minH = size.w < 620 ? Math.round(size.w * (p.drawing === 'V-03' ? 1.7 : 1.25) + 240) : p.drawing === 'V-05' && size.w > 700 ? top + 470 : 0
  return (
    <main className="stage" ref={wrap} style={minH ? { minHeight: minH } : undefined}>
      <canvas ref={canvas} role="img" aria-label={`${title}. ${sub}.${turnable ? ' Use the arrow keys to turn it.' : ''}`} style={{ cursor: turnable ? 'grab' : p.drawing === 'V-03' ? 'ew-resize' : 'default', touchAction: turnable || p.drawing === 'V-03' ? 'pan-y' : 'auto' }}
        onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onCancel}
        tabIndex={turnable ? 0 : undefined} onKeyDown={onKey} data-own-keys={turnable ? '' : undefined} />
      {alt.length > 0 && <ul className="visually-hidden" aria-label="Parts in the drawing">{alt.map(t => <li key={t}>{t}</li>)}</ul>}
      <div className="pane-ui" style={{ left: 12, top: 0, right: 12, height: '100%' }}>
        <div className="pane-head">
          <div>
            <h2 className="pane-title">{title}</h2>
            <div className="t">{sub}</div>
            {p.drawing === 'V-03' && p.sectionAp == null && p.section && <div className="t">This section is not registered to the atlas, so it has no position to mark.</div>}
            {p.drawing === 'V-03' && p.sectionLoad?.status === 'loading' && <div className="t" role="status">Loading the section you picked…</div>}
            {p.drawing === 'V-03' && p.sectionLoad?.status === 'error' && <div className="t error" role="alert">The section you picked could not be loaded: {p.sectionLoad.message}</div>}
          </div>
          <span className="badge-wrap"><PaneBadge ids={p.datasets} onClick={p.onCredits} /></span>
        </div>
        {L.status === 'loading' && (
          <div className="loading">
            <b>Loading the atlas</b>
            <div className="bar"><i style={{ width: `${L.total ? Math.round((L.loaded / L.total) * 100) : 5}%` }} /></div>
            <span aria-hidden="true">{L.stage.startsWith('Building') ? `${L.stage} (${L.loaded + 1} of ${L.total})` : `${L.stage}: ${(L.loaded / 1e6).toFixed(1)} of ${(L.total / 1e6).toFixed(0)} MB, once; then kept in this browser`}</span>
            <span className="visually-hidden" role="status">{L.stage.startsWith('Building') ? 'Building the atlas surfaces' : 'Downloading the atlas volume'}</span>
          </div>
        )}
        {L.status === 'error' && (
          <div className="loading error" role="alert">
            <b>The atlas could not be loaded.</b>
            <p style={{ margin: '6px 0' }}>{L.message}</p>
            <button className="btn" onClick={p.onRetry}>Try again</button>
          </div>
        )}
      </div>
    </main>
  )
}
