import { describe, expect, it, vi } from 'vitest'

import { createStableId } from './stableId'

describe('createStableId', () => {
  it('uses the generated opaque identifier once, trimming surrounding whitespace', () => {
    const generateUuid = vi.fn(() => '  c319f4a2-opaque  ')

    expect(createStableId(generateUuid)).toBe('c319f4a2-opaque')
    expect(generateUuid).toHaveBeenCalledExactlyOnceWith()
  })

  it('rejects an empty generated identifier', () => {
    expect(() => createStableId(() => '   ')).toThrow(
      'Stable identifier cannot be empty',
    )
  })
})
