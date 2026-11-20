import { describe, expect, it } from 'vitest'
import { ROOMY_W, SCALE_BAND, stackedMinHeight, STACK_W, stageLayout } from './stageLayout'

describe('stage layout', () => {
  it('keeps each drawing below its own measured heading', () => {
    // A three-line heading (the confidence view on a narrow pane) is about 60 px tall.
    for (const W of [1416, 956, 366, 296]) {
      const H = W < STACK_W ? stackedMinHeight(W) : 610
      for (const g of stageLayout(W, H, { human: 60, mouse: 40 }, 18)) {
        const head = g.species === 'human' ? 60 : 40
        expect(g.draw.y - g.rect.y, `${W} ${g.species}`).toBeGreaterThanOrEqual(10 + head + 10)
        expect(g.draw.y + g.draw.h, `${W} ${g.species}`).toBeLessThanOrEqual(g.rect.y + g.rect.h - SCALE_BAND)
      }
    }
  })
  it('stacks the panes on narrow stages and puts the key in its own row', () => {
    const [h, m] = stageLayout(366, stackedMinHeight(366), { human: 40, mouse: 40 }, 36)
    expect(h!.rect.x).toBe(m!.rect.x)
    expect(m!.rect.y).toBeGreaterThan(h!.rect.y + h!.rect.h)
    // The key (36 px) fits under the lower pane.
    expect(m!.rect.y + m!.rect.h + 36).toBeLessThanOrEqual(stackedMinHeight(366))
  })
  it('places panes side by side on wide stages, with a label column only when roomy', () => {
    const wide = stageLayout(1416, 610, { human: 40, mouse: 40 }, 18)
    expect(wide[1]!.rect.x).toBeGreaterThan(wide[0]!.rect.x + wide[0]!.rect.w)
    expect(wide.every(g => g.labelX !== null)).toBe(true)
    const mid = stageLayout(956, 400, { human: 40, mouse: 40 }, 18)
    expect(mid[0]!.rect.w).toBeLessThan(ROOMY_W)
    expect(mid.every(g => g.labelX === null)).toBe(true)
    // Narrow side-by-side panes leave a row for the key.
    expect(mid[0]!.rect.h).toBe(400 - 18 - 12)
  })
})
