import { describe, expect, it } from 'vitest'
import { DEFAULT_VIEWS, describeView } from './layout'

describe('view descriptions', () => {
  it('names where the viewer stands', () => {
    expect(describeView(0, 0)).toBe('seen from the front')
    expect(describeView(-90, 0)).toBe('seen from the left')
    expect(describeView(90, 0)).toBe('seen from the midline side')
    expect(describeView(180, 0)).toBe('seen from behind')
    expect(describeView(0, 90)).toBe('seen from above')
    expect(describeView(DEFAULT_VIEWS['V-05'].yaw, DEFAULT_VIEWS['V-05'].pitch)).toBe('seen from the front left, a little above')
    expect(describeView(DEFAULT_VIEWS['V-07'].yaw, DEFAULT_VIEWS['V-07'].pitch)).toBe('seen from the midline side, in front')
  })
})
