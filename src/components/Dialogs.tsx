// The app's dialogs: data credits, export sheet, and help with a quick start.
import { Fragment, useEffect, useMemo, useState } from 'react'
import { DATASETS, type DatasetId } from '../data/licenses'
import type { SectionData } from '../data/types'
import { renderSheetPNG } from '../export/png'
import { magLabel, sheetLayout, sheetSVG, titleRows, type ViewKind } from '../export/sheet'
import { renderSheet3DPNG, sheet3DLayout, sheet3DSVG, sheetFromBuild, titleRows3D, type ExportSpec, type Sheet3D } from '../export/sheet3d'
import { canvasMeasure } from '../draw/section'
import type { Mesh } from '../geom/surface'
import type { Drawing, DrawingId } from '../views/drawings'
import { fillDataURL } from '../views3d/paint'
import { is3D, type View3D } from '../views3d/layout'
import type { GroupKey } from '../data/groups'
import { LicenseBadge } from './LicenseBadge'
import { Modal } from './Modal'

export interface DataCounts { planes: number; sections: number; unregistered: number }
export function CreditsDialog({ ids, bytes, counts, onClear, onClose }: { ids: DatasetId[]; bytes: number; counts: DataCounts | null; onClear: () => Promise<void>; onClose: () => void }) {
  const [cleared, setCleared] = useState(false)
  return (
    <Modal title="Data and credits" lede="Every dataset shown, with its license and how to credit it. Exports carry the same list in their title block." onClose={onClose}>
      <table className="credits" role="table">
        <thead role="rowgroup"><tr role="row"><th role="columnheader">Dataset</th><th role="columnheader">License</th><th role="columnheader">Credit and citation</th></tr></thead>
        <tbody role="rowgroup">
          {ids.map(id => {
            const d = DATASETS[id]
            return (
              <tr key={id} role="row">
                <td role="cell"><b>{d.title}</b><br /><span style={{ color: 'var(--sub)' }}>Release {d.release}</span></td>
                <td role="cell"><LicenseBadge kind={d.license} /><br /><span style={{ color: 'var(--sub)' }}>{d.licenseNote}</span></td>
                <td role="cell">{d.credit}.<br /><span style={{ color: 'var(--sub)' }}>{d.citation}</span><br /><a href={d.source} target="_blank" rel="noreferrer">Source page</a></td>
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
      <p className="lede" style={{ marginBottom: 6 }}>
        One exception: the disease, old-age and development drawings count cells in tables too large for a browser (up to 1.7 GB). Scripts in the app’s repository read them once and keep only the counts per sample or donor (about 60 KB in all, no cells), which ship with the app; each count file records the source files it came from. The counts keep their sources’ licenses (most are CC BY-NC 4.0), not the app’s MIT license.
      </p>
      <div className="row">
        <button className="btn" data-tip="Delete the downloaded sections stored in this browser" onClick={async () => { await onClear(); setCleared(true) }}>{cleared ? 'Cleared' : 'Clear downloaded data'}</button>
        <button className="btn primary" onClick={onClose}>Done</button>
      </div>
    </Modal>
  )
}

interface ExportProps {
  drawing: DrawingId
  sections: (SectionData | null)[]
  focus: GroupKey[]
  meshes: Record<string, Mesh> | null
  view3d: View3D
  mouse: SectionData | null
  /** Every other drawing: how it is built for the sheet, or null while its data is missing. */
  spec: ExportSpec | null
  /** Why there is nothing to export yet, for the message and the disabled button. */
  waiting: string
  sectionAp: number | null
  onClose: () => void
}
const SECTION_KIND: Partial<Record<DrawingId, ViewKind>> = { 'V-01': 'pair', 'V-02': 'scale', 'V-04': 'confidence' }

export function ExportDialog({ drawing, sections, focus, meshes, view3d, mouse, spec, waiting, sectionAp, onClose }: ExportProps) {
  const [format, setFormat] = useState<'svg' | 'png'>('svg')
  const [busy, setBusy] = useState(false)
  const [saved, setSaved] = useState<string | null>(null)
  const [failed, setFailed] = useState<string | null>(null)
  const kind = SECTION_KIND[drawing]
  const ready = sections.filter((s): s is SectionData => !!s)
  // One layout per kind of drawing; both give the rows shown before saving.
  const layout = useMemo(() => (kind && ready.length ? sheetLayout(kind, ready, focus) : null), [kind, ready, focus])
  // Every other drawing is built as geometry and laid out by one sheet code.
  // Built a moment after the dialog opens, so opening it never freezes the page.
  const [layout3, setLayout3] = useState<Sheet3D | null>(null)
  const [preparing, setPreparing] = useState(true)
  const make3 = useMemo(() => (): Sheet3D | null => {
    const measure = canvasMeasure(document.createElement('canvas').getContext('2d')!)
    if (is3D(drawing)) return meshes ? sheet3DLayout(drawing, meshes, view3d, measure, { section: mouse, sectionAp }) : null
    return spec ? sheetFromBuild(drawing, spec.build, spec.scaleKind, spec.method, undefined, spec.subtitle) : null
  }, [drawing, meshes, view3d, mouse, spec, sectionAp])
  useEffect(() => {
    const t = setTimeout(() => { setLayout3(make3()); setPreparing(false) }, 30)
    return () => clearTimeout(t)
  }, [make3])
  const rows = layout ? titleRows(layout) : layout3 ? titleRows3D(layout3) : null
  const download = async () => {
    // Busy is shown with aria-disabled, not disabled: a disabled button drops
    // keyboard focus to the page, out of the dialog.
    if ((!layout && !layout3) || busy) return
    setBusy(true)
    setSaved(null)
    setFailed(null)
    try {
      const date = layout?.date ?? layout3!.date
      const file = `Brain Atlas Studio ${drawing} ${date}.${format}`
      let blob: Blob
      if (layout) blob = format === 'svg' ? new Blob([sheetSVG(layout)], { type: 'image/svg+xml' }) : await renderSheetPNG(layout, 150)
      else blob = format === 'svg' ? new Blob([sheet3DSVG(layout3!, fillDataURL(layout3!.built))], { type: 'image/svg+xml' }) : await renderSheet3DPNG(layout3!, 150)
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
        <label data-tip={is3D(drawing) ? 'Vector lines at real millimetres, one layer per element; the shading is one image layer' : 'Vector, at real millimetres. Opens in Illustrator with one layer per element'}><input type="radio" name="fmt" checked={format === 'svg'} onChange={() => setFormat('svg')} />SVG (vector)</label>
        <label data-tip="An image of the sheet at 150 dots per inch"><input type="radio" name="fmt" checked={format === 'png'} onChange={() => setFormat('png')} />PNG (150 dpi)</label>
      </fieldset>
      {rows ? (
        <dl>
          {rows.map(([k, v], i) => <Fragment key={i}><dt>{k}</dt><dd>{v}</dd></Fragment>)}
          {layout && <><dt>Panes</dt><dd>{layout.panes.map(p => `${p.section.species === 'mouse' ? 'Mouse' : 'Human'} at ${magLabel(p.mag)}`).join(', ')}</dd></>}
        </dl>
      ) : preparing && !kind ? <p className="lede" role="status">Preparing the sheet…</p> : <p className="lede">{drawing === 'V-17' ? 'Nothing to export' : 'Nothing to export yet'}: {waiting}.</p>}
      <p className="lede" role="status" style={{ margin: '12px 0 0', minHeight: '1.4em' }}>
        {saved && <>Saved <b>{saved}</b> to your downloads.</>}
        {failed && <span className="error">The sheet could not be made: {failed}</span>}
      </p>
      <div className="row">
        <button className="btn" onClick={onClose}>{saved ? 'Done' : 'Cancel'}</button>
        <button className="btn primary" disabled={!rows} aria-disabled={busy || undefined} data-tip={rows ? 'Save the sheet' : `Wait: ${waiting}`} onClick={download}>{busy ? 'Making…' : `Download ${format.toUpperCase()}`}</button>
      </div>
    </Modal>
  )
}

export function HelpDialog({ drawings, onClose }: { drawings: Drawing[]; onClose: () => void }) {
  return (
    <Modal title="Brain Atlas Studio" lede="Human and mouse brain cells and structures, as a set of drawings, from live open data." onClose={onClose}>
      <h2 style={{ fontSize: 15 }}>Quick start</h2>
      <ol className="steps">
        <li><b>Pick a drawing</b> with the button at the top, or step through them with <kbd>[</kbd> and <kbd>]</kbd>.</li>
        <li><b>Move through the mouse brain</b> with the section slider, pick a human plane, or drag a 3D drawing to turn it.</li>
        <li><b>Export a sheet</b> for Illustrator. Its title block carries every license and credit.</li>
      </ol>
      <h2 style={{ fontSize: 15, marginTop: 16 }}>Drawings</h2>
      <table>
        <tbody>
          {drawings.map(x => <tr key={x.id}><td style={{ whiteSpace: 'nowrap' }}><b>{x.id}</b></td><td>{x.name}<br /><span style={{ color: 'var(--sub)' }}>{x.about}</span></td></tr>)}
        </tbody>
      </table>
      <h2 style={{ fontSize: 15, marginTop: 16 }}>Keyboard</h2>
      <table>
        <tbody>
          <tr><td><kbd>[</kbd> <kbd>]</kbd></td><td>Previous or next drawing</td></tr>
          <tr><td><kbd>1</kbd> <kbd>2</kbd> <kbd>3</kbd></td><td>Side by side, one scale, confidence (V-01, V-02, V-04)</td></tr>
          <tr><td><kbd>←</kbd> <kbd>→</kbd></td><td>Previous or next mouse section</td></tr>
          <tr><td><kbd>E</kbd></td><td>Export sheet</td></tr>
          <tr><td><kbd>C</kbd></td><td>Data and credits</td></tr>
          <tr><td><kbd>?</kbd></td><td>This help</td></tr>
          <tr><td><kbd>Esc</kbd></td><td>Close a dialog</td></tr>
        </tbody>
      </table>
      <h2 style={{ fontSize: 15, marginTop: 16 }}>Reading the drawings</h2>
      <ul className="steps">
        <li><b>Stipple.</b> When a view has more cells than room, every group is thinned by the same share, so relative density stays true.</li>
        <li><b>Canonical D1 and D2 spiny neurons</b> are the two classic striatal projection types. Eccentric spiny neurons, a few percent of spiny neurons that often carry both D1 and D2 markers, are drawn grey with all other cells.</li>
        <li><b>Mouse position</b> is the front-to-back distance in the Allen mouse atlas (CCF AP), with an approximate bregma position (bregma taken at CCF AP 5.4 mm, the International Brain Laboratory estimate).</li>
        <li><b>Scores</b> differ by species and cannot be compared. Human: MapMyCells bootstrapping probability. Mouse: the share of the 100 nearest reference cells that agree; the mouse release left out cells scoring under 0.80.</li>
        <li><b>Mouse sections</b> are drawn as seen from behind: the animal's left is on the left.</li>
        <li><b>3D drawings</b> are built in your browser from the Allen mouse atlas (one hemisphere, sampled every 40 µm; surfaces smoothed, so detail under about 0.1 to 0.2 mm is not shown). Volumes are atlas volumes counted from the voxels; the atlas template is a little larger than a typical mouse brain. The thalamus is the atlas's thalamus division, which also holds the habenulae and the reticular nucleus. In the mouse, the internal globus pallidus is often called the entopeduncular nucleus. Each part has one pastel colour; shade appears only where one part sits in front of another, after David Goodsell's Illustrate. Line art keeps only lines nothing hides, after Michael Fogleman's ln.</li>
        <li><b>Parkinson’s lens (V-12).</b> The circuit is the classic model’s prediction. The dots beside it are real substantia nigra samples from the ASAP collection: each one’s dopamine neurons as a share of its neurons. The groups overlap: shares vary between samples far more than chance, mostly with how much of the dopamine-rich compact part each dissection took in. Studies that enrich dopamine neurons first show the loss clearly.</li>
        <li><b>Alzheimer’s lens (V-18).</b> One dot per donor, against SEA-AD’s pseudo-progression score (0 to 1). Most libraries were sorted to 70 % neuronal nuclei (some to 45–62 %), so each share is within its own group: neurons, or the other cells.</li>
        <li><b>Old age (V-19).</b> Unsorted samples hold few neurons, most of all in the dorsal striatum, so neuron types are shares of the neurons in libraries sorted for neurons, and the other types shares of the non-neuronal cells in unsorted libraries. Dorsal samples take in the deep cortex above the striatum, so compare young with old within each region.</li>
        <li><b>Development (V-20).</b> One bar per mouse in age order, evenly spaced rather than to a time scale. The youngest mice are whole brains, then cerebrum and brainstem, then visual cortex (brackets under the bars); the authors kept only cortical neural cells, so the early bars still hold the meninges of the whole brain.</li>
        <li><b>Four species (V-21).</b> Each primate’s plane is the one with the most striatum among those small enough to download quickly; the mouse is the section on show. The primate planes are tissue blocks whose edges cut the striatum, so their widths are minimums. Dot density compares only within a pane.</li>
        <li><b>Gene lens (V-22).</b> A cell counts as expressing a gene with about five or more transcripts. Counting single transcripts would mostly count transcripts assigned from neighbouring cells, and would overstate each gene and both together.</li>
        <li><b>Across species (V-15).</b> Each primate was sampled from its own dissections, so the dot sizes show which types were sampled and roughly how common, not exact shares; a dash means none was sampled, not that the species lacks the type. Mouse is not in these files.</li>
      </ul>
      <p className="lede" style={{ marginTop: 14 }}>Version {__APP_VERSION__}.</p>
      <div className="row"><button className="btn primary" onClick={onClose}>Start</button></div>
    </Modal>
  )
}
