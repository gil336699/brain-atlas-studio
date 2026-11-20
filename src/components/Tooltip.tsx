// A custom tooltip layer. Any element with data-tip gets a quick tooltip on
// hover (after a short pause, then instantly while moving along a row) and on
// keyboard focus, linked by aria-describedby. Native title tooltips are slow
// or missing in some browsers, including the Code tab's pane.
import { useEffect, useRef, useState } from 'react'

interface TipState { text: string; key?: string; x: number; y: number; below: boolean }

export function TooltipLayer() {
  const [tip, setTip] = useState<TipState | null>(null)
  const timer = useRef<number | undefined>(undefined)
  const lastHide = useRef(0)
  const target = useRef<HTMLElement | null>(null)

  useEffect(() => {
    const show = (el: HTMLElement) => {
      const text = el.dataset.tip
      if (!text) return
      const r = el.getBoundingClientRect()
      const below = r.top < 70
      target.current = el
      el.setAttribute('aria-describedby', 'app-tip')
      setTip({ text, key: el.dataset.key, x: Math.min(window.innerWidth - 150, Math.max(150, r.left + r.width / 2)), y: below ? r.bottom + 8 : r.top - 8, below })
    }
    const hide = () => {
      window.clearTimeout(timer.current)
      if (target.current) target.current.removeAttribute('aria-describedby')
      target.current = null
      setTip(t => { if (t) lastHide.current = performance.now(); return null })
    }
    const find = (e: Event) => (e.target instanceof Element ? (e.target.closest('[data-tip]') as HTMLElement | null) : null)
    const over = (e: Event) => {
      const el = find(e)
      if (el === target.current) return
      if (!el) { hide(); return }
      window.clearTimeout(timer.current)
      const quick = performance.now() - lastHide.current < 400 || target.current !== null
      timer.current = window.setTimeout(() => show(el), quick ? 0 : 450)
    }
    const focus = (e: Event) => { const el = find(e); if (el) { window.clearTimeout(timer.current); show(el) } }
    document.addEventListener('pointerover', over)
    document.addEventListener('focusin', focus)
    document.addEventListener('focusout', hide)
    document.addEventListener('pointerdown', hide)
    document.addEventListener('keydown', e => { if (e.key === 'Escape') hide() })
    return () => {
      document.removeEventListener('pointerover', over)
      document.removeEventListener('focusin', focus)
      document.removeEventListener('focusout', hide)
      document.removeEventListener('pointerdown', hide)
    }
  }, [])

  if (!tip) return null
  return (
    <div id="app-tip" role="tooltip" className="tip" style={{ left: tip.x, top: tip.y, transform: `translate(-50%, ${tip.below ? '0' : '-100%'})` }}>
      {tip.text}
      {tip.key && <kbd>{tip.key}</kbd>}
    </div>
  )
}
