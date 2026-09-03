import { describe, expect, it } from 'vitest'

import { createStableId } from './stableId'

describe('createStableId', () => {
  it('uses an opaque identifier independent of display order', () => {
    expect(createStableId(() => 'c319f4a2-opaque')).toBe('c319f4a2-opaque')
  })

  it('rejects an empty generated identifier', () => {
    expect(() => createStableId(() => '   ')).toThrow(
      'Stable identifier cannot be empty',
    )
  })
})
