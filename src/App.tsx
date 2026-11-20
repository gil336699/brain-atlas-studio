// Brain Atlas Studio: human and mouse striatum sections side by side, from
// live partial reads of the Allen Brain Cell Atlas, with license and credit
// on every view and every export.
import { useCallback, useEffect, useMemo, useState } from 'react'
import { checkIndex, humanBytes, mouseBytes, type DataIndex } from './data/dataIndex'
import { DATASETS, SECTION_DATASETS, type DatasetId } from './data/licenses'
import type { SectionData, Species } from './data/types'
import { FOCUS_DEFAULT, VIEW_NAMES, type ViewKind } from './export/sheet'
import { DataClient } from './worker/client'
import { CreditsDialog, ExportDialog, HelpDialog } from './components/Dialogs'
import { LicenseBadge } from './components/LicenseBadge'
import { Stage, type PaneLoad } from './components/Stage'
import { TooltipLayer } from './components/Tooltip'
import { storage } from './lib/storage'

const IDLE: PaneLoad = { status: 'idle', loaded: 0, total: 0, stage: '' }
const VIEWS: { key: ViewKind; label: string; tip: string; shortcut: string }[] = [
  { key: 'pair', label: 'Side by side', tip: 'Each section fitted to its pane', shortcut: '1' },
  { key: 'scale', label: 'One scale', tip: 'Both sections at the same scale, to compare sizes', shortcut: '2' },
  { key: 'confidence', label: 'Confidence', tip: 'How sure each cell-type call is', shortcut: '3' },
]

