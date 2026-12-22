import { describe, expect, it } from 'vitest'

import { formatClock, formatCountdown } from './duration'

describe('formatClock', () => {
  it.each([
    [0, '0:00'],
    [999, '0:00'],
    [59_999, '0:59'],
    [60_000, '1:00'],
    [3_599_999, '59:59'],
    [3_600_000, '1:00:00'],
    [3_661_999, '1:01:01'],
    [-5_000, '0:00'],
  ])('formats %i ms as %s', (ms, expected) => {
    expect(formatClock(ms)).toBe(expected)
  })
})

describe('formatCountdown', () => {
  it.each([
    [90_000, '1:30'],
    [89_999, '1:30'],
    [88_995, '1:29'],
    [1, '0:01'],
    [0, '0:00'],
    [-1, '0:00'],
  ])('shows %i ms left as %s', (ms, expected) => {
    expect(formatCountdown(ms)).toBe(expected)
  })
})
