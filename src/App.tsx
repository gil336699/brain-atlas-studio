// Brain Atlas Studio: a drawing set of the brain's cells and structures, human
// and mouse, from live reads of the Allen Brain Cell Atlas, with license and
// credit on every drawing and every export.
import { useCallback, useEffect, useMemo, useRef, useState, type ComponentType } from 'react'
import { checkIndex, humanBytes, mouseBytes, type DataIndex } from './data/dataIndex'
import { DATASETS, type DatasetId } from './data/licenses'
import type { SectionData, Species } from './data/types'
import type { Mesh } from './geom/surface'
import { canvasMeasure } from './draw/section'
import { FOCUS_DEFAULT, type ViewKind } from './export/sheet'
import { METHOD_3D, type ExportSpec } from './export/sheet3d'
import { DataClient } from './worker/client'
import { CreditsDialog, ExportDialog, HelpDialog } from './components/Dialogs'
import { DrawingPicker } from './components/DrawingPicker'
import { LicenseBadge } from './components/LicenseBadge'
import { Stage, type PaneLoad } from './components/Stage'
import { Stage3D } from './components/Stage3D'
import { StageBuilt } from './components/StageBuilt'
import { StageLearning, StageSchedule } from './components/StageText'
import { loadNeuron, NEURON_PAIR, type Neuron } from './data/neurons'
import { loadDisease, type DiseaseSummary } from './data/disease'
import { loadCrossSpecies, type CrossSpecies } from './data/crossSpecies'
import { APP_FILES, createNet, reach } from './data/net'
import { buildAlzheimers, buildParkinsons } from './viewsDisease/build'
import { buildFourSpecies, buildMatching } from './viewsSpecies/build'
import { buildGeneLens } from './viewsGene/build'
import { loadTime, type TimeSummary } from './data/time'
import { buildAging, buildDevelopment } from './viewsTime/build'
import { buildDetail, buildLadder, buildNeurons } from './viewsDetail/build'
import { buildCellMix, buildCircuit, buildScheduleSheet, CIRCUIT_CREDIT } from './viewsDiagram/build'
import type { ExperimentProps } from './components/StageProbe'
import { TooltipLayer } from './components/Tooltip'
import { keyForApp } from './lib/keys'
import { storage } from './lib/storage'
import { DRAWINGS, drawingById, stepDrawing, type DrawingId } from './views/drawings'
import { DEFAULT_VIEWS, is3D, type Turnable, type View3D } from './views3d/layout'

const IDLE: PaneLoad = { status: 'idle', loaded: 0, total: 0, stage: '' }
const SECTION_VIEW: Partial<Record<DrawingId, ViewKind>> = { 'V-01': 'pair', 'V-02': 'scale', 'V-04': 'confidence' }
/** Drawings that need the atlas surfaces, or the neuron reconstructions. */
const needs3d = (id: DrawingId) => is3D(id) || id === 'V-10'
const needsNeurons = (id: DrawingId) => id === 'V-08' || id === 'V-10'
/** Drawings that read the disease counts, or the cross-species taxonomy. */
const needsDisease = (id: DrawingId) => id === 'V-12' || id === 'V-18'
const needsCross = (id: DrawingId) => id === 'V-15'
const needsTime = (id: DrawingId) => id === 'V-19' || id === 'V-20'
/** The primate planes a drawing needs: all three for the line-up, the macaque (with its genes) for the gene lens. */
const primatesFor = (id: DrawingId): ('human' | 'macaque' | 'marmoset')[] => (id === 'V-21' ? ['human', 'macaque', 'marmoset'] : id === 'V-22' ? ['macaque'] : [])
/** Drawings that use the current mouse section and human plane. */
const USES_MOUSE = new Set<DrawingId>(['V-01', 'V-02', 'V-04', 'V-03', 'V-09', 'V-10', 'V-13', 'V-14', 'V-21', 'X-01', 'X-02'])
const USES_HUMAN = new Set<DrawingId>(['V-01', 'V-02', 'V-04', 'V-09', 'V-13', 'V-14'])
const fromHash = (): DrawingId => {
  let id = ''
  try { id = decodeURIComponent(location.hash.slice(1)) } catch { /* a malformed address opens the first drawing */ }
  return drawingById(id)?.id ?? 'V-01'
}

/** The experiments: each one's code loads the first time it opens. */
type ExperimentId = 'X-01' | 'X-02'
const isExperiment = (id: DrawingId): id is ExperimentId => id === 'X-01' || id === 'X-02'
const loadExperiment: Record<ExperimentId, () => Promise<ComponentType<ExperimentProps>>> = {
  'X-01': () => import('./components/StageProbe').then(m => m.StageProbe),
  'X-02': () => import('./components/StageMemory').then(m => m.StageMemory),
}

