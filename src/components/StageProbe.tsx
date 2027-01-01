// X-01, an experiment: find the striatum by ear. The tissue is blank; hold a
// button and a needle goes down, and every cell it passes makes a sound. Stop
// when you hear the striatum; then the drawing fills in, with a track log you
// can export. Loaded only when someone opens it.
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { DatasetId } from '../data/licenses'
import type { SectionData } from '../data/types'
import { builtBottom } from '../draw/chart'
import { ACCENT } from '../draw/tokens'
import type { ExportSpec } from '../export/sheet3d'
import { buildTrack, METHOD_PROBE } from '../probe/build'
import { ProbeSound } from '../probe/sound'
import { bestEntry, judge, pathAt, type Voice } from '../probe/track'
import { paintBuilt } from '../views3d/paint'
import { PaneBadge } from './LicenseBadge'
import type { PaneLoad } from './Stage'

/** How fast the needle goes down while the button is held, and how far one tap takes it. */
const MM_PER_S = 0.4, TAP_MM = 0.1
const VOICES: { voice: Voice; name: string }[] = [
  { voice: 'd1', name: 'D1 spiny neuron' }, { voice: 'd2', name: 'D2 spiny neuron' }, { voice: 'neuron', name: 'Other neuron' }, { voice: 'other', name: 'Other cell' },
]
function Glyph({ v }: { v: Voice }) {
  return (
    <svg width="12" height="12" aria-hidden="true">
      {v === 'd1' && <circle cx="6" cy="6" r="3.5" fill={ACCENT} />}
      {v === 'd2' && <circle cx="6" cy="6" r="3.5" fill="none" stroke={ACCENT} strokeWidth="1.4" />}
      {v === 'neuron' && <path d="M0 6h12" stroke="#6E6E73" strokeWidth="1.6" />}
      {v === 'other' && <path d="M3 6h5" stroke="#8E8E93" strokeWidth="1.6" />}
    </svg>
  )
}

/** What the app hands an experiment. */
export interface ExperimentProps {
  section: SectionData | null
  load: PaneLoad
  datasets: DatasetId[]
  onCredits: () => void
  onRetry: () => void
  /** Goes to the section the app opens with, which has a large striatum. */
  onGoodSection: () => void
  /** What the export sheet draws once there is a result, else nothing. */
  onSheet: (s: ExportSpec | null) => void
}

