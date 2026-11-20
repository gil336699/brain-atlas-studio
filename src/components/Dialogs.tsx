// The app's dialogs: data credits, export sheet, and help with a quick start.
import { Fragment, useState } from 'react'
import { DATASETS, type DatasetId } from '../data/licenses'
import type { SectionData } from '../data/types'
import { renderSheetPNG } from '../export/png'
import { magLabel, sheetLayout, sheetSVG, titleRows, VIEW_NAMES, type ViewKind } from '../export/sheet'
import type { GroupKey } from '../data/groups'
import { LicenseBadge } from './LicenseBadge'
import { Modal } from './Modal'

export interface DataCounts { planes: number; sections: number; unregistered: number }
export function CreditsDialog({ ids, bytes, counts, onClear, onClose }: { ids: DatasetId[]; bytes: number; counts: DataCounts | null; onClear: () => Promise<void>; onClose: () => void }) {
  const [cleared, setCleared] = useState(false)
  return (
    <Modal title="Data and credits" lede="Every dataset shown, with its license and how to credit it. Exports carry the same list in their title block." onClose={onClose}>
      <table>
        <thead><tr><th>Dataset</th><th>License</th><th>Credit and citation</th></tr></thead>
        <tbody>
          {ids.map(id => {
            const d = DATASETS[id]
            return (
              <tr key={id}>
                <td><b>{d.title}</b><br /><span style={{ color: 'var(--sub)' }}>Release {d.release}</span></td>
                <td><LicenseBadge kind={d.license} /><br /><span style={{ color: 'var(--sub)' }}>{d.licenseNote}</span></td>
                <td>{d.credit}.<br /><span style={{ color: 'var(--sub)' }}>{d.citation}</span><br /><a href={d.source} target="_blank" rel="noreferrer">Source page</a></td>
              </tr>
            )
          })}
        </tbody>
      </table>
      {counts && <>
        <h2 style={{ marginTop: 18 }}>What the data is</h2>
        <p className="lede" style={{ marginBottom: 6 }}>
          Human: {counts.planes} planes from the right hemisphere of one donor, each one level within a 4 mm slab through the basal ganglia.
          Mouse: {counts.sections} coronal sections from one animal, each one hemisphere plus a strip past the midline; {counts.unregistered} sections at the front and back are not registered to the atlas, so they have no regions or position.
        </p>
      </>}
      <h2 style={{ marginTop: 18 }}>How the data arrives</h2>
      <p className="lede" style={{ marginBottom: 6 }}>
        The app stores no cell data. It reads only the rows of the section you view, straight from the Allen Brain Cell Atlas, and keeps them in this browser so the next visit is instant.
        This session downloaded {(bytes / 1e6).toFixed(1)} MB.
        In the human planes, cells whose subclass score is under 0.50 are hidden; the confidence view shows them all.
      </p>
      <div className="row">
        <button className="btn" data-tip="Delete the downloaded sections stored in this browser" onClick={async () => { await onClear(); setCleared(true) }}>{cleared ? 'Cleared' : 'Clear downloaded data'}</button>
        <button className="btn primary" onClick={onClose}>Done</button>
      </div>
    </Modal>
  )
}