/** The short credit under the title block's badges. */
function creditLine(id: DrawingId): string {
  if (id === 'V-05' || id === 'V-06' || id === 'V-07') return 'Mouse atlas: Allen Institute for Brain Science (Wang et al. 2020).'
  if (id === 'V-08') return 'Neurons: Allen Cell Types Database, Allen Institute for Brain Science (mouse cell: Gouwens et al. 2019).'
  if (id === 'V-10') return 'Atlas: Allen Institute (Wang et al. 2020). Section: Zhuang lab and Allen Institute (Zhang et al. 2023). Neuron: Allen Cell Types Database.'
  if (id === 'V-11') return CIRCUIT_CREDIT
  if (id === 'V-12') return `${CIRCUIT_CREDIT} Samples: ASAP Collaborative Research Network, Team Lee (ASAP CRN Cloud v2.0.0); types after Siletti et al. 2023.`
  if (id === 'V-18') return 'SEA-AD consortium: Allen Institute, University of Washington and Kaiser Permanente Washington. Score after Gabitto et al. 2024.'
  if (id === 'V-22') return 'Macaque: Allen Institute for Brain Science, BICAN HMBA (Hewitt et al. 2026).'
  if (id === 'V-21') return 'Primates: Allen Institute for Brain Science, BICAN HMBA (Hewitt et al. 2026). Mouse: Zhuang lab and Allen Institute (Zhang et al. 2023).'
  if (id === 'V-19') return 'Allen Institute for Brain Science (Jin et al. 2025); names from the whole mouse brain taxonomy (Yao et al. 2023).'
  if (id === 'V-20') return 'Allen Institute for Brain Science, Developing Mouse Visual Cortex (Gao et al. 2025).'
  if (id === 'V-15') return 'Allen Institute for Brain Science, BICAN Human and Mammalian Brain Atlas (Johansen et al. 2026).'
  if (id === 'V-17') return 'A guide to the other drawings.'
  if (isExperiment(id)) return 'Mouse: Zhuang lab and Allen Institute (Zhang et al. 2023), names from Yao et al. 2023.'
  return 'Human: Allen Institute, BICAN HMBA. Mouse: Zhuang lab and Allen Institute (Zhang et al. 2023), names from Yao et al. 2023.'
}