export default function App() {
  const client = useMemo(() => new DataClient(), [])
  const [index, setIndex] = useState<DataIndex | null>(null)
  const [indexError, setIndexError] = useState<string | null>(null)
  const [view, setView] = useState<ViewKind>('pair')
  const [mouseAt, setMouseAt] = useState(0)
  const [mouseShown, setMouseShown] = useState(0)
  const [humanLabel, setHumanLabel] = useState('')
  const [mouse, setMouse] = useState<SectionData | null>(null)
  const [human, setHuman] = useState<SectionData | null>(null)
  // Progress and errors arrive from the worker; "loading" is derived from
  // which section is wanted versus which one is shown.
  const [prog, setProg] = useState<Record<Species, { label: string; loaded: number; total: number; stage: string } | null>>({ mouse: null, human: null })
  const [errs, setErrs] = useState<Record<Species, { label: string; message: string } | null>>({ mouse: null, human: null })
  const [bytes, setBytes] = useState(0)
  const [dialog, setDialog] = useState<'credits' | 'export' | 'help' | null>(() => (storage.get('bas.quickstart') ? null : 'help'))
  const [retry, setRetry] = useState({ mouse: 0, human: 0 })

  useEffect(() => {
    fetch('./data-index.json').then(r => { if (!r.ok) throw new Error(`The data index could not be read (${r.status}).`); return r.json() })
      .then(raw => {
        const ix = checkIndex(raw)
        setIndex(ix)
        const k = Math.max(0, ix.mouse.sections.findIndex(s => s.label === ix.mouse.defaultSection))
        setMouseAt(k)
        setMouseShown(k)
        setHumanLabel(ix.human.defaultPlane)
      })
      .catch(err => setIndexError(err instanceof Error ? err.message : String(err)))
  }, [])

  // Load a section whenever its choice changes; cancel the one in flight.
  const mouseLabel = index?.mouse.sections[mouseAt]?.label
  useEffect(() => {
    if (!index || !mouseLabel) return
    const job = client.load('mouse', mouseLabel, index, p => setProg(o => ({ ...o, mouse: { label: mouseLabel, ...p } })))
    job.promise.then(d => { setBytes(b => b + d.bytes); setMouse(d) })
      .catch((err: Error) => setErrs(o => ({ ...o, mouse: { label: mouseLabel, message: err.message } })))
    return job.cancel
  }, [client, index, mouseLabel, retry.mouse])
  useEffect(() => {
    if (!index || !humanLabel) return
    const job = client.load('human', humanLabel, index, p => setProg(o => ({ ...o, human: { label: humanLabel, ...p } })))
    job.promise.then(d => { setBytes(b => b + d.bytes); setHuman(d) })
      .catch((err: Error) => setErrs(o => ({ ...o, human: { label: humanLabel, message: err.message } })))
    return job.cancel
  }, [client, index, humanLabel, retry.human])

  const paneLoad = (species: Species, wanted: string | undefined, shown: SectionData | null, total: number): PaneLoad => {
    const e = errs[species]
    if (wanted && e?.label === wanted) return { ...IDLE, status: 'error', message: e.message }
    if (wanted && shown?.label !== wanted) {
      const p = prog[species]
      return p?.label === wanted ? { status: 'loading', loaded: p.loaded, total: p.total, stage: p.stage } : { status: 'loading', loaded: 0, total, stage: 'Downloading cells' }
    }
    return { ...IDLE, status: shown ? 'ready' : 'idle' }
  }
  const mouseEntry = index?.mouse.sections[mouseAt]
  const humanPlane = index?.human.planes.find(p => p.label === humanLabel)
  const mouseLoad = paneLoad('mouse', mouseLabel, mouse, mouseEntry ? mouseBytes(mouseEntry) : 0)
  const humanLoad = paneLoad('human', humanLabel || undefined, human, humanPlane ? humanBytes(humanPlane) : 0)

  // Choosing a section clears that pane's old error, so a section that failed
  // once loads afresh when you come back to it.
  const chooseMouse = useCallback((k: number) => {
    setErrs(o => (o.mouse ? { ...o, mouse: null } : o))
    setMouseShown(k)
    setMouseAt(k)
  }, [])
  const chooseHuman = (label: string) => {
    setErrs(o => (o.human ? { ...o, human: null } : o))
    setHumanLabel(label)
  }
  const step = useCallback((d: number) => {
    if (!index) return
    chooseMouse(Math.max(0, Math.min(index.mouse.sections.length - 1, mouseShown + d)))
  }, [index, mouseShown, chooseMouse])
  // Screen readers and some touch input move the slider without pointer or
  // key events, so a short pause after the last change also loads it.
  useEffect(() => {
    if (mouseShown === mouseAt) return
    const t = setTimeout(() => chooseMouse(mouseShown), 350)
    return () => clearTimeout(t)
  }, [mouseShown, mouseAt, chooseMouse])

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (dialog || e.metaKey || e.ctrlKey || e.altKey) return
      const t = e.target as HTMLElement
      if (t.tagName === 'SELECT' || (t.tagName === 'INPUT' && (t as HTMLInputElement).type !== 'radio')) return
      // Arrow keys on the view buttons move between views, as radios do.
      if (t.tagName === 'INPUT' && e.key.startsWith('Arrow')) return
      if (e.key === '1' || e.key === '2' || e.key === '3') setView(VIEWS[Number(e.key) - 1]!.key)
      else if (e.key === 'ArrowLeft') step(-1)
      else if (e.key === 'ArrowRight') step(1)
      else if (e.key === 'e' || e.key === 'E') setDialog('export')
      else if (e.key === 'c' || e.key === 'C') setDialog('credits')
      else if (e.key === '?') setDialog('help')
      else return
      e.preventDefault()
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [dialog, step])

  const ids: DatasetId[] = [...SECTION_DATASETS.human, ...SECTION_DATASETS.mouse]
  const v = VIEW_NAMES[view]
  const sections = index?.mouse.sections ?? []
  const closeDialog = useCallback(() => { if (dialog === 'help') storage.set('bas.quickstart', '1'); setDialog(null) }, [dialog])

  return (
    <div className="app">
      <TooltipLayer />
      <header className="topbar">
        <div className="brand"><h1>Brain Atlas Studio</h1><span>Human and mouse brain cells, side by side, live from the Allen Brain Cell Atlas</span></div>
        <fieldset className="seg" aria-label="View">
          {VIEWS.map(o => (
            <label key={o.key} data-tip={o.tip} data-key={o.shortcut}>
              <input type="radio" name="view" checked={view === o.key} onChange={() => setView(o.key)} />{o.label}
            </label>
          ))}
        </fieldset>
        <div className="group">
          <span className="k" id="mouse-k">Mouse section</span>
          <button className="btn icon" aria-label="Previous mouse section" data-tip="Previous section, toward the front" data-key="←" disabled={!index || mouseShown === 0} onClick={() => step(-1)}>‹</button>
          <input type="range" aria-labelledby="mouse-k" min={0} max={Math.max(0, sections.length - 1)} value={mouseShown} disabled={!index}
            aria-valuetext={index ? `Section ${mouseShown + 1} of ${sections.length}` : undefined}
            data-tip="Drag to move through the brain, from front to back"
            onChange={e => setMouseShown(Number(e.target.value))}
            onPointerUp={() => chooseMouse(mouseShown)} onKeyUp={() => chooseMouse(mouseShown)} />
          <button className="btn icon" aria-label="Next mouse section" data-tip="Next section, toward the back" data-key="→" disabled={!index || mouseShown >= sections.length - 1} onClick={() => step(1)}>›</button>
          <span className="count" aria-live="polite">{index ? `${mouseShown + 1} of ${sections.length}` : '…'}</span>
        </div>
        <div className="group">
          <label className="k" htmlFor="plane">Human plane</label>
          <select id="plane" value={humanLabel} disabled={!index} onChange={e => chooseHuman(e.target.value)} data-tip="One level within a 4 mm slab of one donor's right hemisphere, through the basal ganglia. Each slab has two or three planes">
            {index?.human.planes.map(p => <option key={p.label} value={p.label}>{p.label.replace('H22.30.001.', '')} ({(p.rows / 1000).toFixed(0)}k cells, {(humanBytes(p) / 1e6).toFixed(0)} MB)</option>)}
          </select>
        </div>
        <div className="actions">
          <button className="btn primary" onClick={() => setDialog('export')} data-tip="Save an A3 sheet with a title block" data-key="E">Export</button>
          <button className="btn" onClick={() => setDialog('credits')} data-tip="Licenses, credits and how the data arrives" data-key="C">Credits</button>
          <button className="btn icon" aria-label="Help" onClick={() => setDialog('help')} data-tip="Quick start and keyboard shortcuts" data-key="?">?</button>
        </div>
      </header>

      {indexError
        ? <main className="stage" style={{ display: 'grid', placeItems: 'center', color: '#8A1C14' }}><p role="alert">{indexError}</p></main>
        : <Stage view={view} human={human} mouse={mouse} humanLoad={humanLoad} mouseLoad={mouseLoad} focus={FOCUS_DEFAULT}
            onCredits={() => setDialog('credits')} onRetry={(s: Species) => { setErrs(o => ({ ...o, [s]: null })); setRetry(r => ({ ...r, [s]: r[s] + 1 })) }} />}

      <footer className="titleblock">
        <div><span className="tb-k">Drawing</span><b>{v.id}</b> {v.name}</div>
        <div><span className="tb-k">Scale</span>{view === 'scale' ? 'One scale for both; see the scale bars' : 'Each pane fitted; see its scale bar'}</div>
        <div>
          <span className="tb-k">Data and license</span>
          <div className="tb-badges">{ids.map(id => (
            <span key={id} className="tb-item"><LicenseBadge kind={DATASETS[id].license} tip={`${DATASETS[id].title}. ${DATASETS[id].licenseNote}`} onClick={() => setDialog('credits')} /> {DATASETS[id].short}</span>
          ))}</div>
          <div className="tb-credit">Human: Allen Institute, BICAN HMBA. Mouse: Zhuang lab and Allen Institute (Zhang et al. 2023), names from Yao et al. 2023.</div>
        </div>
      </footer>

      {dialog === 'credits' && <CreditsDialog ids={ids} bytes={bytes} onClear={() => client.clearCache()} onClose={closeDialog}
        counts={index ? { planes: index.human.planes.length, sections: index.mouse.sections.length, unregistered: index.mouse.sections.filter(s => !s.ccfRows).length } : null} />}
      {dialog === 'export' && <ExportDialog view={view} sections={[human, mouse]} focus={FOCUS_DEFAULT} onClose={closeDialog} />}
      {dialog === 'help' && <HelpDialog onClose={closeDialog} />}
    </div>
  )
}
