// Which key presses are the app's shortcuts, and which belong to the control
// that has the focus. After a slider is moved or a 3D drawing is turned the
// focus stays there, so the shortcuts must still work from it.
export function keyForApp(t: Pick<HTMLElement, 'tagName' | 'closest'> & { type?: string }, key: string): boolean {
  // An open list picks an entry by its letters.
  if (t.tagName === 'SELECT' || t.closest('[role=listbox]')) return false
  // The arrows move a slider, switch between options and turn a 3D drawing.
  if (key.startsWith('Arrow')) return t.tagName !== 'INPUT' && !t.closest('[data-own-keys]')
  return t.tagName !== 'INPUT' || ['range', 'radio', 'checkbox'].includes(t.type ?? '')
}