export default function App() {
  const client = useMemo(() => new DataClient(), [])
  const [index, setIndex] = useState<DataIndex | null>(null)
  const [indexError, setIndexError] = useState<string | null>(null)
  const [drawing, setDrawing] = useState<DrawingId>(fromHash)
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
  const [dialog, setDialogNow] = useState<'credits' | 'export' | 'help' | null>(() => (storage.get('bas.quickstart') ? null : 'help'))
  const [retry, setRetry] = useState({ mouse: 0, human: 0 })
  // The atlas surfaces load the first time a 3D drawing opens, then stay.
  const [want3d, setWant3d] = useState(() => needs3d(fromHash()))
  const [meshes, setMeshes] = useState<Record<string, Mesh> | null>(null)
  const [meshProg, setMeshProg] = useState<{ loaded: number; total: number; stage: string } | null>(null)
  const [meshErr, setMeshErr] = useState<string | null>(null)
  const [meshTry, setMeshTry] = useState(0)
  // Each turnable drawing keeps its own angle, style and take-apart amount.
  const [views3d, setViews3d] = useState<Record<Turnable, View3D>>(DEFAULT_VIEWS)
  const [dragDraft, setDragDraft] = useState(false)
  const [slideDraft, setSlideDraft] = useState(false)
  const draft = dragDraft || slideDraft
  // The neuron reconstructions load the first time a drawing needs them, each
  // on its own, so one that fails never blocks the other.
  const [wantNeurons, setWantNeurons] = useState(() => needsNeurons(fromHash()))
  const [neurons, setNeurons] = useState<Record<Species, Neuron | null>>({ human: null, mouse: null })
  const [neuronErr, setNeuronErr] = useState<Record<Species, string | null>>({ human: null, mouse: null })
  const [neuronTry, setNeuronTry] = useState(0)
  const neuronsHave = useRef<Record<Species, boolean>>({ human: false, mouse: false })
  // The disease counts and the cross-species taxonomy load the first time a drawing needs them.
  const [want, setWant] = useState(() => ({ disease: needsDisease(fromHash()), cross: needsCross(fromHash()), time: needsTime(fromHash()) }))
  const [disease, setDisease] = useState<DiseaseSummary | null>(null)
  const [diseaseErr, setDiseaseErr] = useState<string | null>(null)
  const [diseaseTry, setDiseaseTry] = useState(0)
  const [cross, setCross] = useState<CrossSpecies | null>(null)
  const [crossErr, setCrossErr] = useState<string | null>(null)
  const [crossTry, setCrossTry] = useState(0)
  const [time, setTime] = useState<TimeSummary | null>(null)
  const [timeErr, setTimeErr] = useState<string | null>(null)
  const [timeTry, setTimeTry] = useState(0)
  // Macaque and marmoset planes for the four-species line-up, loaded the first time it opens.
  // Each primate's plane with the most striatum, so the line-up compares like with like.
  type OtherPrimate = 'human' | 'macaque' | 'marmoset'
  const [wantPrimates, setWantPrimates] = useState<Record<OtherPrimate, boolean>>(() => { const w = { human: false, macaque: false, marmoset: false }; for (const sp of primatesFor(fromHash())) w[sp] = true; return w })
  const [primates, setPrimates] = useState<Record<OtherPrimate, SectionData | null>>({ human: null, macaque: null, marmoset: null })
  const [primateProg, setPrimateProg] = useState<Record<OtherPrimate, { loaded: number; total: number; stage: string } | null>>({ human: null, macaque: null, marmoset: null })
  const [primateErr, setPrimateErr] = useState<Record<OtherPrimate, string | null>>({ human: null, macaque: null, marmoset: null })
  const [primateTry, setPrimateTry] = useState(0)
  const primatesHave = useRef<Record<OtherPrimate, boolean>>({ human: false, macaque: false, marmoset: false })
  // One load per species at a time: opening another drawing never cancels a download still wanted.
  const primateJobs = useRef<Record<OtherPrimate, { cancel: () => void } | null>>({ human: null, macaque: null, marmoset: null })
  // Picking a drawing (or Try again) starts its species afresh, so an old error does not linger over a new load.
  const wantPrimatesFor = useCallback((id: DrawingId) => {
    const sps = primatesFor(id)
    if (!sps.length) return
    setPrimateErr(o => (sps.some(sp => o[sp]) ? { ...o, ...Object.fromEntries(sps.map(sp => [sp, null])) } : o))
    setWantPrimates(w => (sps.every(sp => w[sp]) ? w : { ...w, ...Object.fromEntries(sps.map(sp => [sp, true])) }))
  }, [])

  useEffect(() => {
    reach('./data-index.json', undefined, APP_FILES).then(r => { if (!r.ok) throw new Error(`The data index could not be read (${r.status}).`); return r.json() })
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

  // An open dialog is one step in the history, so Back closes it and the drawing stays.
  const setDialog = useCallback((d: 'credits' | 'export' | 'help') => {
    if (!history.state?.dialog) history.pushState({ dialog: true }, '', location.href)
    setDialogNow(d)
  }, [])
  // A reload with a dialog open comes back without it: its step in the history is an ordinary one then.
  useEffect(() => { if (history.state?.dialog) history.replaceState(null, '', location.href) }, [])

  // The address holds the drawing (#V-05), so a link opens it; back and forward work.
  const pick = useCallback((id: DrawingId) => {
    setDrawing(id)
    if (needs3d(id)) setWant3d(true)
    if (needsNeurons(id)) setWantNeurons(true)
    wantPrimatesFor(id)
    if (needsDisease(id) || needsCross(id) || needsTime(id)) setWant(w => ({ disease: w.disease || needsDisease(id), cross: w.cross || needsCross(id), time: w.time || needsTime(id) }))
    if (location.hash !== `#${id}`) history.pushState(null, '', `#${id}`)
  }, [wantPrimatesFor])
  useEffect(() => {
    const onHash = () => {
      const id = fromHash()
      setDialogNow(null)
      // Forward onto a closed dialog's step: it is an ordinary one now, so a later Back never lands on nothing.
      if (history.state?.dialog) history.replaceState(null, '', location.href)
      setDrawing(id)
      if (needs3d(id)) setWant3d(true)
      if (needsNeurons(id)) setWantNeurons(true)
      wantPrimatesFor(id)
      if (needsDisease(id) || needsCross(id) || needsTime(id)) setWant(w => ({ disease: w.disease || needsDisease(id), cross: w.cross || needsCross(id), time: w.time || needsTime(id) }))
    }
    window.addEventListener('popstate', onHash)
    window.addEventListener('hashchange', onHash)
    return () => { window.removeEventListener('popstate', onHash); window.removeEventListener('hashchange', onHash) }
  }, [wantPrimatesFor])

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
  useEffect(() => {
    if (!index || !want3d || meshes) return
    const job = client.meshes(index, p => setMeshProg(p))
    job.promise.then(r => { setBytes(b => b + r.bytes); setMeshes(Object.fromEntries(r.meshes.map(m => [m.key, m]))) })
      .catch((err: Error) => setMeshErr(err.message))
    return job.cancel
  }, [client, index, want3d, meshes, meshTry])

  useEffect(() => {
    if (!wantNeurons) return
    const ctrl = new AbortController()
    for (const sp of ['human', 'mouse'] as const) {
      if (neuronsHave.current[sp]) continue
      loadNeuron(NEURON_PAIR[sp], ctrl.signal)
        .then(n => { neuronsHave.current[sp] = true; setNeurons(o => ({ ...o, [sp]: n })) })
        .catch((err: Error) => { if (!ctrl.signal.aborted) setNeuronErr(o => ({ ...o, [sp]: err.message })) })
    }
    return () => ctrl.abort()
  }, [wantNeurons, neuronTry])

  useEffect(() => {
    if (!want.disease || disease) return
    const ctrl = new AbortController()
    loadDisease(ctrl.signal).then(setDisease).catch((err: Error) => { if (!ctrl.signal.aborted) setDiseaseErr(err.message) })
    return () => ctrl.abort()
  }, [want.disease, disease, diseaseTry])
  useEffect(() => {
    if (!want.cross || cross || !index) return
    const ctrl = new AbortController()
    loadCrossSpecies(createNet(index.bucket, ctrl.signal)).then(setCross).catch((err: Error) => { if (!ctrl.signal.aborted) setCrossErr(err.message) })
    return () => ctrl.abort()
  }, [want.cross, cross, index, crossTry])
  useEffect(() => {
    if (!want.time || time) return
    const ctrl = new AbortController()
    loadTime(ctrl.signal).then(setTime).catch((err: Error) => { if (!ctrl.signal.aborted) setTimeErr(err.message) })
    return () => ctrl.abort()
  }, [want.time, time, timeTry])
  useEffect(() => {
    if (!index) return
    for (const sp of ['human', 'macaque', 'marmoset'] as const) {
      if (!wantPrimates[sp] || primatesHave.current[sp] || primateJobs.current[sp]) continue
      const label = sp === 'human' ? index.human.lineupPlane ?? index.human.defaultPlane : index[sp]?.defaultPlane
      if (!label) continue
      // Macaque and marmoset planes come with their gene rows (a few MB), for the gene lens.
      const job = client.load(sp, label, index, p => setPrimateProg(o => ({ ...o, [sp]: p })), { genes: sp !== 'human' && !!index[sp]?.genes })
      primateJobs.current[sp] = job
      job.promise.then(d => { primatesHave.current[sp] = true; setBytes(x => x + d.bytes); setPrimates(o => ({ ...o, [sp]: d })); setPrimateErr(o => (o[sp] ? { ...o, [sp]: null } : o)) })
        .catch((err: Error) => setPrimateErr(o => ({ ...o, [sp]: err.message })))
        .finally(() => { if (primateJobs.current[sp] === job) primateJobs.current[sp] = null })
    }
  }, [client, index, wantPrimates, primateTry])
  // Leaving the app cancels whatever is still downloading.
  useEffect(() => () => { for (const j of Object.values(primateJobs.current)) j?.cancel() }, [])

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
  const meshLoad: PaneLoad = meshErr ? { ...IDLE, status: 'error', message: meshErr }
    : meshes ? { ...IDLE, status: 'ready' }
      : { status: 'loading', loaded: meshProg?.loaded ?? 0, total: meshProg?.total ?? (index?.volumes?.ccf.size ?? 0) / 2, stage: meshProg?.stage ?? 'Downloading the atlas volume' }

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
  // A short pause after the take-apart slider stops brings back the full drawing.
  const apart = views3d['V-05'].explode
  useEffect(() => {
    if (!slideDraft) return
    const t = setTimeout(() => setSlideDraft(false), 220)
    return () => clearTimeout(t)
  }, [slideDraft, apart])

  const sectionView = SECTION_VIEW[drawing]
  const turn: Turnable = drawing === 'V-07' ? 'V-07' : 'V-05'
  const view3d = views3d[turn]
  const setView3d = (f: (v: View3D) => View3D) => setViews3d(o => ({ ...o, [turn]: f(o[turn]) }))
  const usesMouse = USES_MOUSE.has(drawing)
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (dialog || e.metaKey || e.ctrlKey || e.altKey) return
      if (!keyForApp(e.target as HTMLElement, e.key)) return
      if (e.key === '1') pick('V-01')
      else if (e.key === '2') pick('V-02')
      else if (e.key === '3') pick('V-04')
      else if (e.key === '[') pick(stepDrawing(drawing, -1))
      else if (e.key === ']') pick(stepDrawing(drawing, 1))
      else if (e.key === 'ArrowLeft' && usesMouse) step(-1)
      else if (e.key === 'ArrowRight' && usesMouse) step(1)
      else if (e.key === 'e' || e.key === 'E') setDialog('export')
      else if (e.key === 'c' || e.key === 'C') setDialog('credits')
      else if (e.key === '?') setDialog('help')
      else return
      e.preventDefault()
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [dialog, step, pick, drawing, usesMouse, setDialog])

  // An experiment's code loads the first time it opens; Escape goes back to the drawing before it.
  const [labs, setLabs] = useState<Partial<Record<ExperimentId, ComponentType<ExperimentProps>>>>({})
  const [labErr, setLabErr] = useState<ExperimentId | null>(null)
  const [labSheet, setLabSheet] = useState<ExportSpec | null>(null)
  const before = useRef<DrawingId>('V-01')
  useEffect(() => {
    if (!isExperiment(drawing)) { before.current = drawing; return }
    let on = true
    loadExperiment[drawing]().then(C => { if (on) setLabs(o => (o[drawing] ? o : { ...o, [drawing]: C })) }).catch(() => { if (on) setLabErr(drawing) })
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape' && !dialog && !(e.target as HTMLElement).closest('[role=listbox]')) pick(before.current) }
    window.addEventListener('keydown', key)
    return () => { on = false; window.removeEventListener('keydown', key) }
  }, [drawing, dialog, pick])

  const d = drawingById(drawing)!
  const Lab = isExperiment(drawing) ? labs[drawing] : undefined
  const sections = useMemo(() => index?.mouse.sections ?? [], [index])
  const closeDialog = useCallback(() => { if (dialog === 'help') storage.set('bas.quickstart', '1'); setDialogNow(null); if (history.state?.dialog) history.back() }, [dialog])
  // The atlas position (µm) of the section on show, not the one asked for, so the
  // key plan never marks one section while drawing another.
  const shownEntry = mouse ? index?.mouse.sections.find(e => e.label === mouse.label) : undefined
  const sectionAp = shownEntry && shownEntry.ccfRows > 0 ? shownEntry.z * 1000 : null
  const nearest = useCallback((ap: number) => {
    let best = -1, bd = Infinity
    sections.forEach((s, i) => { if (s.ccfRows > 0) { const dd = Math.abs(s.z * 1000 - ap); if (dd < bd) { bd = dd; best = i } } })
    return best
  }, [sections])
  const onPickAp = useCallback((ap: number) => { const k = nearest(ap); if (k >= 0) chooseMouse(k) }, [nearest, chooseMouse])
  const nearestLabel = useCallback((ap: number) => { const k = nearest(ap); return k >= 0 ? `Section ${k + 1}` : '' }, [nearest])
  const onView3d = useCallback((v: Partial<View3D>) => setViews3d(o => ({ ...o, [turn]: { ...o[turn], ...v } })), [turn])
  const allIds = Object.keys(DATASETS) as DatasetId[]
  const scaleText = sectionView === 'scale' ? 'One scale for both; see the scale bars' : sectionView ? 'Each pane fitted; see its scale bar'
    : drawing === 'V-10' ? 'Each frame has its own scale bar' : drawing === 'V-21' ? 'One scale for all four; see the scale bar' : drawing === 'V-22' ? 'One scale for both; see the scale bar' : drawing === 'V-11' || drawing === 'V-12' || drawing === 'V-13' || drawing === 'V-14' || drawing === 'V-15' || drawing === 'V-17' || drawing === 'V-18' || drawing === 'V-19' || drawing === 'V-20' ? 'Not to scale' : 'Fitted to the window; see the scale bar'
  // A load state for the neurons a drawing needs: an error names the cell that failed.
  const neuronLoad = (need: Species[]): PaneLoad => {
    const failed = need.filter(sp => neuronErr[sp]).map(sp => `${sp === 'human' ? 'Human' : 'Mouse'} cell: ${neuronErr[sp]}`)
    if (failed.length) return { ...IDLE, status: 'error', message: failed.join(' ') }
    if (need.every(sp => neurons[sp])) return { ...IDLE, status: 'ready' }
    return { status: 'loading', loaded: 0, total: 0, stage: 'Reading reconstructions from the Allen Cell Types Database' }
  }
  const pairLoad = neuronLoad(['human', 'mouse'])
  const retryNeurons = () => { setNeuronErr({ human: null, mouse: null }); setNeuronTry(t => t + 1) }
  // Drawings that use both sections report either one's error, naming it, and retry both.
  const sectionsLoad: PaneLoad = humanLoad.status === 'error' ? { ...humanLoad, message: `Human plane: ${humanLoad.message}` }
    : mouseLoad.status === 'error' ? { ...mouseLoad, message: `Mouse section: ${mouseLoad.message}` }
      : humanLoad.status === 'loading' ? humanLoad : mouseLoad
  const retrySections = () => { setErrs({ mouse: null, human: null }); setRetry(r => ({ human: r.human + 1, mouse: r.mouse + 1 })) }
  const ladderNeuron = neuronLoad(['mouse'])
  const ladderLoad: PaneLoad = meshLoad.status !== 'ready' ? meshLoad : ladderNeuron.status !== 'ready' ? ladderNeuron : mouseLoad.status === 'error' ? { ...mouseLoad, message: `Mouse section: ${mouseLoad.message}` } : mouseLoad
  const retryLadder = () => { setMeshErr(null); setMeshTry(t => t + 1); retryNeurons(); setErrs(o => ({ ...o, mouse: null })); setRetry(r => ({ ...r, mouse: r.mouse + 1 })) }
  const buildV08 = useMemo(() => (neurons.human || neurons.mouse ? (W: number, H: number) => buildNeurons(neurons, W, H) : null), [neurons])
  const buildV09 = useMemo(() => (human || mouse ? (W: number, H: number) => buildDetail({ human, mouse }, W, H) : null), [human, mouse])
  const buildV10 = useMemo(() => (meshes || mouse || neurons.mouse ? (W: number, H: number, measure: (s: string) => number) => buildLadder(meshes, mouse, neurons.mouse, sectionAp, W, H, measure) : null), [meshes, mouse, neurons, sectionAp])
  const buildV11 = useMemo(() => (W: number, H: number) => buildCircuit('healthy', W, H), [])
  const buildV13 = useMemo(() => (human || mouse ? (W: number, H: number) => buildCellMix({ human, mouse }, W, H) : null), [human, mouse])
  const buildV12 = useMemo(() => (disease ? (W: number, H: number) => buildParkinsons(disease, W, H) : null), [disease])
  const buildV18 = useMemo(() => (disease ? (W: number, H: number) => buildAlzheimers(disease, W, H) : null), [disease])
  const buildV21 = useMemo(() => (mouse || primates.human || primates.macaque || primates.marmoset ? (W: number, H: number) => buildFourSpecies({ mouse, ...primates }, W, H) : null), [mouse, primates])
  const NAME = { human: 'Human', macaque: 'Macaque', marmoset: 'Marmoset' } as const
  const primateLoad = (['human', 'macaque', 'marmoset'] as const).map((sp): PaneLoad => primates[sp] ? { ...IDLE, status: 'ready' } : index && sp !== 'human' && !index[sp]?.defaultPlane ? { ...IDLE, status: 'error', message: `The data index has no ${sp} planes yet.` } : primateErr[sp] ? { ...IDLE, status: 'error', message: `${NAME[sp]} plane: ${primateErr[sp]}` }
    : primates[sp] ? { ...IDLE, status: 'ready' } : { status: 'loading', loaded: primateProg[sp]?.loaded ?? 0, total: primateProg[sp]?.total ?? 0, stage: `${NAME[sp]}: ${primateProg[sp]?.stage ?? 'Downloading cells'}` })
  // A macaque plane read without its gene rows (an index rebuilt without them) is an error, not a blank pane.
  const geneLoad: PaneLoad = primates.macaque && !primates.macaque.genes ? { ...IDLE, status: 'error', message: 'This macaque plane came without its gene rows: the data index needs its gene ranges (npm run index).' } : primateLoad[1]!
  const buildV22 = useMemo(() => (primates.macaque?.genes ? (W: number, H: number) => buildGeneLens(primates.macaque!, ['DRD1', 'DRD2'], 'Macaque', W, H) : null), [primates.macaque])
  const lineupLoad: PaneLoad = primateLoad.find(l => l.status === 'error') ?? (mouseLoad.status === 'error' ? { ...mouseLoad, message: `Mouse section: ${mouseLoad.message}` } : primateLoad.find(l => l.status === 'loading') ?? mouseLoad)
  // Try again restarts only what failed: a species whose plane errored, and the mouse section if it did.
  const retryLineup = () => {
    setPrimateErr({ human: null, macaque: null, marmoset: null }); setPrimateTry(t => t + 1)
    if (errs.mouse) { setErrs(o => ({ ...o, mouse: null })); setRetry(r => ({ ...r, mouse: r.mouse + 1 })) }
  }
  const buildV19 = useMemo(() => (time ? (W: number, H: number) => buildAging(time, W, H) : null), [time])
  const buildV20 = useMemo(() => (time ? (W: number, H: number) => buildDevelopment(time, W, H) : null), [time])
  const timeLoad: PaneLoad = timeErr ? { ...IDLE, status: 'error', message: timeErr } : time ? { ...IDLE, status: 'ready' } : { status: 'loading', loaded: 0, total: 0, stage: 'Reading the counts over time' }
  const buildV15 = useMemo(() => (cross ? (W: number, H: number) => buildMatching(cross, W, H) : null), [cross])
  const diseaseLoad: PaneLoad = diseaseErr ? { ...IDLE, status: 'error', message: diseaseErr } : disease ? { ...IDLE, status: 'ready' } : { status: 'loading', loaded: 0, total: 0, stage: 'Reading the disease counts' }
  const crossLoad: PaneLoad = crossErr ? { ...IDLE, status: 'error', message: crossErr } : cross ? { ...IDLE, status: 'ready' } : { status: 'loading', loaded: 0, total: 0, stage: 'Reading the cross-species taxonomy from the Allen Brain Cell Atlas' }
  // How the current drawing goes on the export sheet, built from the same data as the screen.
  const exportSpec = useMemo((): ExportSpec | null => {
    const measure = (s: string) => canvasMeasure(document.createElement('canvas').getContext('2d')!)(s)
    if (drawing === 'V-08') return neurons.human || neurons.mouse ? { build: (W, H, sc) => buildNeurons(neurons, W, H, { scale: sc }), scaleKind: 'mag', method: 'Reconstructions read live from the Allen Cell Types API, set upright with each specimen’s alignment. Axons left out.' } : null
    if (drawing === 'V-09') return human || mouse ? { build: (W, H, sc) => buildDetail({ human, mouse }, W, H, { scale: sc }), scaleKind: 'mag', method: 'Cells drawn as 10 µm discs; counts are typed cells in one section, not per volume. Section insets not to scale.' } : null
    if (drawing === 'V-10') return meshes && mouse && neurons.mouse ? { build: (W, H) => buildLadder(meshes, mouse, neurons.mouse, sectionAp, W, H, measure), scaleKind: 'frames', method: METHOD_3D } : null
    if (drawing === 'V-11') return { build: (W, H) => buildCircuit('healthy', W, H), scaleKind: 'diagram', method: `The classic rate model of the basal ganglia, simplified. ${CIRCUIT_CREDIT}` }
    if (drawing === 'V-13') return human || mouse ? { build: (W, H) => buildCellMix({ human, mouse }, W, H), scaleKind: 'diagram', method: 'Typed cells in the striatum of the current human plane and mouse section; each square is 1 %.' } : null
    if (drawing === 'V-14') return human || mouse ? { build: (W, H) => buildScheduleSheet({ human, mouse }, W, H), scaleKind: 'diagram', method: 'Cell types as each atlas’s own taxonomy names them.' } : null
    if (drawing === 'V-12') return disease ? { build: (W, H) => buildParkinsons(disease, W, H), scaleKind: 'diagram', method: `The classic rate model, simplified, beside nigra samples after quality control, mapped to the whole human brain taxonomy by MapMyCells and counted per sample by scripts/build-disease.mjs (built ${disease.built}). Kamath T, et al. Nat Neurosci 25, 588–595 (2022), doi:10.1038/s41593-022-01061-1.` } : null
    if (drawing === 'V-18') return disease ? { build: (W, H) => buildAlzheimers(disease, W, H), scaleKind: 'diagram', method: `Nuclei per donor and type from the SEA-AD caudate taxonomy, counted by scripts/build-disease.mjs (built ${disease.built}); shares within neurons or within the other cells.` } : null
    if (drawing === 'V-15') return cross ? { build: (W, H) => buildMatching(cross, W, H), scaleKind: 'diagram', method: 'Cells per group and species from the basal ganglia cross-species taxonomy, read live; dot area is the share of a species’ sampled cells.' } : null
    if (drawing === 'V-22') return primates.macaque?.genes ? { build: (W, H, sc) => buildGeneLens(primates.macaque!, ['DRD1', 'DRD2'], 'Macaque', W, H, { scale: sc }), scaleKind: 'mag', method: 'Cells with about five or more transcripts of each gene (a value above 2 in the dataset’s example-gene table, MERSCOPE); each set thinned evenly.' } : null
    if (isExperiment(drawing)) return labSheet
    // The line-up exports only once all four sections are in, never as a partial sheet.
    if (drawing === 'V-21') return mouse && primates.human && primates.macaque && primates.marmoset ? { build: (W, H, sc) => buildFourSpecies({ mouse, ...primates }, W, H, { scale: sc }), scaleKind: 'mag', method: 'Each species’ plane or section at one magnification; cells thinned evenly within each section.' } : null
    if (drawing === 'V-19') return time ? { build: (W, H) => buildAging(time, W, H), scaleKind: 'diagram', method: `Cells per sample from the aging mouse dataset, counted by scripts/build-time.mjs (built ${time.built}): neuron types within neurons of neuron-sorted libraries, the others within non-neuronal cells of unsorted libraries; ventral and dorsal samples apart.` } : null
    if (drawing === 'V-20') return time ? { build: (W, H) => buildDevelopment(time, W, H), scaleKind: 'diagram', method: `Cells per mouse from unsorted libraries of the developing visual cortex dataset (whole brain, then cerebrum and brainstem, then visual cortex), counted by scripts/build-time.mjs (built ${time.built}). Gao Y, et al. Nature 647, 127–142 (2025).` } : null
    return null
  }, [drawing, neurons, human, mouse, meshes, sectionAp, disease, cross, time, primates, labSheet])
  const exportWaiting = drawing === 'X-01' ? 'lower the needle and stop it first' : drawing === 'X-02' ? 'draw your line and close it first' : drawing === 'V-17' ? 'the learning path is a guide, not a drawing; export the drawings it opens' : is3D(drawing) ? 'the atlas is still loading'
    : drawing === 'V-08' ? 'the neurons are still loading' : drawing === 'V-10' ? 'the atlas, section and neuron are still loading'
      : drawing === 'V-12' || drawing === 'V-18' ? 'the disease counts are still loading' : drawing === 'V-15' ? 'the taxonomy is still loading' : drawing === 'V-19' || drawing === 'V-20' ? 'the counts are still loading' : drawing === 'V-21' ? 'the four sections are still loading' : drawing === 'V-22' ? 'the macaque plane is still loading' : 'the sections are still loading'
  const isDefaultAngle = view3d.yaw === DEFAULT_VIEWS[turn].yaw && view3d.pitch === DEFAULT_VIEWS[turn].pitch

  return (
    <div className="app">
      <TooltipLayer />
      <header className="topbar">
        <div className="brand"><h1>Brain Atlas Studio</h1><span>Human and mouse brain cells, side by side, live from the Allen Brain Cell Atlas</span></div>
        <DrawingPicker current={drawing} onPick={pick} />
        {usesMouse && (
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
        )}
        {USES_HUMAN.has(drawing) && (
          <div className="group">
            <label className="k" htmlFor="plane">Human plane</label>
            <select id="plane" value={humanLabel} disabled={!index} onChange={e => chooseHuman(e.target.value)} data-tip="One level within a 4 mm slab of one donor's right hemisphere, through the basal ganglia. Each slab has two or three planes">
              {index?.human.planes.map(p => <option key={p.label} value={p.label}>{p.label.replace('H22.30.001.', '')} ({(p.rows / 1000).toFixed(0)}k cells, {(humanBytes(p) / 1e6).toFixed(0)} MB)</option>)}
            </select>
          </div>
        )}
        {(drawing === 'V-05' || drawing === 'V-07') && (
          <div className="group">
            <fieldset className="seg" aria-label="Drawing style">
              <label data-tip="Local colour and soft shade, with outlines"><input type="radio" name="style3d" checked={view3d.style === 'shaded'} onChange={() => setView3d(v => ({ ...v, style: 'shaded' }))} />Shaded</label>
              <label data-tip="Lines only, like a pen plotter: section lines and outlines with hidden lines removed"><input type="radio" name="style3d" checked={view3d.style === 'lines'} onChange={() => setView3d(v => ({ ...v, style: 'lines' }))} />Line art</label>
            </fieldset>
            {drawing === 'V-05' && <>
              <label className="k" htmlFor="explode">Take apart</label>
              <input id="explode" type="range" min={0} max={100} value={Math.round(view3d.explode * 100)} data-tip="Slide to take the parts apart or put them back"
                aria-valuetext={`${Math.round(view3d.explode * 100)} % apart`}
                onChange={e => { setSlideDraft(true); setView3d(v => ({ ...v, explode: Number(e.target.value) / 100 })) }} />
            </>}
            <button className="btn" disabled={isDefaultAngle} data-tip={isDefaultAngle ? 'The view is at its starting angle' : 'Turn back to the starting angle'} onClick={() => setView3d(v => ({ ...v, yaw: DEFAULT_VIEWS[turn].yaw, pitch: DEFAULT_VIEWS[turn].pitch }))}>Reset view</button>
          </div>
        )}
        <div className="actions">
          <button className="btn primary" onClick={() => setDialog('export')} data-tip="Save an A3 sheet with a title block" data-key="E">Export</button>
          <button className="btn" onClick={() => setDialog('credits')} data-tip="Licenses, credits and how the data arrives" data-key="C">Credits</button>
          <button className="btn icon" aria-label="Help" onClick={() => setDialog('help')} data-tip="Quick start and keyboard shortcuts" data-key="?">?</button>
        </div>
      </header>

      {indexError
        ? <main className="stage" style={{ display: 'grid', placeItems: 'center', color: '#8A1C14' }}><p role="alert">{indexError}</p></main>
        : sectionView
          ? <Stage view={sectionView} human={human} mouse={mouse} humanLoad={humanLoad} mouseLoad={mouseLoad} focus={FOCUS_DEFAULT}
              onCredits={() => setDialog('credits')} onRetry={(s: Species) => { setErrs(o => ({ ...o, [s]: null })); setRetry(r => ({ ...r, [s]: r[s] + 1 })) }} />
          : is3D(drawing)
            ? <Stage3D drawing={drawing} meshes={meshes} load={meshLoad} onRetry={() => { setMeshErr(null); setMeshTry(t => t + 1) }}
                view={view3d} onView={onView3d} draft={draft} onDraft={setDragDraft}
                datasets={d.datasets} onCredits={() => setDialog('credits')}
                section={mouse} sectionAp={sectionAp} sectionLoad={mouseLoad} onPickAp={onPickAp} nearestLabel={nearestLabel} />
            : drawing === 'V-08' ? <StageBuilt key="V-08" title="Neurons at one scale" subtitle="An upper-layer pyramidal neuron from each species, from the Allen Cell Types Database, set upright, on one ground line. Axons are left out" datasets={d.datasets} onCredits={() => setDialog('credits')} load={pairLoad} loadingWhat="the neurons" onRetry={retryNeurons} build={buildV08} tall={1.3} stackBelow={560} />
            : drawing === 'V-09' ? <StageBuilt key="V-09" title="Detail callout" subtitle="The same 0.3 × 0.3 mm window called out of the human and mouse striatum, at one scale" datasets={d.datasets} onCredits={() => setDialog('credits')} load={sectionsLoad} loadingWhat="the sections" onRetry={retrySections} build={buildV09} tall={1.9} stackBelow={760} />
            : drawing === 'V-10' ? <StageBuilt key="V-10" title="Scale ladder" subtitle="From the whole mouse brain to one neuron, in four steps; each step is magnified by the factor on its arrow" datasets={d.datasets} onCredits={() => setDialog('credits')} load={ladderLoad} loadingWhat="the ladder" onRetry={retryLadder} build={buildV10} tall={4.8} stackBelow={760} />
            : drawing === 'V-11' ? <StageBuilt key="V-11" title="The basal ganglia loop" subtitle="Direct, indirect and hyperdirect paths, as the classic rate model draws them" datasets={d.datasets} onCredits={() => setDialog('credits')} load={IDLE} loadingWhat="the diagram" onRetry={() => {}} build={buildV11} tall={1.1} />
            : drawing === 'V-13' ? <StageBuilt key="V-13" title="Cell mix by species" subtitle="The cell types of the striatum in the current human plane and mouse section" datasets={d.datasets} onCredits={() => setDialog('credits')} load={sectionsLoad} loadingWhat="the sections" onRetry={retrySections} build={buildV13} tall={3} stackBelow={680} />
            : drawing === 'V-12' ? <StageBuilt key="V-12" title="Parkinson’s lens" subtitle="The basal ganglia loop as the classic model predicts it in Parkinson’s, beside real substantia nigra samples" datasets={d.datasets} onCredits={() => setDialog('credits')} load={diseaseLoad} loadingWhat="the disease counts" onRetry={() => { setDiseaseErr(null); setDiseaseTry(t => t + 1) }} build={buildV12} tall={1.6} stackBelow={940} />
            : drawing === 'V-18' ? <StageBuilt key="V-18" title="Alzheimer’s lens" subtitle="Six cell types in the head of the caudate, donor by donor, along the course of Alzheimer’s disease" datasets={d.datasets} onCredits={() => setDialog('credits')} load={diseaseLoad} loadingWhat="the disease counts" onRetry={() => { setDiseaseErr(null); setDiseaseTry(t => t + 1) }} build={buildV18} tall={1.6} stackBelow={900} />
            : drawing === 'V-15' ? <StageBuilt key="V-15" title="Matching cell types across species" subtitle="One cross-species taxonomy of the basal ganglia: which cell types human, macaque and marmoset share" datasets={d.datasets} onCredits={() => setDialog('credits')} load={crossLoad} loadingWhat="the taxonomy" onRetry={() => { setCrossErr(null); setCrossTry(t => t + 1) }} build={buildV15} tall={1.3} stackBelow={1000} />
            : drawing === 'V-22' ? <StageBuilt key="V-22" title="Gene lens: the dopamine receptors" subtitle="Where DRD1 and DRD2 are switched on in one macaque plane through the striatum, side by side at one scale" datasets={d.datasets} onCredits={() => setDialog('credits')} load={geneLoad} loadingWhat="the macaque plane" onRetry={retryLineup} build={buildV22} tall={1.6} stackBelow={640} />
            : drawing === 'V-21' ? <StageBuilt key="V-21" title="Four species at one scale" subtitle="Each primate’s plane with the most striatum (within a download limit), and the mouse section on show, side by side at one scale" datasets={d.datasets} onCredits={() => setDialog('credits')} load={lineupLoad} loadingWhat="the four sections" onRetry={retryLineup} build={buildV21} tall={1.4} stackBelow={700} />
            : drawing === 'V-19' ? <StageBuilt key="V-19" title="The striatum in old age" subtitle="Six cell types of the mouse striatum in young adult and old mice, each within its own group" datasets={d.datasets} onCredits={() => setDialog('credits')} load={timeLoad} loadingWhat="the counts" onRetry={() => { setTimeErr(null); setTimeTry(t => t + 1) }} build={buildV19} tall={1.6} stackBelow={900} />
            : drawing === 'V-20' ? <StageBuilt key="V-20" title="The cortex from embryo to adult" subtitle="The cell classes of the developing mouse cortex, one bar per mouse in age order: whole brain early, then cerebrum, then visual cortex" datasets={d.datasets} onCredits={() => setDialog('credits')} load={timeLoad} loadingWhat="the counts" onRetry={() => { setTimeErr(null); setTimeTry(t => t + 1) }} build={buildV20} tall={0.9} />
            : drawing === 'V-14' ? <StageSchedule human={human} mouse={mouse} load={sectionsLoad} datasets={d.datasets} onCredits={() => setDialog('credits')} onRetry={retrySections} />
            : isExperiment(drawing) ? (Lab
              ? <Lab key={drawing} section={mouse} load={mouseLoad} datasets={d.datasets} onCredits={() => setDialog('credits')} onSheet={setLabSheet} onGoodSection={() => chooseMouse(Math.max(0, sections.findIndex(x => x.label === index?.mouse.defaultSection)))}
                  onRetry={() => { setErrs(o => ({ ...o, mouse: null })); setRetry(r => ({ ...r, mouse: r.mouse + 1 })) }} />
              : <main className="stage"><div className={`loading${labErr === drawing ? ' error' : ''}`} role={labErr === drawing ? 'alert' : 'status'}>
                  {labErr === drawing ? <><b>This part could not be loaded.</b><p style={{ margin: '6px 0' }}>The app may have been updated since you opened it.</p><button className="btn" onClick={() => location.reload()}>Reload the page</button></> : 'Loading…'}
                </div></main>)
            : drawing === 'V-17' ? <StageLearning onOpen={pick} available={id => !!drawingById(id)} />
            : null}

      <footer className="titleblock">
        <div><span className="tb-k">Drawing</span><b>{d.id}</b> {d.name}</div>
        <div><span className="tb-k">Scale</span>{scaleText}</div>
        <div>
          <span className="tb-k">Data and license</span>
          {!d.datasets.length && <div className="tb-credit">{drawing === 'V-17' ? 'No data of its own.' : 'No data: a diagram of the textbook model.'}</div>}
          <div className="tb-badges">{d.datasets.map(id => (
            <span key={id} className="tb-item"><LicenseBadge kind={DATASETS[id].license} tip={`${DATASETS[id].title}. ${DATASETS[id].licenseNote}`} onClick={() => setDialog('credits')} /> {DATASETS[id].short}</span>
          ))}</div>
          <div className="tb-credit">{creditLine(drawing)}</div>
        </div>
      </footer>

      {dialog === 'credits' && <CreditsDialog ids={allIds} bytes={bytes} onClear={() => client.clearCache()} onClose={closeDialog}
        counts={index ? { planes: index.human.planes.length, sections: index.mouse.sections.length, unregistered: index.mouse.sections.filter(s => !s.ccfRows).length } : null} />}
      {dialog === 'export' && <ExportDialog drawing={drawing} sections={[human, mouse]} focus={FOCUS_DEFAULT} meshes={meshes} view3d={view3d} mouse={mouse} spec={exportSpec} waiting={exportWaiting} sectionAp={sectionAp} onClose={closeDialog} />}
      {dialog === 'help' && <HelpDialog drawings={DRAWINGS} onClose={closeDialog} />}
    </div>
  )
}
