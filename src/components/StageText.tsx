// Drawings that are better as text than as pictures: the taxonomy schedule
// (V-14), as real tables a screen reader can read, and the learning path
// (V-17), a guided route through the other drawings.
import type { DatasetId } from '../data/licenses'
import type { SectionData } from '../data/types'
import { ACCENT, CONTEXT } from '../draw/tokens'
import type { GroupKey } from '../data/groups'
import type { DrawingId } from '../views/drawings'
import { scheduleRows } from '../viewsDiagram/build'
import { PaneBadge } from './LicenseBadge'
import type { PaneLoad } from './Stage'

/** The mark of a group, as in the section drawings: dot, ring or grey square. */
function Mark({ g }: { g: GroupKey }) {
  return (
    <svg width="12" height="12" aria-hidden="true">
      {g === 'd1' ? <circle cx="6" cy="6" r="4" fill={ACCENT} /> : g === 'd2' ? <circle cx="6" cy="6" r="4" fill="none" stroke={ACCENT} strokeWidth="1.5" /> : <rect x="3" y="3" width="6" height="6" fill={CONTEXT[g]} />}
    </svg>
  )
}

function Schedule({ d, caption }: { d: SectionData; caption: string }) {
  const { rows, rest, total } = scheduleRows(d)
  return (
    <table className="schedule">
      <caption><b>{caption}</b><span>{d.title}. {total.toLocaleString('en-US')} cells in the striatum{d.species === 'human' ? ', subclass score 0.50 or more' : ''}.</span></caption>
      <thead><tr><th scope="col"><span className="visually-hidden">Mark</span></th><th scope="col">Cell type</th><th scope="col" className="grp">Group</th><th scope="col" className="num">Cells</th><th scope="col" className="num">Share</th></tr></thead>
      <tbody>
        {rows.map(r => (
          <tr key={r.subclass}><td><Mark g={r.mark} /></td><td>{r.subclass}<span className="grp-under">{r.group}</span></td><td className="grp">{r.group}</td><td className="num">{r.count.toLocaleString('en-US')}</td><td className="num">{(r.share * 100).toFixed(1)} %</td></tr>
        ))}
        {total === 0 && <tr className="rest"><td /><td colSpan={4}>No striatum in this {d.species === 'human' ? 'plane' : 'section'}.</td></tr>}
        {rest.types > 0 && <tr className="rest"><td /><td>{rest.types} more types, each under 0.3 %</td><td className="grp" /><td className="num">{rest.count.toLocaleString('en-US')}</td><td className="num">{(rest.share * 100).toFixed(1)} %</td></tr>}
      </tbody>
    </table>
  )
}

export function StageSchedule({ human, mouse, load, datasets, onCredits, onRetry }: { human: SectionData | null; mouse: SectionData | null; load: PaneLoad; datasets: DatasetId[]; onCredits: () => void; onRetry: () => void }) {
  return (
    <main className="stage stage-text">
      <div className="text-head">
        <div>
          <h2 className="pane-title">Taxonomy schedule</h2>
          <div className="t">Every cell type in the striatum of the current human plane and mouse section, with its group, count and share, like a schedule on a drawing set. Names are each atlas&apos;s own taxonomy.</div>
        </div>
        <PaneBadge ids={datasets} onClick={onCredits} />
      </div>
      {load.status === 'loading' && <p className="lede" role="status">Loading the sections…</p>}
      {load.status === 'error' && (
        <div className="loading error" role="alert" style={{ position: 'static', margin: '12px 0' }}>
          <b>The sections could not be loaded.</b>
          <p style={{ margin: '6px 0' }}>{load.message}</p>
          <button className="btn" onClick={onRetry}>Try again</button>
        </div>
      )}
      <div className="schedules">
        {human && <Schedule d={human} caption="Human striatum" />}
        {mouse && <Schedule d={mouse} caption="Mouse caudoputamen and accumbens" />}
      </div>
    </main>
  )
}

const STEPS: { id: DrawingId; title: string; look: string }[] = [
  { id: 'V-03', title: 'Where the striatum is', look: 'Find the section line A. How far back in the brain does the striatum reach?' },
  { id: 'V-05', title: 'The parts of the basal ganglia', look: 'Which parts are largest, and which are small enough to miss? Read the volumes in the key.' },
  { id: 'V-07', title: 'How they sit inside the brain', look: 'Turn the brain. Which parts lie next to the thalamus?' },
  { id: 'V-01', title: 'The cells, human and mouse', look: 'Where do D1 and D2 spiny neurons sit? Are they mixed or separate?' },
  { id: 'V-02', title: 'At one scale', look: 'How many times wider is the human striatum than the mouse one in these sections?' },
  { id: 'V-10', title: 'From brain to neuron', look: 'Follow the steps in magnification from the whole brain to one cell.' },
  { id: 'V-08', title: 'Neurons at one scale', look: 'Compare the heights. What does a taller dendrite mean for wiring?' },
  { id: 'V-13', title: 'The cell mix', look: 'What share of the striatum is spiny neurons? How do the species differ?' },
  { id: 'V-11', title: 'The circuit', look: 'Trace the direct and indirect paths. In the classic model, which path releases movement, and which brakes it?' },
  { id: 'V-12', title: 'When dopamine cells are lost', look: 'Which paths change in Parkinson’s? Do the nigra samples show the loss clearly, and why not?' },
  { id: 'V-18', title: 'Alzheimer’s in the caudate', look: 'Does any cell type’s share move with the disease score? Compare with what is known for the cortex.' },
  { id: 'V-15', title: 'Across species', look: 'Which cell types were sampled in all three primates? What does a dash mean, and what does it not mean?' },
  { id: 'V-20', title: 'How the cortex is built', look: 'Which cells come first, and which appear only after birth?' },
  { id: 'V-19', title: 'The striatum in old age', look: 'Which cell type becomes rarer in old mice, and where were those cells going?' },
]

export function StageLearning({ onOpen, available }: { onOpen: (id: DrawingId) => void; available: (id: DrawingId) => boolean }) {
  const steps = STEPS.filter(s => available(s.id))
  return (
    <main className="stage stage-text">
      <div className="text-head">
        <div>
          <h2 className="pane-title">Learning path: the basal ganglia</h2>
          <div className="t">A route through the drawings, from where the striatum is to how its circuit works. Open each drawing, look for the answer, then come back.</div>
        </div>
      </div>
      <ol className="path">
        {steps.map((s, i) => (
          <li key={s.id}>
            <span className="stop" aria-hidden="true">{i + 1}</span>
            <div>
              <h3>{s.title}</h3>
              <p>{s.look}</p>
              <button className="btn" onClick={() => onOpen(s.id)} data-tip={`Open ${s.id}`}>Open {s.id}</button>
            </div>
          </li>
        ))}
      </ol>
    </main>
  )
}
