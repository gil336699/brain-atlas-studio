// X-02, an experiment: draw it before you see it. The tissue is blank; you draw
// the striatum from memory, and the atlas answers by drawing its own line,
// from where you started and the way you went. Then the cells show what your
// line holds. Loaded only when someone opens it.
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { builtBottom } from '../draw/chart'
import { ACCENT, INK } from '../draw/tokens'
import { buildMemory, EMPTY, memoryFrame, METHOD_MEMORY, type Memory } from '../memory/build'
import { canClose, compare, lineLength, striatumRegion, trimEnds, type Line } from '../memory/line'
import { paintBuilt } from '../views3d/paint'
import { PaneBadge } from './LicenseBadge'
import type { ExperimentProps } from './StageProbe'

/** How long the atlas takes to draw its line, ms. */
const DRAW_MS = 1500
/** A press that moves less than this is a corner, not a stroke; a stroke that ends this near its start closes the line, px. */
const TAP_PX = 6, NEAR_PX = 26

export function StageMemory({ section: d, load, datasets, onCredits, onRetry, onGoodSection, onSheet }: ExperimentProps) {
  const wrap = useRef<HTMLDivElement>(null), canvas = useRef<HTMLCanvasElement>(null), pad = useRef<HTMLDivElement>(null)
  const [size, setSize] = useState({ w: 900, h: 420 })
  const region = useMemo(() => (d ? striatumRegion(d) : null), [d])
  const [m, setM] = useState<Memory>(EMPTY)
  // Where each stroke or corner began, so Take back removes one at a time.
  const [marks, setMarks] = useState<number[]>([])
  // A new section is new tissue: the lines go, and the drawing is blank again.
  const [label, setLabel] = useState(d?.label)
  if (d && d.label !== label) { setLabel(d.label); setM(EMPTY); setMarks([]) }

  useEffect(() => {
    const ro = new ResizeObserver(es => { for (const e of es) if (e.contentRect.width >= 1) setSize({ w: Math.round(e.contentRect.width), h: Math.round(e.contentRect.height) }) })
    ro.observe(wrap.current!)
    return () => ro.disconnect()
  }, [])
  const built = useMemo(() => (d ? buildMemory(d, region, m, size.w, size.h) : null), [d, region, m, size])
  const frame = d ? memoryFrame(d, size.w, size.h) : null
  const need = built ? Math.ceil(builtBottom(built)) + 6 : 0
  const done = m.shown !== null && m.shown >= 1

  // The keyboard's pencil, in the section's mm; shown only while the keyboard draws.
  const [pen, setPen] = useState<{ x: number; y: number } | null>(null)
  useLayoutEffect(() => {
    const c = canvas.current!, dpr = Math.min(2, window.devicePixelRatio || 1)
    c.width = Math.round(size.w * dpr); c.height = Math.round(size.h * dpr)
    const ctx = c.getContext('2d')!
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.fillStyle = '#FFFFFF'; ctx.fillRect(0, 0, size.w, size.h)
    if (!built || !d || !frame) return
    paintBuilt(ctx, built)
    if (m.shown !== null) return
    const at = (x: number, y: number): [number, number] => [frame.ox + (x - d.bbox[0]) * frame.s, frame.oy + (y - d.bbox[1]) * frame.s]
    // The start, to come back to, and the keyboard's pencil.
    if (m.yours.length) { ctx.beginPath(); ctx.arc(...at(m.yours[0]!, m.yours[1]!), 5, 0, Math.PI * 2); ctx.fillStyle = '#FFFFFF'; ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = INK; ctx.stroke() }
    if (pen) { const [x, y] = at(pen.x, pen.y); ctx.beginPath(); ctx.moveTo(x - 9, y); ctx.lineTo(x + 9, y); ctx.moveTo(x, y - 9); ctx.lineTo(x, y + 9); ctx.lineWidth = 2; ctx.strokeStyle = ACCENT; ctx.stroke() }
  }) // every render: the drawing, the start ring and the pencil share one canvas

  // The atlas draws its line, or shows it at once for anyone who asked for less motion.
  const drawing = m.shown !== null && m.shown < 1
  useEffect(() => {
    if (!drawing) return
    let id = 0
    const t0 = performance.now()
    const tick = (now: number) => {
      const t = Math.min(1, Math.max(0, now - t0) / DRAW_MS)
      setM(o => (o.shown === null ? o : { ...o, shown: t }))
      if (t < 1) id = requestAnimationFrame(tick)
    }
    id = requestAnimationFrame(tick)
    // A window in the background gets no frames: the answer is there when you come back.
    const hide = () => { if (document.hidden) setM(o => (o.shown === null ? o : { ...o, shown: 1 })) }
    document.addEventListener('visibilitychange', hide)
    return () => { cancelAnimationFrame(id); document.removeEventListener('visibilitychange', hide) }
  }, [drawing])

  const again = useRef<HTMLButtonElement>(null)
  const bottom = useRef(0)
  useLayoutEffect(() => { bottom.current = need }, [need])
  useEffect(() => {
    if (!done) return
    // A dialog opened meanwhile keeps the focus and the page where they are.
    if (document.querySelector('[role=dialog]')) return
    // The pad is gone, so its focus moves on; a finger leaves the focus on what was tapped before, and there it stays.
    if (!document.activeElement || document.activeElement === document.body) again.current?.focus({ preventScroll: true })
    // On a small screen the answer is under the drawing: bring it up, as far as the drawing stays in sight.
    const top = wrap.current!.getBoundingClientRect().top, over = top + bottom.current + 64 - window.innerHeight
    if (over > 0 && top > 8) window.scrollBy({ top: Math.min(over, top - 8), behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
  }, [done])
  // Draw again puts a keyboard user back on the blank section, once it is there.
  const [back, setBack] = useState(0)
  useEffect(() => { if (back) pad.current?.focus({ preventScroll: true }) }, [back])

  // The stroke being drawn. It belongs to the pad it began on: a new section, or a closed line, ends it.
  const stroke = useRef<{ id: number; line: Line; from: number; x: number; y: number; moved: boolean } | null>(null)
  const open = !!d && !!region && m.shown === null
  useLayoutEffect(() => { stroke.current = null }, [d, open])

  const close = (line: Line) => {
    if (!d || !region || stroke.current || !canClose(line)) return
    const yours = trimEnds(line), still = window.matchMedia('(prefers-reduced-motion: reduce)').matches || document.hidden
    setPen(null)
    setM(o => ({ ...o, yours, answer: compare(d, region, yours), shown: still ? 1 : 0 }))
  }
  const redraw = () => {
    setM(o => ({ ...EMPTY, before: o.answer ? { line: o.yours, head: o.answer.head } : o.before }))
    setMarks([])
    setBack(n => n + 1)
  }
  const takeBack = () => { if (stroke.current) return; const k = marks[marks.length - 1]; if (k === undefined) return; setM(o => ({ ...o, yours: o.yours.slice(0, k) })); setMarks(marks.slice(0, -1)) }

  // Drawing by hand: a stroke, several strokes, or corners tapped one by one.
  // A hand that runs off the pad draws along its edge.
  const mm = (e: { clientX: number; clientY: number }): [number, number] => {
    const r = canvas.current!.getBoundingClientRect(), [x0, y0, x1, y1] = d!.bbox, edge = 10 / frame!.s
    return [Math.max(x0 - edge, Math.min(x1 + edge, x0 + (e.clientX - r.left - frame!.ox) / frame!.s)), Math.max(y0 - edge, Math.min(y1 + edge, y0 + (e.clientY - r.top - frame!.oy) / frame!.s))]
  }
  const down = (e: React.PointerEvent) => {
    if (!open || e.button !== 0 || stroke.current) return
    e.currentTarget.setPointerCapture(e.pointerId)
    stroke.current = { id: e.pointerId, line: [...m.yours, ...mm(e)], from: m.yours.length, x: e.clientX, y: e.clientY, moved: false }
    setPen(null)
    setM(o => ({ ...o, yours: stroke.current!.line }))
  }
  const move = (e: React.PointerEvent) => {
    const s = stroke.current
    if (!s || e.pointerId !== s.id) return
    if (!s.moved && Math.hypot(e.clientX - s.x, e.clientY - s.y) < TAP_PX) return
    s.moved = true
    const seen = e.nativeEvent.getCoalescedEvents?.() ?? [], line = s.line.slice()
    for (const q of seen.length ? seen : [e.nativeEvent]) {
      const [x, y] = mm(q), n = line.length
      if (Math.hypot(x - line[n - 2]!, y - line[n - 1]!) * frame!.s >= 2) line.push(x, y)
    }
    s.line = line
    setM(o => ({ ...o, yours: line }))
  }
  const up = (e: React.PointerEvent) => {
    const s = stroke.current
    if (!s || e.pointerId !== s.id) return
    stroke.current = null
    const p = s.line, n = p.length, gap = Math.hypot(p[n - 2]! - p[0]!, p[n - 1]! - p[1]!) * frame!.s
    // A tap on the start closes the line; it is not a corner of its own. One sweep round may end a little further off.
    const whole = s.moved ? p : p.slice(0, -2)
    if (canClose(whole) && gap <= (s.moved && !s.from ? Math.max(NEAR_PX, Math.min(40, lineLength(p) * frame!.s * 0.06)) : NEAR_PX)) { close(whole); return }
    setMarks(k => [...k, s.from])
  }
  const cancel = () => { const s = stroke.current; stroke.current = null; if (s) setM(o => ({ ...o, yours: s.line.slice(0, s.from) })) }

  const key = (e: React.KeyboardEvent) => {
    if (!open || !d || stroke.current || e.metaKey || e.ctrlKey || e.altKey) return
    const step = e.shiftKey ? 0.05 : 0.2, [x0, y0, x1, y1] = d.bbox, p = pen ?? { x: (x0 + x1) / 2, y: (y0 + y1) / 2 }
    const go = (dx: number, dy: number) => setPen({ x: Math.max(x0, Math.min(x1, p.x + dx)), y: Math.max(y0, Math.min(y1, p.y + dy)) })
    if (e.key === 'ArrowLeft') go(-step, 0)
    else if (e.key === 'ArrowRight') go(step, 0)
    else if (e.key === 'ArrowUp') go(0, -step)
    else if (e.key === 'ArrowDown') go(0, step)
    else if (e.key === ' ') { setPen(p); setMarks(k => [...k, m.yours.length]); setM(o => ({ ...o, yours: [...o.yours, p.x, p.y] })) }
    else if (e.key === 'Enter') close(m.yours)
    else if (e.key === 'Backspace') takeBack()
    else return
    e.preventDefault()
  }

  // The sheet draws the same answer, once there is one.
  useEffect(() => {
    onSheet(d && region && done ? { build: (W, H, sc) => buildMemory(d, region, m, W, H, { scale: sc }), scaleKind: 'mag', method: METHOD_MEMORY, subtitle: `${d.title}, seen from behind` } : null)
    return () => onSheet(null)
  }, [d, region, m, done, onSheet])

  const spoken = done && m.answer ? [m.answer.head, ...m.answer.text].join(' ')
    : pen && d ? `Pencil ${(pen.x - d.bbox[0]).toFixed(1)} mm from the left, ${(pen.y - d.bbox[1]).toFixed(1)} mm down. ${m.yours.length ? `${marks.length} ${marks.length === 1 ? 'corner' : 'corners'}.` : ''}` : ''
  const ready = canClose(m.yours)
  return (
    <main className="stage stage-probe">
      <div className="text-head">
        <div>
          <h2 className="pane-title">Draw it before you see it</h2>
          <div className="t">Where is the striatum in this section? Draw round it from memory. A guess is fine. Then the atlas draws its own line, and the tissue appears. Never seen a striatum? V-01 shows it.</div>
          {d && <div className="t">{d.title}, seen from behind</div>}
        </div>
        <PaneBadge ids={datasets} onClick={onCredits} />
      </div>
      <div className="probe-canvas" ref={wrap} style={{ minHeight: need || undefined }}>
        <canvas ref={canvas} role="img" aria-label={done ? 'The section with your line and the atlas’s line around the striatum.' : 'The outline of a mouse brain section with its tissue hidden.'} />
        {open && frame && <div ref={pad} className="memory-pad" role="application" tabIndex={0} data-own-keys
          aria-label="Blank section to draw on. Arrow keys move the pencil, Space sets a corner, Enter closes the line, Backspace takes one corner back."
          style={{ left: 0, top: frame.oy - 10, width: Math.min(size.w, frame.right + 10), height: frame.bottom - frame.oy + 20 }}
          onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={cancel} onKeyDown={key} onFocus={e => { if (e.target.matches(':focus-visible')) setPen(o => o ?? { x: (d.bbox[0] + d.bbox[2]) / 2, y: (d.bbox[1] + d.bbox[3]) / 2 }) }} onBlur={() => setPen(null)} />}
        {done && built?.alt && <ul className="visually-hidden" aria-label="What the drawing shows">{built.alt.map(t => <li key={t}>{t}</li>)}</ul>}
        {load.status === 'loading' && <div className="loading"><b>Loading the mouse section</b><div className="bar"><i style={{ width: `${load.total ? Math.round((load.loaded / load.total) * 100) : 5}%` }} /></div><span role="status">{load.stage}</span></div>}
        {load.status === 'error' && <div className="loading error" role="alert"><b>The mouse section could not be loaded.</b><p style={{ margin: '6px 0' }}>{load.message}</p><button className="btn" onClick={onRetry}>Try again</button></div>}
      </div>
      <p className="visually-hidden" role="status">{spoken}</p>
      <div className="probe-bar">
        {d && !region ? <div className="probe-row" role="status">
          <span>This section has no striatum to draw.</span>
          <button className="btn primary" onClick={onGoodSection}>Go to a section that has</button>
        </div> : <div className="probe-row">
          {m.shown !== null
            ? <button className="btn primary" ref={again} disabled={!done} data-tip="Hide the tissue and draw a new line; this one stays for comparison" onClick={redraw}>Draw again</button>
            : <>
              <button className="btn primary" disabled={!ready} data-tip={ready ? 'Join the end to the start, and see the atlas’s line' : 'Draw a line around the striatum first'} onClick={() => close(m.yours)}>Close the line</button>
              <button className="btn" disabled={!marks.length} data-tip="Remove the last stroke or corner" onClick={takeBack}>Take back</button>
              <span className="t">{pen ? 'Arrow keys move the pencil, Space sets a corner, Enter closes the line.' : m.yours.length ? 'Come back to the ring to close the line.' : 'Draw with a finger, a pen or the mouse, or tap corner by corner.'}</span>
            </>}
        </div>}
      </div>
    </main>
  )
}
