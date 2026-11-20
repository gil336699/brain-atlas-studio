// The app's dialogs: data credits, export sheet, and help with a quick start.
import { Fragment, useEffect, useMemo, useState } from 'react'
import { DATASETS, type DatasetId } from '../data/licenses'
import type { SectionData } from '../data/types'
import { renderSheetPNG } from '../export/png'
import { magLabel, sheetLayout, sheetSVG, titleRows, type ViewKind } from '../export/sheet'
import { METHOD_3D, renderSheet3DPNG, sheet3DLayout, sheet3DSVG, sheetFromBuild, titleRows3D, type Sheet3D } from '../export/sheet3d'
import type { Neuron } from '../data/neurons'
import { buildDetail, buildLadder, buildNeurons } from '../viewsDetail/build'
import { buildCellMix, buildCircuit, buildScheduleSheet } from '../viewsDiagram/build'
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

interface ExportProps {
  drawing: DrawingId
  sections: (SectionData | null)[]
  focus: GroupKey[]
  meshes: Record<string, Mesh> | null
  view3d: View3D
  mouse: SectionData | null
  human: SectionData | null
  neurons: { human: Neuron; mouse: Neuron } | null
  sectionAp: number | null
  onClose: () => void
}
const SECTION_KIND: Partial<Record<DrawingId, ViewKind>> = { 'V-01': 'pair', 'V-02': 'scale', 'V-04': 'confidence' }

export function ExportDialog({ drawing, sections, focus, meshes, view3d, mouse, human, neurons, sectionAp, onClose }: ExportProps) {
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
    if (drawing === 'V-08') return neurons ? sheetFromBuild(drawing, (W, H, sc) => buildNeurons(neurons, W, H, { scale: sc }), 'mag', 'Reconstructions read live from the Allen Cell Types API, set upright with each specimen’s alignment. Axons left out.') : null
    if (drawing === 'V-09') return human || mouse ? sheetFromBuild(drawing, (W, H, sc) => buildDetail({ human, mouse }, W, H, { scale: sc }), 'mag', 'Cells drawn as 10 µm discs; counts are cells in one section, not per volume.') : null
    if (drawing === 'V-10') return meshes && mouse && neurons ? sheetFromBuild(drawing, (W, H) => buildLadder(meshes, mouse, neurons.mouse, sectionAp, W, H, measure), 'frames', METHOD_3D) : null
    if (drawing === 'V-11') return sheetFromBuild(drawing, (W, H) => buildCircuit('healthy', W, H), 'diagram', 'The classic rate model of the basal ganglia (Albin, Young and Penney 1989; DeLong 1990), simplified.')
    if (drawing === 'V-13') return human || mouse ? sheetFromBuild(drawing, (W, H) => buildCellMix({ human, mouse }, W, H), 'diagram', 'Cells in the striatum of the current human plane and mouse section; each square is 1 %.') : null
    if (drawing === 'V-14') return human || mouse ? sheetFromBuild(drawing, (W, H) => buildScheduleSheet({ human, mouse }, W, H), 'diagram', 'Cell types as each atlas’s own taxonomy names them.') : null
    return null
  }, [drawing, meshes, view3d, mouse, human, neurons, sectionAp])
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
  const waiting = drawing === 'V-17' ? 'the learning path is a guide, not a drawing; export the drawings it opens' : is3D(drawing) ? 'the atlas is still loading' : drawing === 'V-08' ? 'the neurons are still loading' : drawing === 'V-10' ? 'the atlas, section and neuron are still loading' : 'the sections are still loading'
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
          {drawings.map(x => <tr key={x.id}><td><b>{x.id}</b></td><td>{x.name}<br /><span style={{ color: 'var(--sub)' }}>{x.about}</span></td></tr>)}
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
      </ul>
      <p className="lede" style={{ marginTop: 14 }}>Version {__APP_VERSION__}.</p>
      <div className="row"><button className="btn primary" onClick={onClose}>Start</button></div>
    </Modal>
  )
}