export function ExportDialog({ view, sections, focus, onClose }: { view: ViewKind; sections: (SectionData | null)[]; focus: GroupKey[]; onClose: () => void }) {
  const [format, setFormat] = useState<'svg' | 'png'>('svg')
  const [busy, setBusy] = useState(false)
  const [saved, setSaved] = useState<string | null>(null)
  const [failed, setFailed] = useState<string | null>(null)
  const ready = sections.filter((s): s is SectionData => !!s)
  const layout = ready.length ? sheetLayout(view, ready, focus) : null
  const download = async () => {
    // Busy is shown with aria-disabled, not disabled: a disabled button drops
    // keyboard focus to the page, out of the dialog.
    if (!layout || busy) return
    setBusy(true)
    setSaved(null)
    setFailed(null)
    try {
      const file = `Brain Atlas Studio ${VIEW_NAMES[view].id} ${layout.date}.${format}`
      const blob = format === 'svg' ? new Blob([sheetSVG(layout)], { type: 'image/svg+xml' }) : await renderSheetPNG(layout, 150)
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = file
      document.body.appendChild(a)
      a.click()
      a.remove()
      setTimeout(() => URL.revokeObjectURL(url), 2000)
      setSaved(file)
    } catch (err) {
      setFailed(err instanceof Error ? err.message : String(err))
    } finally { setBusy(false) }
  }
  return (
    <Modal title="Export sheet" lede="An A3 landscape drawing sheet with a title block that names every dataset, its license and its credit." onClose={onClose}>
      <fieldset className="seg" style={{ marginBottom: 14 }} aria-label="File format">
        <label data-tip="Vector, at real millimetres. Opens in Illustrator with one layer per element"><input type="radio" name="fmt" checked={format === 'svg'} onChange={() => setFormat('svg')} />SVG (vector)</label>
        <label data-tip="An image of the sheet at 150 dots per inch"><input type="radio" name="fmt" checked={format === 'png'} onChange={() => setFormat('png')} />PNG (150 dpi)</label>
      </fieldset>
      {layout ? (
        <dl>
          {titleRows(layout).map(([k, v], i) => <Fragment key={i}><dt>{k}</dt><dd>{v}</dd></Fragment>)}
          <dt>Panes</dt><dd>{layout.panes.map(p => `${p.section.species === 'mouse' ? 'Mouse' : 'Human'} at ${magLabel(p.mag)}`).join(', ')}</dd>
        </dl>
      ) : <p className="lede">Nothing to export yet: the sections are still loading.</p>}
      <p className="lede" role="status" style={{ margin: '12px 0 0', minHeight: '1.4em' }}>
        {saved && <>Saved <b>{saved}</b> to your downloads.</>}
        {failed && <span className="error">The sheet could not be made: {failed}</span>}
      </p>
      <div className="row">
        <button className="btn" onClick={onClose}>{saved ? 'Done' : 'Cancel'}</button>
        <button className="btn primary" disabled={!layout} aria-disabled={busy || undefined} data-tip={layout ? 'Save the sheet' : 'Wait for the sections to load'} onClick={download}>{busy ? 'Making…' : `Download ${format.toUpperCase()}`}</button>
      </div>
    </Modal>
  )
}

export function HelpDialog({ onClose }: { onClose: () => void }) {
  return (
    <Modal title="Brain Atlas Studio" lede="Human and mouse brain cells, side by side, from live open data." onClose={onClose}>
      <h2 style={{ fontSize: 15 }}>Quick start</h2>
      <ol className="steps">
        <li><b>Pick a view</b> at the top: side by side, one scale, or confidence.</li>
        <li><b>Move through the mouse brain</b> with the section slider, or pick another human plane.</li>
        <li><b>Export a sheet</b> for Illustrator. Its title block carries every license and credit.</li>
      </ol>
      <h2 style={{ fontSize: 15, marginTop: 16 }}>Keyboard</h2>
      <table>
        <tbody>
          <tr><td><kbd>1</kbd> <kbd>2</kbd> <kbd>3</kbd></td><td>Side by side, one scale, confidence</td></tr>
          <tr><td><kbd>←</kbd> <kbd>→</kbd></td><td>Previous or next mouse section</td></tr>
          <tr><td><kbd>E</kbd></td><td>Export sheet</td></tr>
          <tr><td><kbd>C</kbd></td><td>Data and credits</td></tr>
          <tr><td><kbd>?</kbd></td><td>This help</td></tr>
          <tr><td><kbd>Esc</kbd></td><td>Close a dialog</td></tr>
        </tbody>
      </table>
      <h2 style={{ fontSize: 15, marginTop: 16 }}>Reading the drawing</h2>
      <ul className="steps">
        <li><b>Stipple.</b> When a view has more cells than room, every group is thinned by the same share, so relative density stays true.</li>
        <li><b>Canonical D1 and D2 spiny neurons</b> are the two classic striatal projection types. Eccentric spiny neurons, a few percent of spiny neurons that often carry both D1 and D2 markers, are drawn grey with all other cells.</li>
        <li><b>Mouse position</b> is the front-to-back distance in the Allen mouse atlas (CCF AP), with an approximate bregma position (bregma taken at CCF AP 5.4 mm, the International Brain Laboratory estimate).</li>
        <li><b>Scores</b> differ by species and cannot be compared. Human: MapMyCells bootstrapping probability. Mouse: the share of the 100 nearest reference cells that agree; the mouse release left out cells scoring under 0.80.</li>
      </ul>
      <p className="lede" style={{ marginTop: 14 }}>Version {__APP_VERSION__}.</p>
      <div className="row"><button className="btn primary" onClick={onClose}>Start</button></div>
    </Modal>
  )
}
