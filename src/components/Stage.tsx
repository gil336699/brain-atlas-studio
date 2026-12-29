// The stage: two white panes (human left, mouse right) drawn on one canvas,
// with HTML overlays for each pane's heading, license badge and loading bar,
// and the key. Heading and key heights are measured, so the drawing never
// runs under them at any window size; narrow windows stack the panes.
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { GroupKey } from '../data/groups'
import type { SectionData, Species } from '../data/types'
import { scoreLine, SCORE_NOTE } from '../data/titles'
import { legendItems, type KeyMark } from '../draw/legend'
import { atScale, canvasMeasure, confidenceStats, drawCells, drawConfidence, drawLines, drawScaleBar, drawTags, fit, placeTags, type Transform } from '../draw/section'
import { stackedMinHeight, STACK_W, stageLayout } from '../draw/stageLayout'
import { ACCENT, CONF_BANDS, CONTEXT, FOCUS } from '../draw/tokens'
import type { ViewKind } from '../export/sheet'
import { SECTION_DATASETS } from '../data/licenses'
import { PaneBadge } from './LicenseBadge'

export interface PaneLoad { status: 'idle' | 'loading' | 'ready' | 'error'; loaded: number; total: number; stage: string; message?: string }
interface Props {
  view: ViewKind
  human: SectionData | null
  mouse: SectionData | null
  humanLoad: PaneLoad
  mouseLoad: PaneLoad
  focus: GroupKey[]
  onCredits: () => void
  onRetry: (s: Species) => void
}

const mb = (b: number) => `${(b / 1e6).toFixed(b < 1e7 ? 1 : 0)} MB`

function KeyGlyph({ mark }: { mark: KeyMark }) {
  if (mark === 'ramp') return <svg width={CONF_BANDS.length * 7} height="10" aria-hidden="true">{CONF_BANDS.map(([, c], i) => <rect key={c} x={i * 7} y="2" width="6" height="6" fill={c} />)}</svg>
  return (
    <svg width="10" height="10" aria-hidden="true">
      {mark === 'dot' && <circle cx="5" cy="5" r="3" fill={FOCUS[0].color} />}
      {mark === 'ring' && <circle cx="5" cy="5" r="3.2" fill="none" stroke={FOCUS[1].color} strokeWidth="1.2" />}
      {mark === 'square' && <rect x="3" y="3" width="4" height="4" fill={CONTEXT.neu} />}
      {mark === 'flag' && <circle cx="5" cy="5" r="3" fill={ACCENT} />}
    </svg>
  )
}

