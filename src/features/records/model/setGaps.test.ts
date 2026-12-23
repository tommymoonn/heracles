import { describe, expect, it } from 'vitest'

import { buildSetGaps } from './setGaps'

function sets(completedAtSeconds: number[], restSeconds: number[] = []) {
  return completedAtSeconds.map((seconds, index) => ({
    id: `set-${index + 1}`,
    setNumber: index + 1,
    completedAtMs: seconds * 1_000,
    activeElapsedAtCompletionMs: seconds * 1_000,
    restTargetMs: (restSeconds[index] ?? 90) * 1_000,
    postSetIntervalMs: null,
  }))
}

describe('buildSetGaps', () => {
  it('splits each gap into the planned rest and what came after it', () => {
    const { gaps, restTargetMs } = buildSetGaps(sets([30, 150, 210]))

    expect(restTargetMs).toBe(90_000)
    expect(gaps.map(({ gapMs }) => gapMs)).toEqual([30_000, 120_000, 60_000])
    // No rest comes before the first set.
    expect(gaps[0]).toMatchObject({ restShare: 0, restOfGapShare: 0.25 })
    expect(gaps[1]).toMatchObject({ restShare: 0.75, restOfGapShare: 0.25 })
    // Done before the planned rest was over.
    expect(gaps[2]).toMatchObject({ restShare: 0.5, restOfGapShare: 0 })
  })

  it('uses the target set for the rest before each set', () => {
    const { gaps, restTargetMs } = buildSetGaps(sets([30, 150, 270], [60, 90]))

    expect(restTargetMs).toBeNull()
    expect(gaps[1]).toMatchObject({ restShare: 0.5, restOfGapShare: 0.5 })
    expect(gaps[2]).toMatchObject({ restShare: 0.75, restOfGapShare: 0.25 })
  })

  it('cuts one very long gap short so the others stay readable', () => {
    const { gaps } = buildSetGaps(sets([100, 200, 300, 400, 3_400]))

    expect(gaps[4]?.cutShort).toBe(true)
    expect(gaps[4]?.gapMs).toBe(3_000_000)
    expect(gaps[1]?.cutShort).toBe(false)
    expect(
      (gaps[1]?.restShare ?? 0) + (gaps[1]?.restOfGapShare ?? 0),
    ).toBeCloseTo(1 / 3)
  })

  it('keeps sets seconds apart as short as they are', () => {
    const { gaps } = buildSetGaps(sets([2, 3, 4]))
    expect(gaps.every(({ restShare }) => restShare < 0.05)).toBe(true)
  })
})
