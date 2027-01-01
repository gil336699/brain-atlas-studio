import { describe, expect, it } from 'vitest'
import { keyForApp } from './keys'

/** A focused control, with the marks the app looks for on it or around it. */
const at = (tagName: string, type = '', ...inside: string[]) => ({ tagName, type, closest: (s: string) => (inside.includes(s) ? {} : null) }) as unknown as HTMLElement

describe('shortcuts from wherever the focus is', () => {
  it('work after a slider was moved, an option was picked or a 3D drawing was turned', () => {
    for (const t of [at('BODY'), at('BUTTON'), at('INPUT', 'range'), at('INPUT', 'radio'), at('INPUT', 'checkbox'), at('CANVAS', '', '[data-own-keys]')])
      for (const k of ['[', ']', '1', 'e', 'C', '?']) expect(keyForApp(t, k), `${t.tagName} ${k}`).toBe(true)
  })
  it('leave the arrows to sliders, options and 3D drawings', () => {
    expect(keyForApp(at('BODY'), 'ArrowRight')).toBe(true)
    expect(keyForApp(at('BUTTON'), 'ArrowLeft')).toBe(true)
    for (const t of [at('INPUT', 'range'), at('INPUT', 'radio'), at('CANVAS', '', '[data-own-keys]')]) expect(keyForApp(t, 'ArrowRight')).toBe(false)
  })
  it('leave typing alone: in a list, in the drawing picker, in a text field', () => {
    expect(keyForApp(at('SELECT'), 'c')).toBe(false)
    expect(keyForApp(at('UL', '', '[role=listbox]'), 'e')).toBe(false)
    expect(keyForApp(at('INPUT', 'text'), 'e')).toBe(false)
  })
})
