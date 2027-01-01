// An in-app dialog: traps Tab, closes on Escape or a click outside, focuses
// its first control and gives focus back afterwards. (The Code tab pane
// blocks native confirm dialogs, so the app never uses them.)
import { useEffect, useRef, type ReactNode } from 'react'

export function Modal({ title, lede, onClose, children }: { title: string; lede?: string; onClose: () => void; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null)
  // The latest onClose, so a parent re-render never re-runs the focus set-up.
  const close = useRef(onClose)
  useEffect(() => { close.current = onClose }, [onClose])
  useEffect(() => {
    const back = document.activeElement as HTMLElement | null
    const el = box.current!
    // Tab stops in order. A radio group is one stop (its checked radio, or its
    // first), as the browser treats it; counting every radio let Shift+Tab escape.
    const focusables = () => {
      const all = [...el.querySelectorAll<HTMLElement>('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])')].filter(n => !n.hasAttribute('disabled'))
      const radios = (name: string) => all.filter((m): m is HTMLInputElement => m instanceof HTMLInputElement && m.type === 'radio' && m.name === name)
      return all.filter(n => {
        if (!(n instanceof HTMLInputElement) || n.type !== 'radio' || !n.name) return true
        const group = radios(n.name)
        return n === (group.find(m => m.checked) ?? group[0])
      })
    }
    // Without scrolling to it: the help's first control is the Start button at its very end.
    focusables()[0]?.focus({ preventScroll: true })
    // On the document, in the capture phase, so Escape and Tab still work if
    // focus has slipped out of the dialog (for example to the page body).
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close.current(); return }
      if (e.key !== 'Tab') return
      const f = focusables()
      if (!f.length) return
      const inside = el.contains(document.activeElement)
      if (e.shiftKey && (!inside || document.activeElement === f[0])) { e.preventDefault(); f[f.length - 1]!.focus() }
      else if (!e.shiftKey && (!inside || document.activeElement === f[f.length - 1])) { e.preventDefault(); f[0]!.focus() }
    }
    document.addEventListener('keydown', key, true)
    return () => { document.removeEventListener('keydown', key, true); back?.focus() }
  }, [])
  return (
    <div className="scrim" onPointerDown={e => { if (e.target === e.currentTarget) close.current() }}>
      <div className="dialog" role="dialog" aria-modal="true" aria-labelledby="dialog-title" ref={box}>
        <h2 id="dialog-title">{title}</h2>
        {lede && <p className="lede">{lede}</p>}
        {children}
      </div>
    </div>
  )
}