export function Stage({ view, human, mouse, humanLoad, mouseLoad, focus, onCredits, onRetry }: Props) {
  const wrap = useRef<HTMLElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const [size, setSize] = useState({ w: 800, h: 500 })
  const [heads, setHeads] = useState<Record<Species, number>>({ human: 38, mouse: 38 })
  const [keyH, setKeyH] = useState(18)

  // One observer for the stage, both headings and the key.
  useEffect(() => {
    const el = wrap.current!
    const ro = new ResizeObserver(entries => {
      for (const e of entries) {
        // A hidden or collapsing window measures 0: keep the last real size.
        if (e.contentRect.width < 1) continue
        const m = (e.target as HTMLElement).dataset.measure, h = Math.round(e.contentRect.height)
        if (e.target === el) setSize({ w: Math.round(e.contentRect.width), h })
        else if (m === 'key') setKeyH(h)
        else if (m === 'human' || m === 'mouse') setHeads(o => (o[m] === h ? o : { ...o, [m]: h }))
      }
    })
    ro.observe(el)
    el.querySelectorAll<HTMLElement>('[data-measure]').forEach(n => ro.observe(n))
    return () => ro.disconnect()
  }, [])

  const geoms = useMemo(() => stageLayout(size.w, size.h, heads, keyH), [size.w, size.h, heads, keyH])
  const stacked = size.w < STACK_W

  // Redraw only when what is drawn changes, not on every progress message.
  useLayoutEffect(() => {
    const c = canvas.current!
    const dpr = Math.min(2, window.devicePixelRatio || 1)
    c.width = Math.round(size.w * dpr)
    c.height = Math.round(size.h * dpr)
    const ctx = c.getContext('2d')!
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.fillStyle = '#FFFFFF'
    ctx.fillRect(0, 0, size.w, size.h)
    const data: Record<Species, SectionData | null> = { human, mouse }
    const transforms = new Map<Species, Transform>()
    for (const g of geoms) { const d = data[g.species]; if (d) transforms.set(g.species, fit(d.bbox, g.draw, 4)) }
    if (view === 'scale' && transforms.size === 2) {
      const s = Math.min(...[...transforms.values()].map(t => t.s))
      for (const g of geoms) { const d = data[g.species]!; transforms.set(g.species, atScale(d.bbox, g.draw, s)) }
    }
    for (const g of geoms) {
      const d = data[g.species], T = transforms.get(g.species)
      // A hairline between the panes: vertical side by side, horizontal when stacked.
      ctx.strokeStyle = '#E5E5EA'
      ctx.lineWidth = 1
      if (g.rect.x > 12) { ctx.beginPath(); ctx.moveTo(g.rect.x - 9, 10); ctx.lineTo(g.rect.x - 9, g.rect.h - 10); ctx.stroke() }
      if (g.rect.y > 0) { ctx.beginPath(); ctx.moveTo(22, g.rect.y - 9); ctx.lineTo(size.w - 22, g.rect.y - 9); ctx.stroke() }
      if (!d || !T) continue
      if (view === 'confidence') drawConfidence(ctx, d, T, dpr)
      else drawCells(ctx, d, T, { focus, minConf: d.species === 'human' ? 50 : 0, dpr })
      drawLines(ctx, d, T)
      if (g.labelX !== null && view !== 'confidence') {
        const maxW = g.rect.x + g.rect.w - g.labelX - 6
        drawTags(ctx, placeTags(d, T, g.labelX, 'right', g.draw.y + 6, g.draw.y + g.draw.h - 6, maxW, canvasMeasure(ctx)), ACCENT)
      }
      drawScaleBar(ctx, g.rect.x + 10, g.rect.y + g.rect.h - 26, T.s, 110)
    }
  }, [geoms, human, mouse, view, focus, size.w, size.h])

  const loads: Record<Species, PaneLoad> = { human: humanLoad, mouse: mouseLoad }
  const data: Record<Species, SectionData | null> = { human, mouse }
  const marked = legendItems(false, focus).filter(i => !i.quiet).map(i => i.text).join(' and ')
  const described = `Drawing of the human and mouse sections, ${view === 'confidence' ? 'shaded by each cell-type score' : `with ${marked} marked`}${view === 'scale' ? ', both at one scale' : ''}.`
  return (
    <main className="stage" ref={wrap} style={stacked ? { minHeight: stackedMinHeight(size.w) } : undefined}>
      <canvas ref={canvas} role="img" aria-label={described} />
      {geoms.map(g => {
        const d = data[g.species], L = loads[g.species]
        const stats = d && view === 'confidence' ? confidenceStats(d) : null
        return (
          <div key={g.species} className="pane-ui" style={{ left: g.rect.x, top: g.rect.y, width: g.rect.w, height: g.rect.h }}>
            <div className="pane-head" data-measure={g.species}>
              <div>
                <h2 className="pane-title">{g.species === 'human' ? 'Human basal ganglia' : 'Mouse brain section'}</h2>
                <div className="t">
                  {d ? d.title : g.species === 'human' ? 'One plane through the basal ganglia' : 'Coronal section: one hemisphere and the midline'}
                  {d && `, ${d.n.toLocaleString('en-US')} cells`}
                  {stats && `. ${scoreLine(g.species, stats)}`}
                </div>
                {view === 'confidence' && <div className="t">{SCORE_NOTE[g.species]}</div>}
              </div>
              <span className="badge-wrap"><PaneBadge ids={d?.datasets ?? SECTION_DATASETS[g.species]} onClick={onCredits} /></span>
            </div>
            {L.status === 'loading' && (
              <div className="loading">
                <b>Loading the {g.species} section</b>
                <div className="bar"><i style={{ width: `${L.total ? Math.round((L.loaded / L.total) * 100) : 5}%` }} /></div>
                <span aria-hidden="true">{L.stage}: {mb(L.loaded)} of {mb(L.total)} from the Allen Brain Cell Atlas</span>
                <span className="visually-hidden" role="status">Loading the {g.species} section: {L.stage}</span>
              </div>
            )}
            {L.status === 'error' && (
              <div className="loading error" role="alert">
                <b>The {g.species} section could not be loaded.</b>
                <p style={{ margin: '6px 0' }}>{L.message}</p>
                <button className="btn" onClick={() => onRetry(g.species)}>Try again</button>
              </div>
            )}
          </div>
        )
      })}
      <ul className="legend" aria-label="Key" data-measure="key">
        {legendItems(view === 'confidence', focus).map(it => (
          <li key={it.text} className={it.quiet ? 'quiet' : undefined}><KeyGlyph mark={it.mark} />{it.text}</li>
        ))}
      </ul>
    </main>
  )
}
