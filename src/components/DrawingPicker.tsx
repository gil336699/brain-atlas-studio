// The drawing picker: the current drawing's number and name on a button, and
// a grouped list of every drawing, like the sheet index of a drawing set.
// Arrow keys move, Enter picks, Escape closes and returns focus.
import { useEffect, useRef, useState } from 'react'
import { ALL_DRAWINGS, GROUP_ORDER, drawingById, type DrawingId } from '../views/drawings'

export function DrawingPicker({ current, onPick }: { current: DrawingId; onPick: (id: DrawingId) => void }) {
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState<DrawingId>(current)
  const btn = useRef<HTMLButtonElement>(null), list = useRef<HTMLUListElement>(null), wrap = useRef<HTMLDivElement>(null)
  const d = drawingById(current)!

  useEffect(() => {
    if (!open) return
    list.current?.focus()
    const away = (e: PointerEvent) => { if (!wrap.current?.contains(e.target as Node)) setOpen(false) }
    document.addEventListener('pointerdown', away)
    return () => document.removeEventListener('pointerdown', away)
  }, [open])
  useEffect(() => { document.getElementById(`dw-${active}`)?.scrollIntoView({ block: 'nearest' }) }, [active, open])

  const show = () => { setActive(current); setOpen(true) }
  const pick = (id: DrawingId) => { onPick(id); setOpen(false); btn.current?.focus() }
  const key = (e: React.KeyboardEvent) => {
    const i = ALL_DRAWINGS.findIndex(x => x.id === active)
    if (e.key === 'ArrowDown') setActive(ALL_DRAWINGS[Math.min(ALL_DRAWINGS.length - 1, i + 1)]!.id)
    else if (e.key === 'ArrowUp') setActive(ALL_DRAWINGS[Math.max(0, i - 1)]!.id)
    else if (e.key === 'Home') setActive(ALL_DRAWINGS[0]!.id)
    else if (e.key === 'End') setActive(ALL_DRAWINGS[ALL_DRAWINGS.length - 1]!.id)
    else if (e.key === 'Enter' || e.key === ' ') pick(active)
    else if (e.key === 'Escape') { setOpen(false); btn.current?.focus() }
    else if (e.key === 'Tab') { setOpen(false); return }
    else return
    e.preventDefault()
    e.stopPropagation()
  }

  return (
    <div className="picker" ref={wrap}>
      <button ref={btn} type="button" className="picker-btn" aria-haspopup="listbox" aria-expanded={open}
        data-tip="Pick a drawing. [ and ] step through them" data-key="[ ]" onClick={() => (open ? setOpen(false) : show())}
        onKeyDown={e => { if (e.key === 'ArrowDown') { e.preventDefault(); show() } }}>
        <b>{d.id}</b><span>{d.name}</span>
        <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true"><path d="M1.5 3.5 5 7l3.5-3.5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" /></svg>
      </button>
      {open && (
        <div className="picker-pop" data-own-keys>
          <ul ref={list} role="listbox" aria-label="Drawings" tabIndex={-1} aria-activedescendant={`dw-${active}`} onKeyDown={key}>
            {GROUP_ORDER.map(g => (
              <li key={g} role="presentation">
                <div className="picker-group" id={`grp-${g.replace(/\s/g, '-')}`}>{g}</div>
                <ul role="group" aria-labelledby={`grp-${g.replace(/\s/g, '-')}`}>
                  {ALL_DRAWINGS.filter(x => x.group === g).map(x => (
                    <li key={x.id} id={`dw-${x.id}`} role="option" aria-selected={x.id === current}
                      className={`${x.id === active ? 'active' : ''}${x.id === current ? ' current' : ''}`}
                      onClick={() => pick(x.id)} onPointerMove={() => setActive(x.id)}>
                      <b>{x.id}</b>
                      <span><span className="nm">{x.name}</span><span className="ab">{x.about}</span></span>
                    </li>
                  ))}
                </ul>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  )
}