export function StageProbe({ section: d, load, datasets, onCredits, onRetry, onGoodSection, onSheet }: ExperimentProps) {
  const wrap = useRef<HTMLDivElement>(null), canvas = useRef<HTMLCanvasElement>(null)
  const [size, setSize] = useState({ w: 900, h: 420 })
  // Each section starts where a path runs longest through its striatum, so the first try can be won.
  const start = useMemo(() => (d ? bestEntry(d) : null), [d])
  const [picked, setAt] = useState<number | null>(null)
  const at = picked ?? start ?? 0.5
  const none = !!d && start === null
  const [depth, setDepth] = useState(0)
  const [stopped, setStopped] = useState(false)
  const [marks, setMarks] = useState(false)
  const [mute, setMute] = useState(false)
  const [holding, setHolding] = useState(false)
  // A new section is new tissue: the needle comes out and the drawing goes blank again.
  const [label, setLabel] = useState(d?.label)
  if (d && d.label !== label) { setLabel(d.label); setDepth(0); setStopped(false); setHolding(false); setAt(null) }

  const sound = useRef<ProbeSound | null>(null)
  useEffect(() => () => { sound.current?.stop(); sound.current = null }, [])
  const wake = (tap = false) => { sound.current ??= new ProbeSound(); if (!sound.current.start(tap)) setMute(true) }
  // On a touch screen the first hold stays silent until something has been tapped.
  const [waiting, setWaiting] = useState(false)

  const path = useMemo(() => (d ? pathAt(d, d.bbox[0] + at * (d.bbox[2] - d.bbox[0])) : null), [d, at])
  const end = path ? path.bottom - path.top : 0
  const pos = useRef(0)
  // Before the next frame of a hold in progress, so a new section never starts part way down.
  useLayoutEffect(() => { pos.current = depth }, [depth, d])

  // The button that was pressed goes away with the tissue's blank: the one that takes its place gets the focus.
  const again = useRef<HTMLButtonElement>(null), hold = useRef<HTMLButtonElement>(null)
  const [focusOn, setFocusOn] = useState<'again' | 'hold' | null>(null)
  useEffect(() => { if (focusOn) (focusOn === 'again' ? again : hold).current?.focus({ preventScroll: true }) }, [focusOn])
  const stop = () => { setHolding(false); setStopped(true); setFocusOn('again') }

  /** Take the needle from where it is to `to`, playing what it passes over `seconds`. */
  const advance = useCallback((to: number, seconds: number) => {
    if (!path) return
    const from = pos.current, goal = Math.min(end, to)
    if (goal <= from) return
    // Dense tissue: at most eight sounds in one go, spread evenly over the cells.
    const hit = path.cells.filter(c => c.depth > from && c.depth <= goal), every = Math.ceil(hit.length / 8)
    hit.forEach((c, i) => { if (i % every === 0) sound.current?.play(c.voice, ((c.depth - from) / (goal - from)) * seconds) })
    pos.current = goal
    setDepth(goal)
    if (goal >= end) { setHolding(false); setStopped(true); setFocusOn('again') }
  }, [path, end, setFocusOn])

  useLayoutEffect(() => {
    if (!holding) return
    let last = performance.now(), id = 0
    const tick = (now: number) => {
      const dt = Math.min(0.1, (now - last) / 1000)
      last = now
      setWaiting(!!sound.current && !sound.current.on)
      advance(pos.current + dt * MM_PER_S, dt)
      id = requestAnimationFrame(tick)
    }
    id = requestAnimationFrame(tick)
    // Letting go anywhere stops the needle, and so does leaving the window.
    const off = () => setHolding(false)
    const ends = ['pointerup', 'pointercancel', 'blur'] as const
    ends.forEach(e => window.addEventListener(e, off))
    document.addEventListener('visibilitychange', off)
    return () => { cancelAnimationFrame(id); ends.forEach(e => window.removeEventListener(e, off)); document.removeEventListener('visibilitychange', off) }
  }, [holding, advance])

  const reset = () => { setHolding(false); setDepth(0); pos.current = 0; setStopped(false) }
  const enter = (v: number) => { reset(); setAt(Math.max(0, Math.min(1, v))) }
  const press = () => { if (stopped || !path) return; wake(); advance(pos.current + TAP_MM, 0.15); if (pos.current < end) setHolding(true) }
  const tapped = () => { if (sound.current && !sound.current.on) { wake(true); setWaiting(false) } }

  useEffect(() => {
    const ro = new ResizeObserver(es => { for (const e of es) if (e.contentRect.width >= 1) setSize({ w: Math.round(e.contentRect.width), h: Math.round(e.contentRect.height) }) })
    ro.observe(wrap.current!)
    return () => ro.disconnect()
  }, [])
  const built = useMemo(() => (d ? buildTrack(d, path, { depth, stopped, marks }, size.w, size.h) : null), [d, path, depth, stopped, marks, size])
  const need = built ? Math.ceil(builtBottom(built)) + 6 : 0, alt = built?.alt ?? []
  useLayoutEffect(() => {
    const c = canvas.current!, dpr = Math.min(2, window.devicePixelRatio || 1)
    c.width = Math.round(size.w * dpr); c.height = Math.round(size.h * dpr)
    const ctx = c.getContext('2d')!
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.fillStyle = '#FFFFFF'; ctx.fillRect(0, 0, size.w, size.h)
    if (built) paintBuilt(ctx, built)
  }, [built, size])

  // The sheet draws the same track, once there is one.
  useEffect(() => {
    onSheet(d && path && stopped ? { build: (W, H, sc) => buildTrack(d, path, { depth, stopped: true, marks: true }, W, H, { scale: sc }), scaleKind: 'mag', method: METHOD_PROBE, subtitle: `${d.title}, seen from behind` } : null)
    return () => onSheet(null)
  }, [d, path, stopped, depth, onSheet])

  // Drag across the section to move the needle's way in.
  const drag = (e: React.PointerEvent) => {
    if (!d || !built || stopped || holding || (e.type === 'pointermove' && !e.buttons)) return
    const x = e.clientX - canvas.current!.getBoundingClientRect().left
    const x0 = 12, w = (d.bbox[2] - d.bbox[0]) * built.scales[0]!.pxPerUm * 1000
    if (x > x0 - 10 && x < x0 + w + 10) enter((x - x0) / w)
  }
  const verdict = path && stopped ? judge(path, depth) : null

  return (
    <main className="stage stage-probe" onClickCapture={tapped}>
      <div className="text-head">
        <div>
          <h2 className="pane-title">Find the striatum by ear</h2>
          <div className="t">In deep brain stimulation surgery, many teams listen to an electrode to help find their target, which is usually not the striatum. Here each cell type has a made-up sound; none is a recording. Lower the needle, and stop when you hear many D1 and D2 notes.</div>
          {d && <div className="t">{d.title}</div>}
        </div>
        <PaneBadge ids={datasets} onClick={onCredits} />
      </div>
      <div className="probe-sounds">
        <span className="k">Turn your sound on, and hear each one first</span>
        {VOICES.map(v => <button key={v.voice} className="btn" data-tip={`Play the sound of ${/^O/.test(v.name) ? 'an' : 'a'} ${v.name.replace(/^O/, 'o')}`} onClick={() => { wake(true); void sound.current?.ready().then(() => sound.current?.play(v.voice, 0.02)) }}><Glyph v={v.voice} /> {v.name}</button>)}
      </div>
      <div className="probe-canvas" ref={wrap} style={{ minHeight: need || undefined }}>
        <canvas ref={canvas} role="img" aria-label={stopped ? 'The section with the needle’s track, and its track log.' : 'The outline of a mouse brain section with its tissue hidden, and a needle.'}
          style={{ cursor: stopped ? 'default' : 'ew-resize', touchAction: 'pan-y' }} onPointerDown={drag} onPointerMove={drag} />
        {alt.length > 0 && <ul className="visually-hidden" aria-label="What the drawing shows">{alt.map(t => <li key={t}>{t}</li>)}</ul>}
        {load.status === 'loading' && <div className="loading"><b>Loading the mouse section</b><div className="bar"><i style={{ width: `${load.total ? Math.round((load.loaded / load.total) * 100) : 5}%` }} /></div><span role="status">{load.stage}</span></div>}
        {load.status === 'error' && <div className="loading error" role="alert"><b>The mouse section could not be loaded.</b><p style={{ margin: '6px 0' }}>{load.message}</p><button className="btn" onClick={onRetry}>Try again</button></div>}
      </div>
      <p className="visually-hidden" role="status">{verdict?.text ?? ''}</p>
      <div className="probe-bar">
        {none ? <div className="probe-row" role="status">
          <span>No striatum is marked in this section.</span>
          <button className="btn primary" onClick={onGoodSection}>Go to a section that has</button>
        </div> : <div className="probe-row">
          <label className="k" htmlFor="probe-x">Entry point</label>
          <input id="probe-x" type="range" min={0} max={100} value={Math.round(at * 100)} disabled={!d} data-tip="Where the needle enters, from the side of the brain to its middle. Moving it takes the needle out"
            aria-valuetext={`${Math.round(at * 100)} % of the way across${path ? '' : ', no tissue here'}`} onChange={e => enter(Number(e.target.value) / 100)} />
          {stopped
            ? <button className="btn primary" data-tip="Take the needle out and hide the tissue again" ref={again} onClick={() => { reset(); setFocusOn('hold') }}>Try again</button>
            : <>
              <button className="btn primary probe-hold" ref={hold} disabled={!path} aria-pressed={holding} data-tip="Hold to lower the needle; let go to stop. A tap lowers it 0.1 mm"
                onPointerDown={e => { if (e.button === 0) press() }} onContextMenu={e => e.preventDefault()}
                onKeyDown={e => { if (e.key !== ' ' && e.key !== 'Enter') return; e.preventDefault(); e.stopPropagation(); if (!e.repeat) press() }}
                onKeyUp={e => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); setHolding(false) } }}
                onBlur={() => setHolding(false)}
                onClick={e => { if (e.detail === 0) { wake(true); advance(pos.current + TAP_MM, 0.15) } }}>Hold to lower</button>
              <button className="btn" disabled={!depth} data-tip={depth ? 'Stop here and show the tissue' : 'Lower the needle first'} onClick={stop}>Stop: this is the striatum</button>
            </>}
          <span className="count">{depth.toFixed(1)} mm deep</span>
          <label className="probe-check" data-tip="Draw a mark in the log for every cell passed, so you can do this by eye"><input type="checkbox" checked={marks} onChange={e => setMarks(e.target.checked)} />Show marks (no sound needed)</label>
        </div>}
        {waiting && !stopped && !marks && <p className="t" role="status">No sound yet: tap one of the four sounds once, then hold again.</p>}
        {mute && <p className="t" role="status">This browser plays no sound here. Turn on Show marks to find the striatum by eye.</p>}
      </div>
    </main>
  )
}
